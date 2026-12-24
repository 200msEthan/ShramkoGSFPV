// Shramko controller setup: puts Windows' own USB driver on the stick channel of a DJI controller, so a browser can read the
// sticks, and leaves a small Windows service that hands the channel to DJI's programs while one is open (README.md). Without
// arguments it opens its window. No network, no telemetry.

using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Pipes;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Security.Principal;
using System.Text;
using System.Threading;
using System.Windows.Forms;

namespace Shramko.ControllerSetup
{
    internal static class Program
    {
        [STAThread]
        private static int Main(string[] args)
        {
            Native.SetDefaultDllDirectories(0x800); // LOAD_LIBRARY_SEARCH_SYSTEM32
            Options o = Options.Parse(args);
            if (o.Language != null) Texts.Use(o.Language);
            switch (o.Mode)
            {
                case Options.Kind.Window: return OpenWindow(false);
                case Options.Kind.Uninstall: return OpenWindow(true); // "Uninstall" in Windows' list of apps
                case Options.Kind.Service: return TurnService.RunIt();
                case Options.Kind.Worker: return RunWorker(o);
                case Options.Kind.Status: return Print(StatusJson(o), Pnp.Read().Controllers.Count == 0 ? 2 : 0);
                case Options.Kind.Setup:
                case Options.Kind.Undo: return RunQuiet(o);
                default: return Print(Head("error").Add("outcome", "bad-arguments").Add("why", Mask.Text(o.Error)), 4);
            }
        }

        // ---- the window -------------------------------------------------------------------------------------------------

        [MethodImpl(MethodImplOptions.NoInlining)] // the service never loads the window's libraries
        private static int OpenWindow(bool uninstall)
        {
            bool first;
            using (var one = new Mutex(true, @"Local\ShramkoControllerSetup.Window", out first))
            {
                if (!first)
                {
                    IntPtr open = Native.FindWindowW(null, Texts.Get(T.Title));
                    if (open != IntPtr.Zero) { Native.ShowWindow(open, 9); Native.SetForegroundWindow(open); }
                    return 0;
                }
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Application.Run(new MainWindow(new Log(true), true, uninstall));
                GC.KeepAlive(one);
            }
            return 0;
        }

        // ---- the step with rights, started by the window ------------------------------------------------------------------

        private static int RunWorker(Options o)
        {
            using (var pipe = new NamedPipeClientStream(".", o.Pipe, PipeDirection.Out, PipeOptions.None, TokenImpersonationLevel.Identification))
            {
                if (!o.WorkerUndo) Hold();
                try { pipe.Connect(10000); }
                catch (TimeoutException) { return 4; } // the window is gone: nobody would see what happens, so nothing is done
                catch (IOException) { return 4; }
                var gate = new object();
                Action<string> say = line =>
                {
                    byte[] b = Encoding.UTF8.GetBytes(line.Replace('\r', ' ').Replace('\n', ' ') + "\n");
                    lock (gate)
                    {
                        try { pipe.Write(b, 0, b.Length); pipe.Flush(); }
                        catch (IOException) { } // the window was closed: the job still goes to its end, never stops half way
                    }
                };
                Result r = Work.Run(o.WorkerUndo, null, line => say("L" + Mask.Text(line)));
                say("R" + LaunchResult.Line(r));
                return r.ExitCode;
            }
        }

        /// <summary>Before the first wait of a setup its own file is opened (OwnFile.cs). When that fails, the setup finds out later and says so.</summary>
        private static void Hold()
        {
            try { OwnFile.Hold(); }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }

        // ---- for tests and scripts ----------------------------------------------------------------------------------------

