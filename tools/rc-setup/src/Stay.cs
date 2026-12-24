// Installing and removing the part that stays: a copy of this exe in Program Files, the Windows service that runs it, and an
// entry in Windows' list of apps, whose "Uninstall" is this program's Undo. All of it needs administrator rights.

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Threading;
using Microsoft.Win32;

namespace Shramko.ControllerSetup
{
    internal sealed class StayState
    {
        /// <summary>something of it is on the computer: the service, the folder or the entry</summary>
        public bool Installed;
        public bool Running;
        public string Version = "";
        /// <summary>it runs, from our folder, and is not older than this program</summary>
        public bool Good;

        public Json ToJson() { return new Json().Add("installed", Installed).Add("running", Running).Add("version", Version).Add("good", Good); }
    }

    /// <summary>What Setup and Undo need of it; the tests bring their own.</summary>
    internal interface IStay
    {
        StayState Read();
        /// <summary>touches nothing that works</summary>
        void Prepare(Action<string> log);
        void Install(Action<string> log);
        /// <summary>after a step that failed: the earlier part as it was, not started</summary>
        void Restore(Action<string> log);
        void Start(Action<string> log);
        void Stop(Action<string> log);
        void Remove(Action<string> log);
    }

    /// <summary>May ordinary users change this file or folder? Read from its security data.</summary>
    internal static class Rights
    {
        private const string System = "S-1-5-18", Administrators = "S-1-5-32-544", Installer = "S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464";
        // write data / add file, append / add folder, write extended attributes, delete child, write attributes, delete, change rights,
        // take ownership, generic all, generic write
        private const int Changing = 0x2 | 0x4 | 0x10 | 0x40 | 0x100 | 0x10000 | 0x40000 | 0x80000 | 0x10000000 | 0x40000000;

        /// <summary>null when only Windows and administrators can change it, otherwise who can</summary>
        public static string WhoElse(string sddl)
        {
            var d = new RawSecurityDescriptor(sddl);
            if (d.Owner == null || !Trusted(d.Owner)) return "owner " + d.Owner;
            if (d.DiscretionaryAcl == null) return "everybody";
            foreach (GenericAce a in d.DiscretionaryAcl)
            {
                if ((a.AceFlags & AceFlags.InheritOnly) != 0) continue;
                var q = a as QualifiedAce;
                if (q == null) return "an entry of an unknown kind";
                if (q.AceQualifier == AceQualifier.AccessAllowed && (q.AccessMask & Changing) != 0 && !Trusted(q.SecurityIdentifier)) return q.SecurityIdentifier.Value;
            }
            return null;
        }

        private static bool Trusted(SecurityIdentifier s) { return s.Value == System || s.Value == Administrators || s.Value == Installer; }
    }

    internal sealed class Stay : IStay
    {
        public const string ServiceName = "ShramkoControllerSetup";
        private const string EntryKey = @"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\ShramkoControllerSetup";
        private const string Exe = "ShramkoControllerSetup.exe";
        /// <summary>
        /// owner Administrators; Windows and administrators everything, everybody else sees the folder and may start the exe;
        /// nothing comes from the folder above. A file made in here later, the service's log, is for Windows and administrators only
        /// </summary>
        private const string FolderRights = "O:BAG:BAD:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;;0x1200a9;;;BU)";
        private const string ExeRights = "O:BAG:BAD:PAI(A;;FA;;;SY)(A;;FA;;;BA)(A;;0x1200a9;;;BU)";
        /// <summary>all the service may do beyond opening its own files: change drivers</summary>
        private const string Privileges = "SeLoadDriverPrivilege\0SeChangeNotifyPrivilege\0\0";
        /// <summary>a change under way in the service ends first (Driver.SettleMs and more)</summary>
        private const int StopMs = 90000, StartMs = 30000;

