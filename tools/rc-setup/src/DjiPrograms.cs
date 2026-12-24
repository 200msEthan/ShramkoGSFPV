// Which programs are DJI's and at work. A service has no view of a person's windows (Windows keeps them apart), so this goes by
// facts of the process: where its file lies, who made it, whether it loaded DJI's USB library. Read from DJI Assistant 2
// 2.1.42 and the FPV series, and from DJI Studio 1.2 (files only):
//  - DJI Assistant 2 lies under "DJI Product". Its window is DJIBrowser.exe (the file says "GitHub, Inc."), several of its files
//    name no maker at all, so the folder counts and not the maker. DJIService.exe and DJIServiceCore.exe have no window and can
//    stay when the window is closed.
//  - DJI Studio (a video editor) starts with Windows and stays in the background for days. It never uses a controller. So a
//    program of DJI from another folder counts only when it has a USB library loaded (libusb0*.dll, libusb-1.0.dll; DJI
//    Assistant 2 brings both, DJI Studio neither): DJI's driver of this channel is used through one of them. Only programs with
//    "DJI" in their path are looked into at all.

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;

namespace Shramko.ControllerSetup
{
    /// <summary>The rule alone, without Windows (tests).</summary>
    internal static class DjiRule
    {
        private const string Folder = @"\DJI Product\";
        private static readonly string[] BackgroundParts = { "DJIService.exe", "DJIServiceCore.exe" };
        private static readonly Regex Name = new Regex(@"\bDJI\b", RegexOptions.CultureInvariant);

        /// <summary>
        /// What the person calls the program: the folder below "DJI Product" ("DJI Assistant 2 (Consumer Drones Series)"), elsewhere
        /// the name of the file.
        /// </summary>
        public static string Title(string path)
        {
            int at = path.IndexOf(Folder, StringComparison.OrdinalIgnoreCase);
            string[] below = at > 0 ? path.Substring(at + Folder.Length).Split('\\') : new string[0];
            string name = below.Length > 1 ? below[0] : path.Substring(path.LastIndexOf('\\') + 1);
            return name.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) ? name.Substring(0, name.Length - 4) : name;
        }

        public static bool NamesDji(string maker) { return Name.IsMatch(maker ?? ""); }

        public static bool InDjiFolder(string path) { return path.IndexOf(Folder, StringComparison.OrdinalIgnoreCase) > 0; }

