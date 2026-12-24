// The window has no rights. For the one step that needs them it starts this same program again with Windows' question
// ("Do you want to allow this app to make changes?") and listens to it through a pipe with a random name.

using System;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.IO.Pipes;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

namespace Shramko.ControllerSetup
{
    internal enum Launch { Finished, Declined, NoAnswer, NotStarted, Unfinished }

    internal sealed class LaunchResult
    {
        public Launch Launch;
        public Outcome Outcome;
        public string Code = "";
        public string DriverAfter = "";
    }

    internal static class Elevate
    {
        /// <summary>
        /// Windows closes a question nobody answers after about two minutes and reports the same number as for "No", so a "No"
        /// that comes this late is taken for no answer (seen live with the Goggles Link program on 2026-12-01).
        /// </summary>
        private const int LateMs = 100000;
        /// <summary>longer than every wait inside the job together (estimate)</summary>
        private const int JobMs = 240000;

        /// <summary>Call on a thread of its own (single-threaded apartment). Blocks until the job has ended.</summary>
        public static LaunchResult Run(bool undo, IntPtr window, Action started, Action<string> log)
        {
            string name = "ShramkoControllerSetup-" + Guid.NewGuid().ToString("N");
            using (var pipe = new NamedPipeServerStream(name, PipeDirection.In, 1, PipeTransmissionMode.Byte, PipeOptions.Asynchronous))
            {
                var info = new Native.SHELLEXECUTEINFO
                {
                    Size = (uint)Marshal.SizeOf(typeof(Native.SHELLEXECUTEINFO)),
                    Mask = Native.SEE_MASK_NOCLOSEPROCESS | Native.SEE_MASK_NOASYNC,
                    Window = window,
                    Verb = "runas",
                    File = Application.ExecutablePath,
                    Parameters = "--worker " + (undo ? "undo" : "setup") + " --pipe " + name,
                    Directory = Environment.SystemDirectory,
                    Show = 0
                };
                var clock = Stopwatch.StartNew();
                if (!Native.ShellExecuteExW(ref info))
                {
                    int e = Marshal.GetLastWin32Error();
                    log("not started: error " + e + " after " + clock.ElapsedMilliseconds + " ms");
                    if (e == Native.ERROR_CANCELLED) return new LaunchResult { Launch = clock.ElapsedMilliseconds >= LateMs ? Launch.NoAnswer : Launch.Declined };
                    if (e == Native.ERROR_TIMEOUT) return new LaunchResult { Launch = Launch.NoAnswer };
                    return new LaunchResult { Launch = Launch.NotStarted, Code = e.ToString() };
                }
                if (info.Process == IntPtr.Zero) return new LaunchResult { Launch = Launch.NotStarted, Code = "0" };
                started();
                try { return Listen(pipe, info.Process, log); }
                finally { Native.CloseHandle(info.Process); }
            }
        }

        private static LaunchResult Listen(NamedPipeServerStream pipe, IntPtr process, Action<string> log)
        {
            LaunchResult result = null;
            var reader = new Thread(() =>
            {
                try
                {
                    pipe.WaitForConnection();
                    using (var r = new StreamReader(pipe, new UTF8Encoding(false), false, 1024, true))
                    {
                        string line;
                        while ((line = r.ReadLine()) != null)
                        {
                            if (line.StartsWith("L", StringComparison.Ordinal)) log(line.Substring(1));
                            else if (line.StartsWith("R", StringComparison.Ordinal)) result = Parse(line.Substring(1)) ?? result;
                        }
                    }
                }
                catch (IOException) { }
                catch (ObjectDisposedException) { }
                catch (InvalidOperationException) { }
            }) { IsBackground = true };
            reader.Start();
            if (Native.WaitForSingleObject(process, JobMs) != Native.WAIT_OBJECT_0)
            {
                log("the job did not end in " + JobMs + " ms");
                return new LaunchResult { Launch = Launch.Unfinished };
            }
            reader.Join(3000);
            if (result != null) return result;
            uint code;
            if (!Native.GetExitCodeProcess(process, out code)) throw new Win32Exception(Marshal.GetLastWin32Error());
            log("the job ended without a word, exit code " + code);
            return new LaunchResult { Launch = Launch.Finished, Outcome = Outcome.FailedLeft, Code = "exit " + code };
        }

        private static LaunchResult Parse(string s)
        {
            string[] p = s.Split('|');
            int o;
            if (p.Length != 3 || !int.TryParse(p[0], out o) || !Enum.IsDefined(typeof(Outcome), o)) return null;
            return new LaunchResult { Launch = Launch.Finished, Outcome = (Outcome)o, Code = p[1], DriverAfter = p[2] };
        }
    }
}
