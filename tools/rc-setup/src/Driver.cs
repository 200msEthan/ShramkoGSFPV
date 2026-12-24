// The two changes this program can make, both on one stick channel: put Windows' own USB driver on it (Bind) and give the
// channel back to Windows (GiveBack). The method of Bind is the one proven on the DJI Goggles 3 by the same author
// (Shramko Goggles Link, orchestrator/winpnp.py bind_winusb): what Device Manager does under "Update driver, let me pick,
// WinUsb Device". The driver is winusb.sys through C:\Windows\INF\winusb.inf; nothing is brought along or downloaded.

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using Microsoft.Win32;
using Microsoft.Win32.SafeHandles;

namespace Shramko.ControllerSetup
{
    /// <summary>A step that did not work: what it means for the person and Windows' own number.</summary>
    internal sealed class WorkError : Exception
    {
        public readonly Outcome Outcome;
        public readonly string Code;
        /// <summary>something on the channel is different from before, although the step did not work</summary>
        public bool Changed;
        /// <summary>the channel has the whole change, only its controller has left; it is ready at the next plug-in</summary>
        public bool Set;
        public WorkError(Outcome outcome, string code, string text) : base(text) { Outcome = outcome; Code = code; }
    }

    internal static class Driver
    {
        private static readonly Guid UsbDeviceClass = new Guid("88bae032-5a81-49f0-bc3d-a4ff138216d6");
        /// <summary>how long Windows may take to settle a channel after a change (estimate; the rehearsal prints the real times)</summary>
        private const int SettleMs = 45000;

