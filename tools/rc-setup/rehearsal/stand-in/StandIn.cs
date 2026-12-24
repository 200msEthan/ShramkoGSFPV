// Rehearsal only: stands in for DJI Assistant 2 on a test machine. Nothing of DJI's is in here and nothing of DJI's is used: it
// opens the stick channel through the libusb-win32 library, as DJI's program does with its own build of the same library, and
// asks for the sticks. turns-steps.mjs compiles it with the compiler that is part of Windows and puts copies into a "DJI
// Product" folder. It writes what happens, with the time, into the file named by --log, and ends when its input ends. A line
// "gap <ms>" on its input makes it let the channel go for so long, as an update may between two of its stages.
//
//   --window      a window of its own (without it: a background part)
//   --reads       opens the channel and asks for the sticks, again and again, and tries again after every loss
//   --loads       only loads the USB library

using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

internal static class StandIn
{
    private static StreamWriter log;
    private static volatile int gap;

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] private static extern IntPtr LoadLibraryW(string name);
    [DllImport("libusb0.dll", CallingConvention = CallingConvention.Cdecl)] private static extern void usb_init();
    [DllImport("libusb0.dll", CallingConvention = CallingConvention.Cdecl)] private static extern int usb_find_busses();
    [DllImport("libusb0.dll", CallingConvention = CallingConvention.Cdecl)] private static extern int usb_find_devices();
    [DllImport("libusb0.dll", CallingConvention = CallingConvention.Cdecl)] private static extern IntPtr usb_get_busses();
    [DllImport("libusb0.dll", CallingConvention = CallingConvention.Cdecl)] private static extern IntPtr usb_open(IntPtr device);
    [DllImport("libusb0.dll", CallingConvention = CallingConvention.Cdecl)] private static extern int usb_close(IntPtr handle);
    [DllImport("libusb0.dll", CallingConvention = CallingConvention.Cdecl)] private static extern IntPtr usb_strerror();
    [DllImport("libusb0.dll", CallingConvention = CallingConvention.Cdecl)] private static extern int usb_set_configuration(IntPtr handle, int number);
    [DllImport("libusb0.dll", CallingConvention = CallingConvention.Cdecl)] private static extern int usb_claim_interface(IntPtr handle, int number);
    [DllImport("libusb0.dll", CallingConvention = CallingConvention.Cdecl)] private static extern int usb_release_interface(IntPtr handle, int number);
    [DllImport("libusb0.dll", CallingConvention = CallingConvention.Cdecl)] private static extern int usb_bulk_write(IntPtr handle, int pipe, byte[] bytes, int size, int timeout);
    [DllImport("libusb0.dll", CallingConvention = CallingConvention.Cdecl)] private static extern int usb_bulk_read(IntPtr handle, int pipe, byte[] bytes, int size, int timeout);

    private static void Say(string what)
    {
        lock (log) { log.WriteLine((long)(DateTime.UtcNow - new DateTime(1970, 1, 1)).TotalMilliseconds + " " + what); log.Flush(); }
    }

    [STAThread]
    private static int Main(string[] args)
    {
        string file = args[Array.IndexOf(args, "--log") + 1];
        log = new StreamWriter(new FileStream(file, FileMode.Create, FileAccess.Write, FileShare.ReadWrite));
        Say("start session " + System.Diagnostics.Process.GetCurrentProcess().SessionId);
        bool window = Array.IndexOf(args, "--window") >= 0;
        if (Array.IndexOf(args, "--reads") >= 0) new Thread(Read) { IsBackground = true }.Start();
        else if (Array.IndexOf(args, "--loads") >= 0) Say("library " + (LoadLibraryW("libusb0.dll") != IntPtr.Zero));
        System.Windows.Forms.Form form = null;
        if (window)
        {
            form = new System.Windows.Forms.Form { Text = "Stand-in for a DJI program", Width = 420, Height = 160, StartPosition = System.Windows.Forms.FormStartPosition.Manual, Left = 30, Top = 30 };
            form.Shown += delegate { Say("window"); };
        }
        var end = new Thread(delegate()
        {
            for (string line; (line = Console.In.ReadLine()) != null;) if (line.StartsWith("gap ")) gap = int.Parse(line.Substring(4));
            Say("end");
            Environment.Exit(0);
        }) { IsBackground = true };
        end.Start();
        if (window) System.Windows.Forms.Application.Run(form);
        else end.Join();
        return 0;
    }

    /// <summary>The first device with the vendor 2CA3, or zero. Offsets of the structures in lusb0_usb.h, which are packed.</summary>
    private static IntPtr Find()
    {
        usb_find_busses();
        usb_find_devices();
        for (IntPtr bus = usb_get_busses(); bus != IntPtr.Zero; bus = Marshal.ReadIntPtr(bus))
            for (IntPtr d = Marshal.ReadIntPtr(bus, 528); d != IntPtr.Zero; d = Marshal.ReadIntPtr(d))
                if ((ushort)Marshal.ReadInt16(d, 544) == 0x2CA3) return d;
        return IntPtr.Zero;
    }

    private static void Read()
    {
        // the first request of the recording in packages/input/test/fixtures/dji-rc2
        byte[] ask = { 0x55, 0x0d, 0x04, 0x33, 0x0a, 0x06, 0xeb, 0x34, 0x40, 0x06, 0x01, 0x74, 0x24 };
        var answer = new byte[4096];
        usb_init();
        string said = "";
        while (true)
        {
            IntPtr device = Find(), handle = device == IntPtr.Zero ? IntPtr.Zero : usb_open(device);
            string trouble = device == IntPtr.Zero ? "no device" : handle == IntPtr.Zero ? "not opened" : usb_set_configuration(handle, 1) < 0 ? "no configuration" : usb_claim_interface(handle, 0) < 0 ? "not claimed" : null;
            if (trouble != null)
            {
                if (device != IntPtr.Zero) trouble += ": " + Marshal.PtrToStringAnsi(usb_strerror());
                if (handle != IntPtr.Zero) usb_close(handle);
                if (trouble != said) Say(said = trouble);
                Thread.Sleep(100);
                continue;
            }
            said = "";
            Say("open");
            int good = 0, silent = 0;
            long told = Environment.TickCount;
            while (silent < 20 && gap == 0)
            {
                if (usb_bulk_write(handle, 0x01, ask, ask.Length, 200) < 0) { silent += 5; Thread.Sleep(20); continue; }
                int n = usb_bulk_read(handle, 0x81, answer, answer.Length, 200);
                if (n > 13 && answer[0] == 0x55 && (answer[8] & 0x80) != 0 && answer[9] == 6 && answer[10] == 1)
                {
                    if (good++ == 0) Say("sticks");
                    silent = 0;
                    if (Environment.TickCount - told > 1000) { told = Environment.TickCount; Say("answers " + good); }
                }
                else silent++;
                Thread.Sleep(20);
            }
            if (gap == 0) Say("lost after " + good);
            usb_release_interface(handle, 0);
            usb_close(handle);
            if (gap == 0) continue;
            Say("gap of " + gap);
            Thread.Sleep(gap);
            gap = 0;
        }
    }
}