        private static string ProgramFiles { get { return Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles); } }
        public static string Folder { get { return Path.Combine(ProgramFiles, "Shramko Controller Setup"); } }
        public static string ExePath { get { return Path.Combine(Folder, Exe); } }
        private static string NewPath { get { return ExePath + ".new"; } }
        private static string OldPath { get { return ExePath + ".old"; } }
        /// <summary>a new file waits beside the exe; the exe was replaced, and its copy is there; the version it had</summary>
        private bool fresh, replaced;
        private string earlier;
        private static string CommandLine { get { return "\"" + ExePath + "\" --service"; } }
        private static Version Mine { get { return Assembly.GetExecutingAssembly().GetName().Version; } }

        // ---- reading ----------------------------------------------------------------------------------------------------------

        public StayState Read()
        {
            var s = new StayState();
            string command;
            uint state = ServiceState(out command);
            using (RegistryKey k = Registry.LocalMachine.OpenSubKey(EntryKey, false)) s.Version = k == null ? "" : k.GetValue("DisplayVersion") as string ?? "";
            s.Installed = state != 0 || s.Version.Length > 0 || Directory.Exists(Folder);
            s.Running = state == Native.SERVICE_RUNNING || state == Native.SERVICE_START_PENDING;
            Version v;
            s.Good = s.Running && string.Equals(command, CommandLine, StringComparison.OrdinalIgnoreCase) && Version.TryParse(s.Version, out v)
                && new Version(v.Major, v.Minor, Math.Max(0, v.Build)) >= new Version(Mine.Major, Mine.Minor, Mine.Build);
            return s;
        }

        /// <summary>0 when there is no such service</summary>
        private static uint ServiceState(out string command)
        {
            command = "";
            IntPtr m = Native.OpenSCManagerW(null, null, Native.SC_MANAGER_CONNECT);
            if (m == IntPtr.Zero) return 0;
            try
            {
                IntPtr h = Native.OpenServiceW(m, ServiceName, Native.SERVICE_QUERY_STATUS | Native.SERVICE_QUERY_CONFIG);
                if (h == IntPtr.Zero) return 0;
                try
                {
                    uint needed;
                    Native.QueryServiceConfigW(h, IntPtr.Zero, 0, out needed);
                    IntPtr b = Marshal.AllocHGlobal((int)Math.Max(needed, 64));
                    try
                    {
                        // QUERY_SERVICE_CONFIGW: three numbers, then the pointer to the command line
                        if (Native.QueryServiceConfigW(h, b, needed, out needed)) command = Marshal.PtrToStringUni(Marshal.ReadIntPtr(b, 16)) ?? "";
                    }
                    finally { Marshal.FreeHGlobal(b); }
                    Native.SERVICE_STATUS s;
                    return Native.QueryServiceStatus(h, out s) ? s.State : 0;
                }
                finally { Native.CloseServiceHandle(h); }
            }
            finally { Native.CloseServiceHandle(m); }
        }

        /// <summary>null when the service may run from here: our folder, which only Windows and administrators can change</summary>
        public static string Unsafe(string exe)
        {
            if (!string.Equals(exe, ExePath, StringComparison.OrdinalIgnoreCase)) return "it was not started from its own folder";
            foreach (string p in new[] { ProgramFiles, Folder, ExePath })
            {
                string who = CanChange(p);
                if (who != null) return who + " can change " + p;
            }
            return null;
        }

