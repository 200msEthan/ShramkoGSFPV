// Which programs are DJI's and at work. A service has no view of a person's windows (Windows keeps them apart), so this goes by
// facts of the process: where its file lies, who made it, whether it loaded DJI's USB library. Read from DJI Assistant 2
// 2.1.42 and the FPV series, and from DJI Studio 1.2 (files and entries in the list of apps only):
//  - DJI Assistant 2 can be installed anywhere. Its installer writes the folder into Windows' list of apps, where only
//    administrators can write; every program below that folder counts. So do programs below a folder "DJI Product" (the
//    installer's own proposal), "DJI Assistant 2..." or "DJIEngine" (where its window and its hidden parts lie), which also finds
//    a folder that was moved and left a link behind.
//  - Its window is DJIBrowser.exe (the file says "GitHub, Inc."), several of its files name no maker at all, so the folder counts
//    and not the maker. DJIService.exe and DJIServiceCore.exe have no window and can stay when the window is closed.
//  - DJI Studio (a video editor) starts with Windows and stays in the background for days. It never uses a controller. So a
//    program from any other folder counts only when it has a USB library loaded (libusb0*.dll, libusb-1.0.dll; DJI Assistant 2
//    brings both, DJI Studio neither): DJI's driver of this channel is used through one of them. Only programs with "DJI" in
//    their path are looked into at all.

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Security;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.Win32;

namespace Shramko.ControllerSetup
{
    /// <summary>A program's folder from Windows' list of apps.</summary>
    internal sealed class Place
    {
        public string[] Folder;
        /// <summary>DJI Assistant 2 lies here; otherwise another program, which has the last word about its own folder</summary>
        public bool Dji;
        public string Title;

        /// <summary>One entry of the list. null when it names no folder of its own (a whole disk, Windows' folders).</summary>
        public static Place Of(string name, string maker, string folder)
        {
            folder = (folder ?? "").Trim().Trim('"').Replace('/', '\\').TrimEnd('\\');
            if (folder.Length < 4 || folder[1] != ':' || folder[2] != '\\') return null;
            foreach (Environment.SpecialFolder f in Shared)
                if (string.Equals(folder, Environment.GetFolderPath(f), StringComparison.OrdinalIgnoreCase)) return null;
            name = (name ?? "").Trim();
            int version = name.IndexOf(" version ", StringComparison.OrdinalIgnoreCase);
            return new Place
            {
                Folder = folder.Split('\\'),
                Dji = name.StartsWith(DjiRule.Assistant, StringComparison.OrdinalIgnoreCase) && DjiRule.NamesDji(maker),
                Title = version > 0 ? name.Substring(0, version) : name
            };
        }

        private static readonly Environment.SpecialFolder[] Shared =
        {
            Environment.SpecialFolder.Windows, Environment.SpecialFolder.System, Environment.SpecialFolder.ProgramFiles, Environment.SpecialFolder.ProgramFilesX86,
            Environment.SpecialFolder.CommonProgramFiles, Environment.SpecialFolder.CommonProgramFilesX86, Environment.SpecialFolder.CommonApplicationData
        };

        /// <summary>The list of apps of the computer, for 64-bit and 32-bit programs (DJI's are 32-bit). Reads only.</summary>
        public static List<Place> Installed()
        {
            var all = new List<Place>();
            foreach (RegistryView view in new[] { RegistryView.Registry64, RegistryView.Registry32 })
                using (RegistryKey machine = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, view))
                using (RegistryKey list = machine.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall", false))
                    foreach (string id in list == null ? new string[0] : list.GetSubKeyNames())
                    {
                        // an entry that is closed to this person, or removed just now, is left out; the others count
                        try
                        {
                            Place p = Read(list, id);
                            if (p != null) all.Add(p);
                        }
                        catch (SecurityException) { }
                        catch (UnauthorizedAccessException) { }
                        catch (IOException) { }
                    }
            return all;
        }