        private static int RunQuiet(Options o)
        {
            var lines = new List<string>();
            var clock = System.Diagnostics.Stopwatch.StartNew();
            // with rights no file is written: the folder belongs to the person's own programs, and one of them could have turned it into a
            // link to somewhere else. The JSON has the same lines
            using (var file = new Log(!Work.IsAdministrator()))
            {
                Action<string> log = line => { line = Mask.Text(line); lines.Add(clock.ElapsedMilliseconds + " ms  " + line); file.Write(line); };
                if (o.Mode == Options.Kind.Setup) Hold();
                Result r = Work.Run(o.Mode == Options.Kind.Undo, o.Device, log);
                Json j = Head(o.Mode == Options.Kind.Undo ? "undo" : "setup")
                    .Add("outcome", Result.Word(r.Outcome))
                    .Add("changed", r.Changed)
                    .Add("answered", r.Answered)
                    .Add("sticks", r.Sticks)
                    .Add("why", r.Why.Length == 0 ? null : Mask.Text(r.Why))
                    .Add("code", r.Code.Length == 0 ? null : r.Code)
                    .Add("part", r.Part == null ? null : r.Part.ToJson())
                    .Add("driverAfter", o.Mode == Options.Kind.Undo && r.Outcome == Outcome.Undone ? (r.DriverAfter.Length == 0 ? "none" : r.DriverAfter) : null);
                Snapshot now = Pnp.Now();
                return Print(j.Add("state", now.State).Add("service", now.Part.ToJson()).Add("dji", now.Dji.ToJson()).Add("controllers", now.Controllers.ConvertAll(c => c.ToJson())).Add("log", lines), r.ExitCode);
            }
        }

        private static Json StatusJson(Options o)
        {
            Snapshot s = Pnp.Now();
            Json j = Head("status").Add("verdict", s.State).Add("otherDji", s.OtherDji).Add("service", s.Part.ToJson()).Add("dji", s.Dji.ToJson());
            if (o.Device != null) j.Add("deviceAllowed", Pnp.ReadChannel(o.Device) != null);
            return j.Add("controllers", s.Controllers.ConvertAll(c => c.ToJson()));
        }

        private static Json Head(string action)
        {
            return new Json().Add("program", "ShramkoControllerSetup").Add("version", Assembly.GetExecutingAssembly().GetName().Version.ToString(3))
                .Add("windows", WindowsVersion()).Add("elevated", Work.IsAdministrator()).Add("action", action);
        }

        private static string WindowsVersion()
        {
            using (var k = Microsoft.Win32.Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Windows NT\CurrentVersion"))
                return k == null ? "" : k.GetValue("CurrentBuild") + "." + k.GetValue("UBR");
        }

        private static int Print(Json j, int code)
        {
            // a program with a window has no console of its own; started from one without a redirect it borrows that one
            IntPtr h = Native.GetStdHandle(-11);
            if (h == IntPtr.Zero || h == Native.Invalid || Native.GetFileType(h) == 0) Native.AttachConsole(uint.MaxValue);
            using (Stream s = Console.OpenStandardOutput())
            {
                byte[] b = Encoding.ASCII.GetBytes(j + "\r\n");
                s.Write(b, 0, b.Length);
            }
            return code;
        }
    }

    /// <summary>%LOCALAPPDATA%\ShramkoControllerSetup\log.txt: what was done, serial numbers and names of people left out (Mask). Never fails the job.</summary>
    internal sealed class Log : IDisposable
    {
        private const long KeepBytes = 256 * 1024;
        private readonly object gate = new object();

        public static string FilePath
        {
            get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "ShramkoControllerSetup", "log.txt"); }
        }

        private readonly bool on;

        /// <summary>on false: writes nothing (the tests)</summary>
        public Log(bool on)
        {
            this.on = on;
            if (!on) return;
            try
            {
                Directory.CreateDirectory(Path.GetDirectoryName(FilePath));
                var f = new FileInfo(FilePath);
                if (f.Exists && f.Length > KeepBytes) f.Delete();
            }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
            Write("start " + Assembly.GetExecutingAssembly().GetName().Version.ToString(3));
        }

        public void Write(string line)
        {
            if (!on) return;
            lock (gate)
            {
                try { File.AppendAllText(FilePath, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss.fff ") + Mask.Text(line) + "\r\n", new UTF8Encoding(false)); }
                catch (IOException) { }
                catch (UnauthorizedAccessException) { }
            }
        }

        public void Dispose() { }
    }
}