        private static string CanChange(string path)
        {
            if ((File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0) return "a link";
            const AccessControlSections what = AccessControlSections.Access | AccessControlSections.Owner;
            FileSystemSecurity s = Directory.Exists(path) ? (FileSystemSecurity)Directory.GetAccessControl(path, what) : File.GetAccessControl(path, what);
            return Rights.WhoElse(s.GetSecurityDescriptorSddlForm(what));
        }

        // ---- installing ---------------------------------------------------------------------------------------------------------

        /// <summary>
        /// Before anything that works is touched: the new file lies in the folder under another name, is on the disk and was read
        /// back, and the earlier one has a copy. When this fails, the earlier part has not even been stopped.
        /// </summary>
        public void Prepare(Action<string> log)
        {
            Sweep(ProgramFiles, Path.GetFileName(Folder));
            fresh = replaced = false;
            if (string.Equals(OwnFile.Name, ExePath, StringComparison.OrdinalIgnoreCase)) return; // started from there: it is in place
            byte[] me = OwnFile.Bytes();
            var rights = new DirectorySecurity();
            rights.SetSecurityDescriptorSddlForm(FolderRights);
            if (Directory.Exists(Folder))
            {
                if ((File.GetAttributes(Folder) & FileAttributes.ReparsePoint) != 0) throw new WorkError(Outcome.StayFailed, "link", Folder + " is a link");
                // in a folder others can write to, the service refuses to run: nothing in there is a part that works, or can be trusted
                bool safe = File.Exists(ExePath) && Unsafe(ExePath) == null;
                if (!safe) Stop(log);
                Directory.SetAccessControl(Folder, rights);
                // nothing of anybody else beside the exe: .NET would read a .config with its name
                foreach (string d in Directory.GetDirectories(Folder)) Directory.Delete(d, true);
                foreach (string f in Directory.GetFiles(Folder))
                {
                    string name = Path.GetFileName(f);
                    if (safe && (string.Equals(name, Exe, StringComparison.OrdinalIgnoreCase) || name.StartsWith("log", StringComparison.OrdinalIgnoreCase))) continue;
                    Retry(() => File.Delete(f));
                }
            }
            else Directory.CreateDirectory(Folder, rights);
            WriteChecked(NewPath, me);
            fresh = true;
            if (File.Exists(ExePath)) using (var s = new FileStream(ExePath, FileMode.Open, FileAccess.Read, FileShare.Read)) WriteChecked(OldPath, OwnFile.ReadAll(s));
            log("copied to " + Folder + " and read back");
        }

        /// <summary>The service must be stopped. Afterwards the new part is there and not started yet.</summary>
        public void Install(Action<string> log)
        {
            if (fresh)
            {
                bool had = File.Exists(ExePath);
                Swap(NewPath);
                fresh = false;
                replaced = had;
            }
            string bad = Unsafe(ExePath);
            if (bad != null) throw new WorkError(Outcome.StayFailed, "rights", bad);
            log("in place, only Windows and administrators can change it");
            Register(log);
            using (RegistryKey k = Registry.LocalMachine.CreateSubKey(EntryKey))
            {
                earlier = k.GetValue("DisplayVersion") as string;
                k.SetValue("DisplayName", "Shramko controller setup");
                k.SetValue("DisplayVersion", Mine.ToString(3));
                k.SetValue("Publisher", "Andrii Shramko");
                k.SetValue("DisplayIcon", ExePath);
                k.SetValue("InstallLocation", Folder);
                k.SetValue("UninstallString", "\"" + ExePath + "\" --uninstall");
                k.SetValue("QuietUninstallString", "\"" + ExePath + "\" --undo --quiet");
                k.SetValue("URLInfoAbout", "https://github.com/AndriiShramko/ShramkoGSFPV/tree/main/tools/rc-setup");
                k.SetValue("EstimatedSize", (int)(new FileInfo(ExePath).Length / 1024), RegistryValueKind.DWord);
                k.SetValue("NoModify", 1, RegistryValueKind.DWord);
                k.SetValue("NoRepair", 1, RegistryValueKind.DWord);
            }
            log("entry in Windows' list of apps");
        }

        /// <summary>After a step that failed: the earlier part has its file again. Start is the caller's.</summary>
        public void Restore(Action<string> log)
        {
            if (replaced)
            {
                Stop(log);
                Swap(OldPath);
                using (RegistryKey k = Registry.LocalMachine.OpenSubKey(EntryKey, true)) if (k != null && earlier != null) k.SetValue("DisplayVersion", earlier);
                replaced = false;
                log("the earlier part has its file again");
            }
            Tidy();
        }

        /// <summary>One step for Windows: there is a whole file under the name of the service's exe before and after it, and never none.</summary>
        private static void Swap(string with)
        {
            Retry(() =>
            {
                if (!Native.MoveFileExW(with, ExePath, Native.MOVEFILE_REPLACE_EXISTING | Native.MOVEFILE_WRITE_THROUGH))
                {
                    int e = Marshal.GetLastWin32Error();
                    throw new IOException("the file could not be put in place: error " + e, unchecked((int)0x80070000) | e);
                }
            });
        }

        private static void WriteChecked(string path, byte[] bytes)
        {
            Retry(() => File.Delete(path));
            var own = new FileSecurity();
            own.SetSecurityDescriptorSddlForm(ExeRights);
            using (var s = new FileStream(path, FileMode.CreateNew, FileSystemRights.FullControl, FileShare.None, 65536, FileOptions.None, own))
            {
                s.Write(bytes, 0, bytes.Length);
                s.Flush(true); // to the disk: a power cut must not leave a service with half a file
                s.Position = 0;
                byte[] there = OwnFile.ReadAll(s);
                for (int i = 0; i < bytes.Length; i++) if (there.Length != bytes.Length || there[i] != bytes[i]) throw new IOException("the copy is not what was written");
            }
        }

        /// <summary>What a replacement leaves beside the exe.</summary>
        private static void Tidy()
        {
            foreach (string f in new[] { NewPath, OldPath })
            {
                try { File.Delete(f); }
                catch (IOException) { }
                catch (UnauthorizedAccessException) { }
            }
        }

        private static void Register(Action<string> log)
        {
            WithManager(m =>
            {
                IntPtr h = Native.OpenServiceW(m, ServiceName, Native.SERVICE_ALL_ACCESS);
                if (h == IntPtr.Zero)
                {
                    h = Native.CreateServiceW(m, ServiceName, "Shramko controller setup", Native.SERVICE_ALL_ACCESS, Native.SERVICE_WIN32_OWN_PROCESS, Native.SERVICE_AUTO_START, Native.SERVICE_ERROR_NORMAL,
                        CommandLine, null, IntPtr.Zero, null, null, null);
                    if (h == IntPtr.Zero) throw Last("CreateService");
                }
                else if (!Native.ChangeServiceConfigW(h, Native.SERVICE_WIN32_OWN_PROCESS, Native.SERVICE_AUTO_START, Native.SERVICE_ERROR_NORMAL, CommandLine, null, IntPtr.Zero, null, "LocalSystem", null, null))
                {
                    WorkError e = Last("ChangeServiceConfig");
                    Native.CloseServiceHandle(h);
                    throw e;
                }
                try
                {
                    Setting(h, 1, Texts.Get(T.ServiceDescription)); // SERVICE_CONFIG_DESCRIPTION
                    Setting(h, 6, Privileges); // SERVICE_CONFIG_REQUIRED_PRIVILEGES_INFO
                    // SERVICE_CONFIG_FAILURE_ACTIONS: start it again after 5 s, 30 s, then every 5 minutes; a day without a fault counts as new
                    IntPtr actions = Marshal.AllocHGlobal(24), info = Marshal.AllocHGlobal(40);
                    try
                    {
                        int[] a = { 1, 5000, 1, 30000, 1, 300000 };
                        Marshal.Copy(a, 0, actions, a.Length);
                        for (int i = 0; i < 40; i += 4) Marshal.WriteInt32(info, i, 0);
                        Marshal.WriteInt32(info, 0, 86400);
                        Marshal.WriteInt32(info, 24, 3);
                        Marshal.WriteIntPtr(info, 32, actions);
                        if (!Native.ChangeServiceConfig2W(h, 2, info)) throw Last("ChangeServiceConfig2");
                    }
                    finally { Marshal.FreeHGlobal(actions); Marshal.FreeHGlobal(info); }
                }
                finally { Native.CloseServiceHandle(h); }
            });
            log("service registered");
        }

        /// <summary>a structure with one text in it</summary>
        private static void Setting(IntPtr service, uint level, string text)
        {
            IntPtr s = Marshal.StringToHGlobalUni(text), p = Marshal.AllocHGlobal(IntPtr.Size);
            try
            {
                Marshal.WriteIntPtr(p, s);
                if (!Native.ChangeServiceConfig2W(service, level, p)) throw Last("ChangeServiceConfig2 " + level);
            }
            finally { Marshal.FreeHGlobal(p); Marshal.FreeHGlobal(s); }
        }

        // ---- starting, stopping, removing -------------------------------------------------------------------------------------------

        public void Start(Action<string> log)
        {
            WithService(h =>
            {
                if (!Native.StartServiceW(h, 0, IntPtr.Zero) && Marshal.GetLastWin32Error() != Native.ERROR_SERVICE_ALREADY_RUNNING) throw Last("StartService");
                Wait(h, Native.SERVICE_RUNNING, StartMs);
                // a service that finds its folder unsafe stops again at once
                Thread.Sleep(300);
                Wait(h, Native.SERVICE_RUNNING, 0);
            }, true);
            Tidy();
            log("service running");
        }

        public void Stop(Action<string> log)
        {
            WithService(h =>
            {
                Native.SERVICE_STATUS s;
                if (!Native.ControlService(h, 1, out s))
                {
                    int e = Marshal.GetLastWin32Error();
                    if (e == Native.ERROR_SERVICE_NOT_ACTIVE) return;
                    if (e != Native.ERROR_SERVICE_CANNOT_ACCEPT_CTRL) throw Last("ControlService"); // starting or stopping just now
                    Thread.Sleep(1000);
                    if (!Native.ControlService(h, 1, out s) && Marshal.GetLastWin32Error() != Native.ERROR_SERVICE_NOT_ACTIVE) throw Last("ControlService");
                }
                Wait(h, Native.SERVICE_STOPPED, StopMs);
            }, false);
            log("service stopped");
        }

        private static void Wait(IntPtr service, uint state, int ms)
        {
            var clock = Stopwatch.StartNew();
            while (true)
            {
                Native.SERVICE_STATUS s;
                if (!Native.QueryServiceStatus(service, out s)) throw Last("QueryServiceStatus");
                if (s.State == state) return;
                if (state == Native.SERVICE_RUNNING && s.State == Native.SERVICE_STOPPED) throw new WorkError(Outcome.StayFailed, "service " + s.ExitCode, "the service stopped by itself (" + s.ExitCode + ")");
                if (clock.ElapsedMilliseconds >= ms) throw new WorkError(Outcome.StayFailed, "service", "the service is in state " + s.State + " after " + ms + " ms");
                Thread.Sleep(50);
            }
        }

        /// <summary>Service, entry, folder. What is not there is no error, so a half removed one goes too.</summary>
        public void Remove(Action<string> log)
        {
            OwnFile.Release();
            Stop(log);
            WithService(h => { if (!Native.DeleteService(h) && Marshal.GetLastWin32Error() != Native.ERROR_SERVICE_MARKED_FOR_DELETE) throw Last("DeleteService"); }, false);
            Registry.LocalMachine.DeleteSubKeyTree(EntryKey, false);
            string command;
            for (int i = 0; i < 50 && ServiceState(out command) != 0; i++) Thread.Sleep(100);
            if (Directory.Exists(Folder))
            {
                if ((File.GetAttributes(Folder) & FileAttributes.ReparsePoint) != 0) Directory.Delete(Folder);
                else
                {
                    try { Retry(() => File.Delete(ExePath)); }
                    catch (UnauthorizedAccessException) { Aside(log); } // it runs: "Uninstall" in Windows' list of apps starts it from there
                    Directory.Delete(Folder, true);
                }
            }
            Sweep(ProgramFiles, Path.GetFileName(Folder));
            log("service, entry and folder removed");
        }

        /// <summary>
        /// A program that runs cannot be deleted, but it can be moved. It goes into a folder with a name of its own beside ours, and
        /// Windows' command line deletes that one once the window is closed.
        /// </summary>
        private static void Aside(Action<string> log)
        {
            string dir = Folder + "." + Guid.NewGuid().ToString("N");
            var rights = new DirectorySecurity();
            rights.SetSecurityDescriptorSddlForm(FolderRights);
            Directory.CreateDirectory(dir, rights);
            File.Move(ExePath, Path.Combine(dir, Exe));
            string sys = Environment.SystemDirectory;
            // /d: no commands of the person's own at its start
            var p = new ProcessStartInfo(Path.Combine(sys, "cmd.exe"), "/d /c for /l %i in (1,1,900) do @(if exist \"" + dir + "\" (rd /s /q \"" + dir + "\" 2>nul & \"" + Path.Combine(sys, "PING.EXE") + "\" -n 2 127.0.0.1 >nul) else exit)")
            {
                UseShellExecute = false,
                CreateNoWindow = true,
                WorkingDirectory = sys
            };
            p.EnvironmentVariables.Clear();
            p.EnvironmentVariables["SystemRoot"] = Path.GetDirectoryName(sys);
            using (Process.Start(p)) { }
            log("the running program was moved aside; it is deleted when its window is closed");
        }

        /// <summary>
        /// Folders an earlier removal could not delete because the window stayed open: our name, a dot, 32 digits. The pattern alone is
        /// not enough, for Windows "name.*" also means the name without a dot, our own folder.
        /// </summary>
        internal static void Sweep(string where, string name)
        {
            foreach (string d in Directory.GetDirectories(where, name + ".*"))
            {
                Guid g;
                string last = Path.GetFileName(d);
                if (last.Length != name.Length + 33 || last[name.Length] != '.' || !Guid.TryParseExact(last.Substring(name.Length + 1), "N", out g)) continue;
                try { if ((File.GetAttributes(d) & FileAttributes.ReparsePoint) == 0) Directory.Delete(d, true); }
                catch (IOException) { }
                catch (UnauthorizedAccessException) { }
            }
        }

        /// <summary>A program that has just ended keeps its file for a moment.</summary>
        private static void Retry(Action a)
        {
            for (int i = 0; ; i++)
            {
                try { a(); return; }
                catch (IOException) { if (i == 30) throw new UnauthorizedAccessException(); }
                catch (UnauthorizedAccessException) { if (i == 30) throw; }
                Thread.Sleep(100);
            }
        }

        private static void WithManager(Action<IntPtr> job)
        {
            IntPtr m = Native.OpenSCManagerW(null, null, Native.SC_MANAGER_CONNECT | Native.SC_MANAGER_CREATE_SERVICE);
            if (m == IntPtr.Zero) throw Last("OpenSCManager");
            try { job(m); }
            finally { Native.CloseServiceHandle(m); }
        }

        private static void WithService(Action<IntPtr> job, bool must)
        {
            WithManager(m =>
            {
                IntPtr h = Native.OpenServiceW(m, ServiceName, Native.SERVICE_ALL_ACCESS);
                if (h == IntPtr.Zero)
                {
                    if (!must && Marshal.GetLastWin32Error() == Native.ERROR_SERVICE_DOES_NOT_EXIST) return;
                    throw Last("OpenService");
                }
                try { job(h); }
                finally { Native.CloseServiceHandle(h); }
            });
        }

        private static WorkError Last(string call)
        {
            int e = Marshal.GetLastWin32Error();
            return new WorkError(Outcome.StayFailed, e.ToString(), call + " failed: error " + e);
        }
    }
}