        private static Place Read(RegistryKey list, string id)
        {
            using (RegistryKey k = list.OpenSubKey(id, false))
                return k == null ? null : Of(k.GetValue("DisplayName") as string, k.GetValue("Publisher") as string, k.GetValue("InstallLocation") as string ?? k.GetValue("Inno Setup: App Path") as string);
        }
    }

    /// <summary>The rule alone, without Windows (tests).</summary>
    internal static class DjiRule
    {
        public const string Assistant = "DJI Assistant 2";
        private const string Product = "DJI Product", Engine = "DJIEngine", Service = "DJIService.exe";
        private static readonly string[] BackgroundParts = { Service, "DJIServiceCore.exe" };
        private static readonly Regex Name = new Regex(@"\bDJI\b", RegexOptions.CultureInvariant);

        public static bool NamesDji(string maker) { return Name.IsMatch(maker ?? ""); }

        /// <summary>Worth a closer look. No other program is looked into.</summary>
        public static bool LooksDji(string path) { return path.IndexOf("DJI", StringComparison.OrdinalIgnoreCase) >= 0; }

        /// <summary>
        /// Below a folder of DJI Assistant 2? title: what the person calls it, "DJI Assistant 2 (Consumer Drones Series)". Every
        /// name also in Windows' short form.
        /// </summary>
        public static bool InDjiFolder(string path, IEnumerable<Place> places, out string title)
        {
            title = null;
            string[] parts = path.Split('\\');
            int file = parts.Length - 1;
            for (int i = 1; i < file; i++)
            {
                if (Same(parts[i], Product)) { title = i + 1 < file ? parts[i + 1] : Bare(parts[file]); return true; }
                if (Same(parts[i], Assistant) || parts[i].StartsWith(Assistant, StringComparison.OrdinalIgnoreCase)) { title = parts[i]; return true; }
                if (Same(parts[i], Engine)) { title = Assistant; return true; }
            }
            // the deepest folder decides: DJI Studio in E:\soft\DJI Studio stays another program when DJI Assistant 2 was put right into E:\soft
            Place best = null;
            foreach (Place p in places)
            {
                if (p.Folder.Length > file || (best != null && (p.Folder.Length < best.Folder.Length || (p.Folder.Length == best.Folder.Length && best.Dji)))) continue;
                int same = 0;
                while (same < p.Folder.Length && Same(parts[same], p.Folder[same])) same++;
                if (same == p.Folder.Length) best = p;
            }
            if (best == null || !best.Dji) return false;
            title = best.Title;
            return true;
        }

        /// <summary>The same name, or one is Windows' short form of the other: "DJIPRO~1" for "DJI Product".</summary>
        internal static bool Same(string a, string b)
        {
            if (string.Equals(a, b, StringComparison.OrdinalIgnoreCase)) return true;
            int t = a.IndexOf('~');
            if (t < 0) { string x = a; a = b; b = x; t = a.IndexOf('~'); }
            return t > 0 && t + 1 < a.Length && char.IsDigit(a[t + 1]) && b.Replace(" ", "").Replace(".", "").StartsWith(a.Substring(0, t), StringComparison.OrdinalIgnoreCase);
        }

        public static string Bare(string file) { return file.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) ? file.Substring(0, file.Length - 4) : file; }

        /// <summary>One of DJI Assistant 2's two parts without a window.</summary>
        public static AtWork PartOf(string path)
        {
            string file = path.Substring(path.LastIndexOf('\\') + 1);
            return Array.Exists(BackgroundParts, b => Same(b, file)) ? AtWork.Background : AtWork.Yes;
        }

