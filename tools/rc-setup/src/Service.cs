// The small part that stays on the computer: a Windows service that lets DJI's programs and the simulator take turns with the
// controller (Turns.cs). It runs from the program's folder in Program Files. It takes no input: no network, no pipe, no
// settings, no arguments. What it goes by is the device tree and the running processes. With no controller connected it sleeps
// until Windows tells of a new USB device.

using System;
using System.IO;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.ServiceProcess;
using System.Text;
using System.Threading;

namespace Shramko.ControllerSetup
{
    internal sealed class TurnService : ServiceBase
    {
        /// <summary>with no controller and no message from Windows it still looks now and then (chosen)</summary>
        private const int SleepMs = 60000;
        /// <summary>after a message it looks often for so long: a controller that is new to this computer takes a while to appear (estimate)</summary>
        private const int ArrivalMs = 60000;

        private readonly AutoResetEvent wake = new AutoResetEvent(false);
        private readonly Native.CM_NOTIFY_CALLBACK told; // kept: Windows calls it as long as the service runs
        private volatile bool stop, came;
        private Thread worker;
        private IntPtr notification;

        public TurnService()
        {
            ServiceName = Stay.ServiceName;
            AutoLog = false; // it would make a source in Windows' event log, which stays after an uninstall
            CanShutdown = true;
            told = Told;
        }

        protected override void OnStart(string[] args)
        {
            worker = new Thread(Loop) { IsBackground = true, Name = "turns" };
            worker.Start();
        }

        protected override void OnStop() { End(); }
        protected override void OnShutdown() { End(); }

        /// <summary>A change under way goes to its end: a channel is never left half done.</summary>
        private void End()
        {
            stop = true;
            wake.Set();
            for (int i = 0; i < 60 && worker != null && !worker.Join(1000); i++)
            {
                try { RequestAdditionalTime(3000); }
                catch (InvalidOperationException) { } // Windows is shutting down: it does not wait longer, the next start repairs
            }
            if (notification != IntPtr.Zero) Native.CM_Unregister_Notification(notification);
            notification = IntPtr.Zero;
        }

        private uint Told(IntPtr handle, IntPtr context, uint action, IntPtr data, uint size)
        {
            try
            {
                // CM_NOTIFY_EVENT_DATA for a device interface: two numbers, the class id, then the path
                string path = size > 24 ? Marshal.PtrToStringUni(IntPtr.Add(data, 24)) : "";
                if (path.IndexOf("VID_2CA3", StringComparison.OrdinalIgnoreCase) >= 0) { came = true; wake.Set(); }
            }
            catch (Exception) { } // Windows waits for this answer and must not see an error
            return 0;
        }

        private void Loop()
        {
            var log = new ServiceLog(Stay.Folder);
            string bad = Stay.Unsafe(Assembly.GetExecutingAssembly().Location);
            if (bad != null)
            {
                log.Write("stopped: " + bad);
                stop = true;
                ExitCode = 5;
                ThreadPool.QueueUserWorkItem(_ => Stop());
                return;
            }
            var filter = Native.CM_NOTIFY_FILTER.Interfaces(new Guid("A5DCBF10-6530-11D2-901F-00C04FB951ED")); // every USB device
            uint rc = Native.CM_Register_Notification(ref filter, IntPtr.Zero, told, out notification);
            if (rc != Native.CR_SUCCESS) log.Write("Windows does not tell of new devices (" + rc + "): looking every two seconds");
            log.Write("start " + Assembly.GetExecutingAssembly().GetName().Version.ToString(3));
            var clock = System.Diagnostics.Stopwatch.StartNew();
            var turns = new Turns(new WindowsDevices(), () => clock.ElapsedMilliseconds, log.Write);
            long awake = ArrivalMs;
            while (!stop)
            {
                if (came) { came = false; turns.DeviceEvent(); awake = clock.ElapsedMilliseconds + ArrivalMs; }
                bool here = clock.ElapsedMilliseconds < awake;
                try { here |= turns.Look(); }
                catch (Exception e) { log.Write("unexpected: " + e.GetType().Name + " " + e.Message); here = true; Thread.Sleep(1000); }
                wake.WaitOne(here ? Turns.LookMs : rc == Native.CR_SUCCESS ? SleepMs : 2000);
            }
            log.Write("stop");
        }

        [MethodImpl(MethodImplOptions.NoInlining)]
        public static int RunIt()
        {
            if (Environment.UserInteractive) return 4; // started by hand
            Run(new TurnService());
            return 0;
        }
    }

    /// <summary>The service's log, in its own folder where only administrators write. Serial numbers hidden, two files at most.</summary>
    internal sealed class ServiceLog
    {
        private const long KeepBytes = 256 * 1024;
        private readonly string file, old;

        public ServiceLog(string folder) { file = Path.Combine(folder, "log.txt"); old = Path.Combine(folder, "log-old.txt"); }

        public void Write(string line)
        {
            try
            {
                var f = new FileInfo(file);
                if (f.Exists && f.Length > KeepBytes) { File.Delete(old); File.Move(file, old); }
                File.AppendAllText(file, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss.fff ") + Mask.Text(line) + "\r\n", new UTF8Encoding(false));
            }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }
    }
}
