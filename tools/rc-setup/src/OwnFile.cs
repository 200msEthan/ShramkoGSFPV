// The file this program runs from, for the copy that goes into Program Files. Another program of the same person can put another
// file, or another folder with another file, under the same name while this one runs, and Windows goes on telling the old name.
// So names prove nothing here. The bytes that were read are compared with the program as Windows has loaded it: headers and
// every section, and nothing may be in the file besides them. Only bytes that passed are written.

using System;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;

namespace Shramko.ControllerSetup
{
    internal static class OwnFile
    {
        private static FileStream held;

        public static string Name { get { return Assembly.GetExecutingAssembly().Location; } }

        /// <summary>
        /// Opened as the first thing of a setup and kept open: from then on the file cannot be written, and the ordinary ways to
        /// rename it or a folder above it are refused. The proof is Bytes, not this.
        /// </summary>
        public static void Hold()
        {
            if (held == null) held = new FileStream(Name, FileMode.Open, FileAccess.Read, FileShare.Read);
        }

        /// <summary>The file may be moved again ("Uninstall" moves the running program aside).</summary>
        public static void Release()
        {
            if (held != null) held.Dispose();
            held = null;
        }

        /// <summary>The bytes of the program that runs here; an error when the file under its name is another one.</summary>
        public static byte[] Bytes()
        {
            Hold();
            held.Position = 0;
            byte[] b = ReadAll(held);
            if (!IsLoaded(b, Marshal.GetHINSTANCE(Assembly.GetExecutingAssembly().ManifestModule)))
                throw new WorkError(Outcome.StayFailed, "file", "the file under this program's name is not the program that runs");
            return b;
        }

        public static byte[] ReadAll(FileStream s)
        {
            var b = new byte[s.Length];
            for (int at = 0, n; at < b.Length; at += n) if ((n = s.Read(b, at, b.Length - at)) == 0) throw new EndOfStreamException();
            return b;
        }

        /// <summary>
        /// Is this file what Windows has loaded at this address? The headers first (Windows writes one number into them, where it
        /// loaded the program), and when they are equal their list of sections is true for both. This program needs no
        /// relocations and has no signature; with either of them this check would have to know it.
        /// </summary>
        internal static bool IsLoaded(byte[] file, IntPtr at)
        {
            if (file.Length < 1024 || at == IntPtr.Zero) return false;
            int pe = Marshal.ReadInt32(at, 60);
            int count = Marshal.ReadInt16(at, pe + 6), table = pe + 24 + Marshal.ReadInt16(at, pe + 20), head = Marshal.ReadInt32(at, pe + 24 + 60);
            if (head > file.Length || table + count * 40 > head || Marshal.ReadInt16(at, pe + 24) != 0x20B) return false;
            byte[] memory = Memory(at, 0, head);
            int where = pe + 24 + 24; // the address, eight bytes
            for (int i = 0; i < head; i++) if (file[i] != memory[i] && (i < where || i >= where + 8)) return false;
            int end = head;
            for (int s = table; s < table + count * 40; s += 40)
            {
                int size = BitConverter.ToInt32(memory, s + 8), place = BitConverter.ToInt32(memory, s + 12), length = BitConverter.ToInt32(memory, s + 16), from = BitConverter.ToInt32(memory, s + 20);
                if (length == 0) continue;
                if (from != end || length > file.Length - from) return false;
                end = from + length;
                byte[] loaded = Memory(at, place, Math.Min(size, length));
                for (int i = 0; i < length; i++) if (file[from + i] != (i < loaded.Length ? loaded[i] : 0)) return false;
            }
            return end == file.Length;
        }

        private static byte[] Memory(IntPtr at, int from, int length)
        {
            var b = new byte[length];
            Marshal.Copy(IntPtr.Add(at, from), b, 0, length);
            return b;
        }
    }
}