        /// <summary>
        /// A program from any other folder: it reads USB devices, and its file names DJI, or it is a part of DJI Assistant 2 that
        /// names nobody (DJIService.exe, whatever has DJI's own library). In a folder nobody knows it counts as open.
        /// </summary>
        public static bool Elsewhere(string path, string maker, ICollection<string> usbLibraries)
        {
            if (usbLibraries.Count == 0) return false;
            foreach (string l in usbLibraries) if (l.IndexOf("_dji", StringComparison.OrdinalIgnoreCase) > 0) return true;
            return NamesDji(maker) || Same(path.Substring(path.LastIndexOf('\\') + 1), Service);
        }
    }

    /// <summary>What there is to know about the running programs. The tests bring their own.</summary>
    internal interface IProcesses
    {
        ICollection<uint> Ids();
        /// <summary>
        /// The file of the program as Windows has it, "" when it is nobody's program (a service, a part of Windows, closed to us).
        /// </summary>
        string Path(uint id);
        /// <summary>the file by the name it was started with, which can go over a link; "" when it cannot be read (yet)</summary>
        string Started(uint id);
        string Maker(uint id);
        /// <summary>the names of its libusb*.dll</summary>
        ICollection<string> UsbLibraries(uint id);
        /// <summary>null when it cannot be watched; otherwise it tells the end of the program, and the id is not used again meanwhile</summary>
        IDisposable Watch(uint id, out Func<bool> ended);
        List<Place> Places();
    }

    /// <summary>Looks at the running programs. Cheap to ask again and again: a program is examined once, then only watched.</summary>
    internal sealed class DjiPrograms
    {
        /// <summary>a process id may be used again for another program: what was no DJI program is examined again after this (chosen)</summary>
        public const long AgainMs = 30000;
        /// <summary>a program that looks like DJI's is examined again so soon while it is young: in its first moment little can be read (chosen)</summary>
        public const long YoungMs = 1000;
        /// <summary>a program made by DJI may load its USB library later (chosen)</summary>
        public const long LibraryMs = 2000;
        /// <summary>a program is young for so long (chosen)</summary>
        private const long GrownMs = 60000;

        private sealed class Known
        {
            public AtWork Work;
            public string Path = "", File = "", Title = "";
            public bool Dji, Looks; // made by DJI; "DJI" is in its path
            public long First, At;
            public IDisposable Watched;
            public Func<bool> Ended;
        }

        private readonly Dictionary<uint, Known> known = new Dictionary<uint, Known>();
        private readonly IProcesses w;
        private readonly Func<long> clock;
        private List<Place> places = new List<Place>();
        private long placesAt = long.MinValue;

        public DjiPrograms(IProcesses processes, Func<long> clock) { w = processes; this.clock = clock; }

        public DjiPrograms()
        {
            Stopwatch time = Stopwatch.StartNew();
            w = new WindowsProcesses();
            clock = () => time.ElapsedMilliseconds;
        }

        public DjiNow Look() { lock (known) return Examined(); }

        private DjiNow Examined()
        {
            ICollection<uint> here = w.Ids();
            foreach (uint id in new List<uint>(known.Keys))
            {
                Known k = known[id];
                if (here.Contains(id) && (k.Watched == null || !k.Ended())) continue;
                if (k.Watched != null) k.Watched.Dispose();
                known.Remove(id);
            }
            var now = new DjiNow();
            foreach (uint id in here)
            {
                Known k;
                if (!known.TryGetValue(id, out k) || (k.Watched == null && clock() - k.At >= Pause(k))) known[id] = k = Examine(id, k);
                if (k.Work == AtWork.No) continue;
                if (k.Work > now.Work) { now.Work = k.Work; now.Title = k.Title; now.Files.Clear(); }
                if (k.Work == now.Work && !now.Files.Contains(k.File)) now.Files.Add(k.File);
            }
            now.Files.Sort(StringComparer.OrdinalIgnoreCase);
            return now;
        }

        private long Pause(Known k)
        {
            return Young(k) ? YoungMs : k.Dji ? LibraryMs : AgainMs;
        }

        private bool Young(Known k) { return k.Looks && clock() - k.First < GrownMs; }

        private Known Examine(uint id, Known before)
        {
            string path = w.Path(id);
            var k = new Known { At = clock(), Path = path, File = path.Substring(path.LastIndexOf('\\') + 1), Looks = DjiRule.LooksDji(path) };
            k.First = before != null && before.Path == path ? before.First : k.At;
            if (path.Length == 0 || k.File.StartsWith("Shramko", StringComparison.OrdinalIgnoreCase)) return k; // never our own, wherever it was put
            // DJI Assistant 2 may be installed while this runs. A new program that looks like it asks at once, any other now and then
            if (placesAt == long.MinValue || clock() - placesAt >= (Young(k) ? YoungMs : AgainMs)) { places = w.Places(); placesAt = clock(); }
            if (DjiRule.InDjiFolder(path, places, out k.Title)) k.Work = DjiRule.PartOf(path);
            else if (k.Looks)
            {
                string started = w.Started(id);
                if (DjiRule.InDjiFolder(started, places, out k.Title)) k.Work = DjiRule.PartOf(started);
                else
                {
                    string maker = w.Maker(id);
                    k.Dji = DjiRule.NamesDji(maker);
                    k.Title = DjiRule.Bare(k.File);
                    if (DjiRule.Elsewhere(path, maker, w.UsbLibraries(id))) k.Work = AtWork.Yes;
                }
            }
            if (k.Work != AtWork.No) k.Watched = w.Watch(id, out k.Ended);
            return k;
        }
    }

    internal sealed class WindowsProcesses : IProcesses
    {
        private const uint Inside = Native.PROCESS_QUERY_INFORMATION | Native.PROCESS_VM_READ;
        private readonly string windows = Environment.GetFolderPath(Environment.SpecialFolder.Windows) + "\\";
        private uint[] ids = new uint[1024];

        public ICollection<uint> Ids()
        {
            uint bytes;
            while (Native.K32EnumProcesses(ids, (uint)ids.Length * 4, out bytes) && bytes == ids.Length * 4) ids = new uint[ids.Length * 2];
            var here = new HashSet<uint>();
            for (int i = 0; i < bytes / 4; i++) if (ids[i] != 0) here.Add(ids[i]);
            return here;
        }

        public string Path(uint id)
        {
            uint session;
            if (!Native.ProcessIdToSessionId(id, out session) || session == 0) return ""; // services live in session 0, nobody sees a window there
            string path = With(id, Native.PROCESS_QUERY_LIMITED_INFORMATION, "", h =>
            {
                var name = new StringBuilder(1024);
                uint length = (uint)name.Capacity;
                return Native.QueryFullProcessImageNameW(h, 0, name, ref length) ? name.ToString() : "";
            });
            return path.StartsWith(windows, StringComparison.OrdinalIgnoreCase) ? "" : path;
        }

        public string Started(uint id)
        {
            return With(id, Inside, "", h =>
            {
                var name = new StringBuilder(1024);
                IntPtr first = First(h);
                return first != IntPtr.Zero && Native.K32GetModuleFileNameExW(h, first, name, (uint)name.Capacity) > 0 ? name.ToString() : "";
            });
        }

        /// <summary>
        /// The maker the program's file names, read from the running program and not from the file: the service never opens a file
        /// by a path that an ordinary user could turn into a link to somewhere else.
        /// </summary>
        public string Maker(uint id)
        {
            return With(id, Inside, "", h =>
            {
                IntPtr first = First(h);
                if (first == IntPtr.Zero) return "";
                return ImageMaker.Of((at, size) =>
                {
                    var b = new byte[size];
                    IntPtr got;
                    return Native.ReadProcessMemory(h, new IntPtr(first.ToInt64() + at), b, new IntPtr(size), out got) && got.ToInt64() == size ? b : null;
                });
            });
        }

        public ICollection<string> UsbLibraries(uint id)
        {
            return With(id, Inside, new List<string>(), h =>
            {
                var found = new List<string>();
                var modules = new IntPtr[2048];
                uint bytes;
                if (!Native.K32EnumProcessModulesEx(h, modules, (uint)(modules.Length * IntPtr.Size), out bytes, Native.LIST_MODULES_ALL)) return found;
                var name = new StringBuilder(260);
                for (int i = 0; i < Math.Min(modules.Length, (int)(bytes / IntPtr.Size)); i++)
                    if (Native.K32GetModuleBaseNameW(h, modules[i], name, (uint)name.Capacity) > 0 && name.ToString().StartsWith("libusb", StringComparison.OrdinalIgnoreCase)) found.Add(name.ToString());
                return found;
            });
        }

        /// <summary>the program itself comes first in the list of its modules</summary>
        private static IntPtr First(IntPtr process)
        {
            var first = new IntPtr[1];
            uint bytes;
            return Native.K32EnumProcessModulesEx(process, first, (uint)IntPtr.Size, out bytes, Native.LIST_MODULES_ALL) ? first[0] : IntPtr.Zero;
        }

        private static T With<T>(uint id, uint rights, T none, Func<IntPtr, T> job)
        {
            IntPtr h = Native.OpenProcess(rights, false, id);
            if (h == IntPtr.Zero) return none;
            try { return job(h); }
            finally { Native.CloseHandle(h); }
        }

        private sealed class Handle : IDisposable
        {
            public IntPtr H;
            public void Dispose() { if (H != IntPtr.Zero) Native.CloseHandle(H); H = IntPtr.Zero; }
        }

        public IDisposable Watch(uint id, out Func<bool> ended)
        {
            var h = new Handle { H = Native.OpenProcess(Native.SYNCHRONIZE, false, id) };
            ended = () => Native.WaitForSingleObject(h.H, 0) == Native.WAIT_OBJECT_0;
            return h.H == IntPtr.Zero ? null : h;
        }

        public List<Place> Places() { return Place.Installed(); }
    }

    /// <summary>
    /// "CompanyName" out of the version data of a program, read piece by piece from where Windows has loaded it. Every number in
    /// there is the program's own word, so each is checked before it is used; anything odd gives an empty name.
    /// </summary>
    internal static class ImageMaker
    {
        private const int Most = 65536;

        /// <summary>read(offset, size): the bytes from the start of the loaded program, null when they cannot be read</summary>
        public static string Of(Func<long, int, byte[]> read)
        {
            byte[] dos = read(0, 64);
            if (dos == null || dos[0] != 'M' || dos[1] != 'Z') return "";
            int pe = BitConverter.ToInt32(dos, 60);
            if (pe < 64 || pe > 4096) return "";
            byte[] head = read(pe, 24 + 136);
            if (head == null || BitConverter.ToUInt32(head, 0) != 0x4550) return "";
            int magic = BitConverter.ToUInt16(head, 24);
            int table = 24 + (magic == 0x20B ? 112 : magic == 0x10B ? 96 : -1000) + 2 * 8; // the third entry: resources
            if (table < 0) return "";
            long root = BitConverter.ToUInt32(head, table);
            if (root == 0) return "";
            // three levels of folders: kind (16: version data), name, language; then where the data is
            long at = 0;
            for (int level = 0; level < 3; level++)
            {
                byte[] dir = read(root + at, 16);
                if (dir == null) return "";
                int count = Math.Min(BitConverter.ToUInt16(dir, 12) + BitConverter.ToUInt16(dir, 14), 256);
                byte[] list = count == 0 ? null : read(root + at + 16, count * 8);
                if (list == null) return "";
                int i = 0;
                if (level == 0) while (i < count && BitConverter.ToUInt32(list, i * 8) != 16) i++;
                if (i == count) return "";
                uint next = BitConverter.ToUInt32(list, i * 8 + 4);
                if ((next & 0x80000000) != 0 != level < 2) return "";
                at = next & 0x7FFFFFFF;
            }
            byte[] where = read(root + at, 16);
            if (where == null) return "";
            uint size = BitConverter.ToUInt32(where, 4);
            byte[] data = size < 40 || size > Most ? null : read(BitConverter.ToUInt32(where, 0), (int)size);
            if (data == null) return "";
            const string key = "CompanyName\0";
            string text = Encoding.Unicode.GetString(data);
            int k = text.IndexOf(key, StringComparison.Ordinal);
            if (k < 0) return "";
            k += key.Length;
            if (k % 2 != 0) k++; // the value starts at a multiple of four bytes
            int end = k < text.Length ? text.IndexOf('\0', k) : -1;
            return end < 0 ? "" : text.Substring(k, Math.Min(end - k, 200));
        }
    }
}