        private static string InfPath
        {
            get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "INF", "winusb.inf"); }
        }

        /// <summary>Windows' own driver is there and has the entry we need. Touches no device.</summary>
        public static void CheckWindowsDriver(Action<string> log)
        {
            if (!File.Exists(InfPath)) throw new WorkError(Outcome.NoInf, "winusb.inf", "winusb.inf is not in Windows' INF folder");
            Guid cls = UsbDeviceClass;
            IntPtr set = Native.SetupDiCreateDeviceInfoList(ref cls, IntPtr.Zero);
            if (set == Native.Invalid) throw Last(Outcome.Failed, "SetupDiCreateDeviceInfoList");
            try { PickDriver(set, IntPtr.Zero, log); }
            finally { Native.SetupDiDestroyDeviceInfoList(set); }
        }

        /// <summary>
        /// Puts WinUSB on the channel and registers the interface id. On any failure the channel is given back to Windows, so it
        /// never stays half changed; the error says so.
        /// </summary>
        public static void Bind(StickChannel c, Action<string> log)
        {
            Guard(c.InstanceId);
            string before = Describe(c);
            // Windows' driver is on it already and only the interface id is missing (someone chose the driver by hand)
            bool repair = c.Ours && c.Started && c.Problem == 0;
            // first ask whether the channel is free. A driver that is in use refuses here, and nothing has been changed yet
            Release(c, log);
            bool complete = false;
            try
            {
                bool reboot = !repair && Install(c.InstanceId, log);
                WriteGuid(c.InstanceId, log);
                complete = true;
                // winusb.sys reads the ids when it starts. The winusb.inf of newer Windows brings an id of its own, so there the
                // channel is open to programs at once and a waiting browser may hold it by now: our id then counts from the next
                // plug-in and nothing is stopped again. On Windows 10 there is no such id and the restart makes ours known.
                StickChannel set = Pnp.ReadChannel(c.InstanceId);
                if (set != null && set.Ready && Pnp.InterfacePaths(set).Count > 0) log("the channel is open to programs, no restart of it needed");
                else Restart(c.InstanceId, log);
                StickChannel now = WaitFor(c.InstanceId, n => n.Ready && Pnp.InterfacePaths(n).Count > 0, 10000);
                if (now == null) throw new WorkError(Outcome.Unplugged, "gone", "the controller left while the driver was being set");
                if (!now.Ready)
                {
                    if (reboot) throw new WorkError(Outcome.Restart, "restart", "Windows wants a restart to finish: " + Describe(now)) { Changed = true };
                    throw new WorkError(Outcome.Failed, "problem " + now.Problem, "the channel did not start with WinUSB: " + Describe(now));
                }
                log("interface " + c.Number + ": was " + before + ", is " + Describe(now) + (reboot ? " (Windows asked for a restart, not needed)" : ""));
            }
            catch (Exception any)
            {
                WorkError e = any as WorkError ?? new WorkError(Outcome.Failed, any.GetType().Name, any.GetType().Name + " " + any.Message);
                log("stopped: " + e.Message);
                if (e.Outcome == Outcome.Restart) throw; // installed and registered; only the start is left to the restart
                bool gone = !Pnp.IsPresent(c.InstanceId);
                if (repair && !gone) // only an id was added to a driver that was there before
                {
                    e.Changed = complete;
                    throw e;
                }
                if (gone && complete) throw new WorkError(Outcome.Unplugged, "gone", "unplugged after the driver was set; it is ready at the next plug-in") { Changed = true, Set = true };
                throw PutBack(c, before, gone ? new WorkError(Outcome.Unplugged, "gone", e.Message) : e, log);
            }
        }

        private static WorkError PutBack(StickChannel c, string before, WorkError why, Action<string> log)
        {
            try
            {
                StickChannel now = GiveBack(c, log);
                log("put back: was " + before + ", is " + (now == null ? "not connected" : Describe(now)));
                if (now == null || (string.Equals(now.Service, c.Service, StringComparison.OrdinalIgnoreCase) && string.Equals(now.Inf, c.Inf, StringComparison.OrdinalIgnoreCase)))
                    return why;
                return Left(why, "; the channel now has " + Describe(now));
            }
            catch (WorkError e)
            {
                log("could not put it back: " + e.Message);
                return Left(why, "; putting it back failed too: " + e.Message);
            }
        }

        /// <summary>The channel is not as before. Whatever stopped the step, the words must say that and not "nothing was changed".</summary>
        private static WorkError Left(WorkError why, string more)
        {
            return new WorkError(why.Outcome == Outcome.Unplugged ? why.Outcome : Outcome.FailedLeft, why.Code, why.Message + more) { Changed = true };
        }

        /// <summary>
        /// Removes the channel's entry (its driver choice and our interface id) and lets Windows find it anew, so Windows takes the
        /// best driver it has: DJI's when DJI Assistant 2 is installed, otherwise none. Returns the channel afterwards, null when
        /// it is not connected.
        /// </summary>
        public static StickChannel GiveBack(StickChannel c, Action<string> log)
        {
            AllowOnly(c.InstanceId);
            if (Pnp.IsPresent(c.InstanceId)) Guard(c.InstanceId); // connected: it must be the stick channel still
            Release(c, log);
            RemoveEntry(c, log);
            uint parent;
            if (Native.CM_Locate_DevNodeW(out parent, c.ParentId, Native.CM_LOCATE_DEVNODE_NORMAL) != Native.CR_SUCCESS) return null;
            uint rc = Native.CM_Reenumerate_DevNode(parent, Native.CM_REENUMERATE_SYNCHRONOUS);
            if (rc != Native.CR_SUCCESS) log("CM_Reenumerate_DevNode of the controller: " + rc);
            var clock = Stopwatch.StartNew();
            StickChannel now = WaitFor(c.InstanceId, Settled, SettleMs);
            log("Windows settled after " + clock.ElapsedMilliseconds + " ms: " + (now == null ? "not connected" : Describe(now)));
            return now;
        }

        /// <summary>
        /// The same for a controller that is not connected: Windows keeps its entry with the driver choice, and would use it at the
        /// next plug-in. Without the entry it chooses anew.
        /// </summary>
        public static void Forget(StickChannel c, Action<string> log)
        {
            AllowOnly(c.InstanceId);
            if (!Pnp.Away().Exists(a => a.Ours && string.Equals(a.InstanceId, c.InstanceId, StringComparison.OrdinalIgnoreCase))) return;
            RemoveEntry(c, log);
        }

        private static void RemoveEntry(StickChannel c, Action<string> log)
        {
            IntPtr set = Native.SetupDiCreateDeviceInfoList(IntPtr.Zero, IntPtr.Zero);
            if (set == Native.Invalid) throw Last(Outcome.Failed, "SetupDiCreateDeviceInfoList");
            IntPtr data = IntPtr.Zero;
            try
            {
                data = OpenDevice(set, c.InstanceId);
                bool reboot;
                if (!Native.DiUninstallDevice(IntPtr.Zero, set, data, 0, out reboot)) throw Last(Outcome.Failed, "DiUninstallDevice");
                log("interface " + c.Number + ": entry removed" + (reboot ? ", Windows asks for a restart" : ""));
                if (reboot) throw new WorkError(Outcome.Restart, "restart", "Windows wants a restart to finish taking the driver off") { Changed = true };
            }
            finally
            {
                if (data != IntPtr.Zero) Marshal.FreeHGlobal(data);
                Native.SetupDiDestroyDeviceInfoList(set);
            }
        }

        /// <summary>
        /// Stops the channel and starts it again. Another program that has it open refuses the stop, and then nothing has changed.
        /// </summary>
        private static void Release(StickChannel c, Action<string> log)
        {
            StickChannel now = Pnp.ReadChannel(c.InstanceId);
            if (now == null || !now.Started) return;
            uint inst = Locate(c.InstanceId), veto;
            var name = new char[512];
            uint rc = Native.CM_Query_And_Remove_SubTreeW(inst, out veto, name, (uint)name.Length, Native.CM_REMOVE_UI_NOT_OK | Native.CM_REMOVE_NO_RESTART);
            if (rc == Native.CR_REMOVE_VETOED)
                throw new WorkError(Outcome.Busy, "in use", "interface " + c.Number + " is in use (veto " + veto + " " + Mask.Text(new string(name).TrimEnd('\0')) + ") and was left as it was");
            if (rc != Native.CR_SUCCESS) { log("interface " + c.Number + ": could not be stopped first (" + rc + ")"); return; }
            rc = Native.CM_Setup_DevNode(inst, 0);
            if (rc != Native.CR_SUCCESS) log("interface " + c.Number + ": CM_Setup_DevNode " + rc);
            StickChannel again = WaitFor(c.InstanceId, n => n.Started, 5000);
            log("interface " + c.Number + ": free to change" + (again != null && again.Started ? "" : ", not started again yet"));
        }

        private static bool Install(string id, Action<string> log)
        {
            Guard(id);
            IntPtr set = Native.SetupDiCreateDeviceInfoList(IntPtr.Zero, IntPtr.Zero);
            if (set == Native.Invalid) throw Last(Outcome.Failed, "SetupDiCreateDeviceInfoList");
            IntPtr data = IntPtr.Zero;
            try
            {
                data = OpenDevice(set, id);
                // the list of drivers is built for the device's class, and winusb.inf belongs to the class "USB devices": the channel
                // is moved there first, as Device Manager does when the person picks that class
                byte[] cls = Encoding.Unicode.GetBytes(UsbDeviceClass.ToString("B").ToUpperInvariant() + "\0");
                var dd = (Native.SP_DEVINFO_DATA)Marshal.PtrToStructure(data, typeof(Native.SP_DEVINFO_DATA));
                if (!Native.SetupDiSetDeviceRegistryPropertyW(set, ref dd, Native.SPDRP_CLASSGUID, cls, (uint)cls.Length)) throw Last(Outcome.Failed, "SetupDiSetDeviceRegistryProperty");
                dd = new Native.SP_DEVINFO_DATA { Size = (uint)Marshal.SizeOf(typeof(Native.SP_DEVINFO_DATA)) };
                if (!Native.SetupDiEnumDeviceInfo(set, 0, ref dd)) throw Last(Outcome.Failed, "SetupDiEnumDeviceInfo");
                Marshal.StructureToPtr(dd, data, false);

                Native.SP_DRVINFO_DATA driver = PickDriver(set, data, log);
                if (!Native.SetupDiSetSelectedDriverW(set, data, ref driver)) throw Last(Outcome.Failed, "SetupDiSetSelectedDriver");
                bool reboot;
                if (!Native.DiInstallDevice(IntPtr.Zero, set, data, ref driver, 0, out reboot)) throw Last(Outcome.Failed, "DiInstallDevice");
                log("Windows' driver installed" + (reboot ? ", Windows asks for a restart" : ""));
                return reboot;
            }
            finally
            {
                if (data != IntPtr.Zero) Marshal.FreeHGlobal(data);
                Native.SetupDiDestroyDeviceInfoList(set);
            }
        }

        /// <summary>The plain WinUSB entry of winusb.inf, for one device (data) or for the class alone (data zero).</summary>
        private static Native.SP_DRVINFO_DATA PickDriver(IntPtr set, IntPtr data, Action<string> log)
        {
            var p = new Native.SP_DEVINSTALL_PARAMS { Size = (uint)Marshal.SizeOf(typeof(Native.SP_DEVINSTALL_PARAMS)) };
            if (!Native.SetupDiGetDeviceInstallParamsW(set, data, ref p)) throw Last(Outcome.Failed, "SetupDiGetDeviceInstallParams");
            p.Flags |= Native.DI_ENUMSINGLEINF;
            p.FlagsEx |= Native.DI_FLAGSEX_ALLOWEXCLUDEDDRVS;
            p.DriverPath = InfPath;
            if (!Native.SetupDiSetDeviceInstallParamsW(set, data, ref p)) throw Last(Outcome.Failed, "SetupDiSetDeviceInstallParams");
            if (!Native.SetupDiBuildDriverInfoList(set, data, Native.SPDIT_CLASSDRIVER)) throw Last(Outcome.Failed, "SetupDiBuildDriverInfoList");
            var drivers = new List<Native.SP_DRVINFO_DATA>();
            var entries = new List<InfEntry>();
            for (uint i = 0; ; i++)
            {
                var d = new Native.SP_DRVINFO_DATA { Size = (uint)Marshal.SizeOf(typeof(Native.SP_DRVINFO_DATA)) };
                if (!Native.SetupDiEnumDriverInfoW(set, data, Native.SPDIT_CLASSDRIVER, i, ref d))
                {
                    if (Marshal.GetLastWin32Error() != Native.ERROR_NO_MORE_ITEMS) throw Last(Outcome.Failed, "SetupDiEnumDriverInfo");
                    break;
                }
                drivers.Add(d);
                entries.Add(Detail(set, data, d));
            }
            int k = InfChoice.Pick(entries);
            if (k < 0)
            {
                foreach (InfEntry e in entries) log("winusb.inf has: [" + e.Section + "] " + e.HardwareId);
                throw new WorkError(Outcome.NoInf, "winusb.inf", "winusb.inf has no plain WinUSB entry (" + entries.Count + " others)");
            }
            log("winusb.inf: entry [" + entries[k].Section + "] " + entries[k].HardwareId + ", version " + Version(drivers[k].Version));
            return drivers[k];
        }

        private static InfEntry Detail(IntPtr set, IntPtr data, Native.SP_DRVINFO_DATA d)
        {
            const int size = 16384;
            IntPtr buffer = Marshal.AllocHGlobal(size);
            try
            {
                for (int i = 0; i < size; i += 4) Marshal.WriteInt32(buffer, i, 0);
                Marshal.WriteInt32(buffer, Native.DetailSize);
                uint needed;
                if (!Native.SetupDiGetDriverInfoDetailW(set, data, ref d, buffer, size, out needed)) return new InfEntry { Description = d.Description };
                return new InfEntry
                {
                    Description = d.Description,
                    Section = Marshal.PtrToStringUni(IntPtr.Add(buffer, Native.DetailSection)),
                    HardwareId = Marshal.PtrToStringUni(IntPtr.Add(buffer, Native.DetailHardwareId))
                };
            }
            finally { Marshal.FreeHGlobal(buffer); }
        }

        /// <summary>Adds our interface id to DeviceInterfaceGUIDs; ids that are there stay.</summary>
        private static void WriteGuid(string id, Action<string> log)
        {
            Guard(id);
            IntPtr set = Native.SetupDiCreateDeviceInfoList(IntPtr.Zero, IntPtr.Zero);
            if (set == Native.Invalid) throw Last(Outcome.Failed, "SetupDiCreateDeviceInfoList");
            IntPtr data = IntPtr.Zero;
            try
            {
                data = OpenDevice(set, id);
                IntPtr key = Native.SetupDiOpenDevRegKey(set, data, Native.DICS_FLAG_GLOBAL, 0, Native.DIREG_DEV, Native.KEY_QUERY_VALUE | Native.KEY_SET_VALUE);
                if (key == Native.Invalid) throw Last(Outcome.Failed, "SetupDiOpenDevRegKey");
                using (RegistryKey k = RegistryKey.FromHandle(new SafeRegistryHandle(key, true)))
                {
                    var all = new List<string>(k.GetValue("DeviceInterfaceGUIDs") as string[] ?? new string[0]);
                    if (!all.Exists(g => string.Equals(g, Pnp.InterfaceGuid, StringComparison.OrdinalIgnoreCase))) all.Add(Pnp.InterfaceGuid);
                    k.SetValue("DeviceInterfaceGUIDs", all.ToArray(), RegistryValueKind.MultiString);
                }
                log("interface id registered");
            }
            catch (UnauthorizedAccessException e) { throw new WorkError(Outcome.Failed, "registry", "the interface id could not be written: " + e.GetType().Name); }
            catch (IOException e) { throw new WorkError(Outcome.Failed, "registry", "the interface id could not be written: " + e.GetType().Name); }
            finally
            {
                if (data != IntPtr.Zero) Marshal.FreeHGlobal(data);
                Native.SetupDiDestroyDeviceInfoList(set);
            }
        }

        /// <summary>winusb.sys reads the interface id when it starts, so the channel is stopped and started once more.</summary>
        private static void Restart(string id, Action<string> log)
        {
            Guard(id);
            uint inst = Locate(id);
            uint off = Native.CM_Disable_DevNode(inst, Native.CM_DISABLE_UI_NOT_OK);
            uint on = 0;
            for (int tries = 0; tries < 5; tries++)
            {
                on = Native.CM_Enable_DevNode(inst, 0);
                if (on == Native.CR_SUCCESS || on == Native.CR_NO_SUCH_DEVNODE) break;
                Thread.Sleep(300);
            }
            log("channel restarted (" + off + "/" + on + ")");
            if (on == Native.CR_NO_SUCH_DEVNODE || !Pnp.IsPresent(id)) throw new WorkError(Outcome.Unplugged, "gone", "the controller left during the restart of its channel");
            if (on != Native.CR_SUCCESS) throw new WorkError(Outcome.Failed, "CM " + on, "the channel could not be started again (" + on + ")");
        }

        /// <summary>Nothing pending in Windows and the channel has a driver that runs, or has said it finds none.</summary>
        private static bool Settled(StickChannel c)
        {
            if (!Quiet()) return false;
            return (c.Service.Length > 0 && (c.Started || c.Problem != 0)) || c.Problem == Native.CM_PROB_FAILED_INSTALL;
        }

        public static bool Quiet() { return Native.CMP_WaitNoPendingInstallEvents(0) == Native.WAIT_OBJECT_0; }

        /// <summary>Waits until the channel is as asked; returns what it is at the end, null when it is not connected.</summary>
        private static StickChannel WaitFor(string id, Predicate<StickChannel> good, int ms)
        {
            var clock = Stopwatch.StartNew();
            while (true)
            {
                StickChannel c = Pnp.ReadChannel(id);
                if (c != null && good(c)) return c;
                if (clock.ElapsedMilliseconds >= ms) return c;
                Thread.Sleep(100);
            }
        }

        private static IntPtr OpenDevice(IntPtr set, string id)
        {
            var dd = new Native.SP_DEVINFO_DATA { Size = (uint)Marshal.SizeOf(typeof(Native.SP_DEVINFO_DATA)) };
            if (!Native.SetupDiOpenDeviceInfoW(set, id, IntPtr.Zero, 0, ref dd)) throw Last(Outcome.Failed, "SetupDiOpenDeviceInfo");
            IntPtr data = Marshal.AllocHGlobal(Marshal.SizeOf(typeof(Native.SP_DEVINFO_DATA)));
            Marshal.StructureToPtr(dd, data, false);
            return data;
        }

        private static uint Locate(string id)
        {
            uint inst, rc = Native.CM_Locate_DevNodeW(out inst, id, Native.CM_LOCATE_DEVNODE_NORMAL);
            if (rc != Native.CR_SUCCESS) throw new WorkError(Outcome.Unplugged, "gone", "the controller is not connected any more (" + rc + ")");
            return inst;
        }

        /// <summary>Asked again right before every change: is this id, now, a stick channel of an allowed controller?</summary>
        private static void Guard(string id)
        {
            AllowOnly(id);
            if (Pnp.ReadChannel(id) != null) return;
            if (!Pnp.IsPresent(id)) throw new WorkError(Outcome.Unplugged, "gone", "the controller is not connected any more");
            throw new WorkError(Outcome.NotAllowed, "not allowed", "this is not the stick channel of a controller this program may touch");
        }

        /// <summary>The part of the check that also holds for a controller that was unplugged in the middle.</summary>
        private static void AllowOnly(string id)
        {
            UsbId u = UsbId.Parse(id);
            if (!AllowList.IsController(u) || u.Interface == null)
                throw new WorkError(Outcome.NotAllowed, "not allowed", "this is not the stick channel of a controller this program may touch");
        }

        private static WorkError Last(Outcome o, string call)
        {
            int e = Marshal.GetLastWin32Error();
            string code = (e & 0xFFFF0000) == 0 ? e.ToString() : "0x" + e.ToString("X8");
            return new WorkError(o, code, call + " failed: error " + code);
        }

        public static string Describe(StickChannel c)
        {
            return (c.Service.Length == 0 ? "no driver" : c.Service + " (" + c.Inf + ")") + (c.Problem != 0 ? ", problem " + c.Problem : "") + (c.Started ? ", running" : "");
        }

        private static string Version(ulong v)
        {
            return (v >> 48) + "." + ((v >> 32) & 0xFFFF) + "." + ((v >> 16) & 0xFFFF) + "." + (v & 0xFFFF);
        }
    }
}