        /// <summary>
        /// path: the file of the process; session: 0 is where services live, nobody sees a window there. maker and usbLibrary are
        /// asked only when they matter.
        /// </summary>
        public static AtWork Of(string path, uint session, Func<string> maker, Func<bool> usbLibrary)
        {
            if (string.IsNullOrEmpty(path) || session == 0) return AtWork.No;
            string file = path.Substring(path.LastIndexOf('\\') + 1);
            if (file.StartsWith("Shramko", StringComparison.OrdinalIgnoreCase)) return AtWork.No; // never our own, wherever it was put
            if (InDjiFolder(path)) return Array.Exists(BackgroundParts, b => string.Equals(b, file, StringComparison.OrdinalIgnoreCase)) ? AtWork.Background : AtWork.Yes;
            if (path.IndexOf("DJI", StringComparison.OrdinalIgnoreCase) < 0) return AtWork.No; // so no other program is looked into
            return NamesDji(maker()) && usbLibrary() ? AtWork.Yes : AtWork.No;
        }
    }

    /// <summary>Looks at the running processes. Cheap to ask again and again: a process is examined once, then only watched.</summary>
    internal sealed class DjiPrograms
    {
        /// <summary>a process id may be used again for another program: what was no DJI program is examined again after this (chosen)</summary>
        private const long AgainMs = 30000;
        /// <summary>a DJI program from another folder may load its USB library later (chosen)</summary>
        private const long LibraryMs = 2000;

        private sealed class Known
        {
            public AtWork Work;
            public string File = "", Title = "";
            public bool Maker; // DJI's by its maker, the library is still to come
            public long At;
            public IntPtr Handle; // held for DJI's programs: it tells their end, and the id is not used again meanwhile
        }

        private readonly Dictionary<uint, Known> known = new Dictionary<uint, Known>();
        private readonly Stopwatch clock = Stopwatch.StartNew();
        private readonly string windows = Environment.GetFolderPath(Environment.SpecialFolder.Windows) + "\\";
        private uint[] ids = new uint[1024];

        public DjiNow Look() { lock (known) return Examined(); }

        private DjiNow Examined()
        {
            uint bytes;
            while (Native.K32EnumProcesses(ids, (uint)ids.Length * 4, out bytes) && bytes == ids.Length * 4) ids = new uint[ids.Length * 2];
            var here = new HashSet<uint>();
            for (int i = 0; i < bytes / 4; i++) if (ids[i] != 0) here.Add(ids[i]);
            foreach (uint id in new List<uint>(known.Keys))
            {
                Known k = known[id];
                if (here.Contains(id) && (k.Handle == IntPtr.Zero || Native.WaitForSingleObject(k.Handle, 0) != Native.WAIT_OBJECT_0)) continue;
                if (k.Handle != IntPtr.Zero) Native.CloseHandle(k.Handle);
                known.Remove(id);
            }
            var now = new DjiNow();
            foreach (uint id in here)
            {
                Known k;
                if (!known.TryGetValue(id, out k) || (k.Handle == IntPtr.Zero && clock.ElapsedMilliseconds - k.At > (k.Maker ? LibraryMs : AgainMs))) known[id] = k = Examine(id);
                if (k.Work == AtWork.No) continue;
                if (k.Work > now.Work) { now.Work = k.Work; now.Title = k.Title; now.Files.Clear(); }
                if (k.Work == now.Work && !now.Files.Contains(k.File)) now.Files.Add(k.File);
            }
            now.Files.Sort(StringComparer.OrdinalIgnoreCase);
            return now;
        }

        private Known Examine(uint id)
        {
            var k = new Known { At = clock.ElapsedMilliseconds };
            uint session;
            if (!Native.ProcessIdToSessionId(id, out session) || session == 0) return k;
            IntPtr h = Native.OpenProcess(Native.PROCESS_QUERY_LIMITED_INFORMATION | Native.SYNCHRONIZE, false, id);
            if (h == IntPtr.Zero) return k;
            try
            {
                var name = new StringBuilder(1024);
                uint length = (uint)name.Capacity;
                if (!Native.QueryFullProcessImageNameW(h, 0, name, ref length)) return k;
                string path = name.ToString();
                if (path.StartsWith(windows, StringComparison.OrdinalIgnoreCase)) return k;
                k.File = path.Substring(path.LastIndexOf('\\') + 1);
                k.Title = DjiRule.Title(path);
                k.Work = DjiRule.Of(path, session, () => { string m = Maker(id); k.Maker = DjiRule.NamesDji(m); return m; }, () => HasUsbLibrary(id));
                if (k.Work != AtWork.No) { k.Handle = h; h = IntPtr.Zero; }
                return k;
            }
            finally { if (h != IntPtr.Zero) Native.CloseHandle(h); }
        }

        /// <summary>
        /// The maker the program's file names, read from the running program and not from the file: the service never opens a file
        /// by a path that an ordinary user could turn into a link to somewhere else.
        /// </summary>
        private static string Maker(uint id)
        {
            IntPtr h = Native.OpenProcess(Native.PROCESS_QUERY_INFORMATION | Native.PROCESS_VM_READ, false, id);
            if (h == IntPtr.Zero) return "";
            try
            {
                var first = new IntPtr[1]; // the program itself comes first in the list of its modules
                uint bytes;
                if (!Native.K32EnumProcessModulesEx(h, first, (uint)IntPtr.Size, out bytes, Native.LIST_MODULES_ALL) || first[0] == IntPtr.Zero) return "";
                return ImageMaker.Of((at, size) =>
                {
                    var b = new byte[size];
                    IntPtr got;
                    return Native.ReadProcessMemory(h, new IntPtr(first[0].ToInt64() + at), b, new IntPtr(size), out got) && got.ToInt64() == size ? b : null;
                });
            }
            finally { Native.CloseHandle(h); }
        }

        private static bool HasUsbLibrary(uint id)
        {
            IntPtr h = Native.OpenProcess(Native.PROCESS_QUERY_INFORMATION | Native.PROCESS_VM_READ, false, id);
            if (h == IntPtr.Zero) return false;
            try
            {
                var modules = new IntPtr[2048];
                uint bytes;
                if (!Native.K32EnumProcessModulesEx(h, modules, (uint)(modules.Length * IntPtr.Size), out bytes, Native.LIST_MODULES_ALL)) return false;
                var name = new StringBuilder(260);
                for (int i = 0; i < Math.Min(modules.Length, (int)(bytes / IntPtr.Size)); i++)
                    if (Native.K32GetModuleBaseNameW(h, modules[i], name, (uint)name.Capacity) > 0 && name.ToString().StartsWith("libusb", StringComparison.OrdinalIgnoreCase)) return true;
                return false;
            }
            finally { Native.CloseHandle(h); }
        }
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
