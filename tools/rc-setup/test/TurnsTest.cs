// Tests of version 1.1: whose turn it is with the controller, which programs count as DJI's, the part that stays (installed,
// removed, taken back when a step fails), who may change its folder. Pretend controllers and a pretend clock, no Windows change.

using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;

namespace Shramko.ControllerSetup.Test
{
    internal static partial class SelfTest
    {
        /// <summary>The part that stays, only in here. Remembers what was asked of it; Fails names the step that goes wrong.</summary>
        private sealed class PretendStay : IStay
        {
            public bool Installed, Running, Old;
            /// <summary>only the new part cannot start, the earlier one can</summary>
            public bool OnlyNew;
            private bool replaced;
            public string Fails = "";
            /// <summary>the step fails from this call on (1: the first)</summary>
            public int From = 1;
            public readonly List<string> Calls = new List<string>();

            private void Step(string name)
            {
                Calls.Add(name);
                if (Fails == name && Calls.Count(c => c == name) >= From && !(OnlyNew && Old)) throw new WorkError(Outcome.StayFailed, "5", name + " pretended to fail");
            }

            public StayState Read() { return new StayState { Installed = Installed, Running = Running, Version = Installed ? Old ? "1.0.9" : "1.1.0" : "", Good = Installed && Running && !Old }; }
            public void Prepare(Action<string> log) { Step("prepare"); }
            public void Install(Action<string> log)
            {
                if (Running) throw new InvalidOperationException("the service runs");
                replaced = Installed && Old; Old = false; Installed = true;
                Step("install");
            }
            public void Restore(Action<string> log) { Step("restore"); if (replaced) { Running = false; Old = true; } replaced = false; }
            public void Start(Action<string> log) { Step("start"); Running = true; }
            public void Stop(Action<string> log) { Step("stop"); Running = false; }
            public void Remove(Action<string> log) { Step("remove"); Installed = Running = false; }
        }

        // ---- whose turn ---------------------------------------------------------------------------------------------------------

        /// <summary>A service's life with pretend devices: the clock goes on in half seconds, as the service looks.</summary>
        private sealed class Life
        {
            public readonly Pretend P;
            public readonly List<string> Log = new List<string>();
            public long Now;
            private readonly Turns turns;

            public Life(Pretend p) { P = p; turns = new Turns(p, () => Now, Log.Add); Run(2000); }

            public void Run(int ms) { for (long end = Now + ms; Now < end; Now += Turns.LookMs) turns.Look(); }
            public bool Dji { get { return P.Tree.TrueForAll(c => c.Service == "libusb0_dji"); } }
            public bool Simulator { get { return P.Tree.TrueForAll(c => c.Ready); } }
            public bool LookOnce() { return turns.Look(); }
            public void Event() { turns.DeviceEvent(); }
        }

        public static void A_DJI_program_gets_the_controller_at_once_and_gives_it_back_when_closed()
        {
            var l = new Life(new Pretend(true, "C5", "C5"));
            Is(l.Simulator && l.P.Changes == 0, true, "nothing to do at first");
            l.P.Programs = AtWork.Yes;
            l.LookOnce();
            Is(l.Dji, true, "handed over at the next look, both channels");
            l.Run(600000);
            Is(l.Dji && l.P.Changes == 2, true, "and left alone for ten minutes");
            l.P.Programs = AtWork.No;
            l.Run(1000);
            Is(l.Dji, true, "not in the first second: it may start another part of itself");
            l.Run(2000);
            Is(l.Simulator && l.P.Changes == 4, true, "back with the simulator");
            // a hand-over that had to wait for the browser takes seconds: the pause after the closing counts from the closing
            l.P.Programs = AtWork.Yes; l.P.Slow = () => { l.Now += 4000; l.P.Programs = AtWork.No; };
            l.LookOnce();
            l.P.Slow = null;
            l.Run(1500);
            Is(l.Dji, true, "closed right after a slow hand-over: still a pause");
            l.Run(1500);
            Is(l.Simulator, true, "and back");
        }

        public static void A_controller_that_restarts_or_comes_while_a_DJI_program_is_open_stays_DJIs()
        {
            var l = new Life(new Pretend(false, "C5", "C5"));
            Is(l.Simulator, true, "set up by the service itself");
            l.P.Programs = AtWork.Yes;
            l.Run(1000);
            int before = l.P.Changes;
            List<StickChannel> tree = l.P.Tree.ToList();
            for (int i = 0; i < 5; i++)
            {
                l.P.Tree.Clear(); l.Run(3000); l.P.Tree.AddRange(tree); l.Event(); l.Run(20000);
            }
            Is(l.Dji && l.P.Changes == before, true, "five restarts, no change");
            // a controller that was set up elsewhere (another socket) comes with Windows' driver: it is DJI's too
            l.P.Tree.Clear(); l.Run(1000); l.P.Tree.Add(Pretend.Channel("new", 0, true)); l.Run(1000);
            Is(l.Dji, true, "a new one is handed over");
        }

        public static void A_channel_in_use_is_asked_again_every_second_and_nobody_is_pushed()
        {
            var l = new Life(new Pretend(true, "RC2") { At = "RC2/0", Trouble = Outcome.Busy });
            l.P.Programs = AtWork.Yes;
            l.Run(10000);
            Is(l.P.Tries >= 9 && l.P.Tries <= 11, true, "tries in ten seconds: " + l.P.Tries);
            Is(l.Simulator, true, "it stays with the browser that has it open");
            Is(l.Log.Count(s => s.Contains("a program has it open")), 1, "said once");
            l.P.At = null;
            l.Run(1000);
            Is(l.Dji, true, "handed over within a second after the browser let go");
        }

        /// <summary>The window is closed, a hidden part goes on: it may be in the middle of an update.</summary>
        public static void A_hidden_part_that_has_the_channel_open_is_asked_once()
        {
            var l = new Life(new Pretend(true, "RC2"));
            l.P.Programs = AtWork.Yes; l.Run(3000);
            l.P.Programs = AtWork.Background; l.P.At = "RC2/0"; l.P.Trouble = Outcome.Busy; l.P.Tries = 0;
            l.Run(29000);
            Is(l.P.Tries, 0, "asked in the first half minute");
            l.Run(600000);
            Is(l.P.Tries, 1, "asked in ten minutes more");
            // an update lets the channel go between two stages, again and again: nobody is there to take it
            for (int i = 0; i < 20; i++) { l.P.At = null; l.Run(700); l.P.At = "RC2/0"; l.Run(5000); }
            Is(l.Dji && l.P.Tries == 1, true, "still DJI's");
            // the controller restarts: half a minute from there, then one question again
            List<StickChannel> tree = l.P.Tree.ToList();
            l.P.Tree.Clear(); l.Run(3000); l.P.Tree.AddRange(tree); l.Event();
            l.Run(29000);
            Is(l.P.Tries, 1, "asked right after a restart");
            l.Run(60000);
            Is(l.P.Tries, 2, "asked once more");
            // a restart so quick that no look falls into it: only Windows' message tells of it
            l.Event(); l.Run(29000);
            Is(l.P.Tries, 2, "asked right after a quick restart");
            l.P.Programs = AtWork.No; l.P.At = null;
            l.Run(1500);
            Is(l.Dji, true, "the part has ended: it may start another one");
            l.Run(1500);
            Is(l.Simulator, true, "the simulator's");
        }

        public static void A_hidden_part_that_holds_nothing_gives_the_controller_back_after_half_a_minute()
        {
            var l = new Life(new Pretend(true, "RC2"));
            l.Run(30000);
            l.P.Programs = AtWork.Yes; l.Run(3000);
            l.P.Programs = AtWork.Background; l.Run(29000);
            Is(l.Dji, true, "half a minute DJI's after the window was closed");
            l.Run(2500);
            Is(l.Simulator, true, "back with the simulator");
            // an update may go on without a window: a controller that restarts now is DJI's for a while
            l.P.Programs = AtWork.Yes; l.Run(3000);
            List<StickChannel> tree = l.P.Tree.ToList();
            l.P.Programs = AtWork.Background; l.Run(20000); l.P.Tree.Clear(); l.Run(3000); l.P.Tree.AddRange(tree); l.Event();
            l.Run(29000);
            Is(l.Dji, true, "half a minute DJI's after a restart");
            l.Run(3000);
            Is(l.Simulator, true, "then the simulator's");
            // the window again, and closed with no part left: at once
            l.P.Programs = AtWork.Yes; l.Run(3000); l.P.Programs = AtWork.No; l.Run(2500);
            Is(l.Simulator, true, "no part of DJI's left: after two seconds");
        }

        public static void A_program_that_opens_and_closes_all_the_time_does_not_make_the_channel_flip()
        {
            var l = new Life(new Pretend(true, "RC2"));
            for (int i = 0; i < 40; i++)
            {
                l.P.Programs = AtWork.Yes; l.Run(1000); l.P.Programs = AtWork.No; l.Run(4000);
                if (i > 5 && i < 12) Is(l.Dji, true, "it rests with DJI, round " + i);
            }
            // 200 seconds: at most six turns in each minute, two changes each
            Is(l.P.Changes <= 48, true, "changes in 200 seconds: " + l.P.Changes);
            l.Run(70000);
            Is(l.Simulator, true, "and comes back when it is quiet");
        }

        public static void An_error_ends_with_DJI_and_is_not_tried_in_a_loop()
        {
            var l = new Life(new Pretend(true, "RC2"));
            l.P.Programs = AtWork.Yes; l.Run(3000);
            l.P.Programs = AtWork.No; l.P.At = "RC2/0"; l.P.Trouble = Outcome.Failed; l.P.Tries = 0;
            l.Run(600000);
            Is(l.Dji, true, "still DJI's");
            Is(l.P.Tries <= 6, true, "tries in ten minutes: " + l.P.Tries);
            l.P.Unforeseen = true;
            l.P.Programs = AtWork.Yes; l.Run(2000); l.P.Programs = AtWork.No; l.Run(10000);
            Is(l.Dji, true, "an error nobody foresaw does not stop the service");
        }

        public static void Drivers_of_others_and_switched_off_channels_are_left_alone()
        {
            var p = new Pretend(false, "A", "B", "C", "D");
            p.Tree[0].Service = "WinUSB"; p.Tree[0].Inf = "oem7.inf"; p.Tree[0].Guids.Clear(); // Zadig, without an id
            p.Tree[1].Service = "libusbK";
            p.Tree[2].Problem = 22; p.Tree[2].Started = false;
            p.Tree[3].Service = "WinUSB"; p.Tree[3].Inf = "oem7.inf"; p.Tree[3].Guids.Add("{00000000-0000-0000-0000-000000000001}"); // ready, not ours
            var l = new Life(p);
            l.Run(30000);
            l.P.Programs = AtWork.Yes;
            l.Run(30000);
            Is(p.Changes + p.Tries, 0, "changes");
        }

        public static void Without_a_controller_nothing_is_looked_at()
        {
            var l = new Life(new Pretend(true));
            Is(l.LookOnce(), false, "sleep");
            Is(l.P.Asked, 0, "the running programs were not read");
        }

        public static void Windows_own_driver_work_is_waited_for()
        {
            var l = new Life(new Pretend(false, "RC2") { Installing = true });
            l.Run(20000);
            Is(l.Dji && l.P.Tries == 0, true, "nothing while Windows installs");
            l.P.Installing = false; l.Run(1000);
            Is(l.Simulator, true, "afterwards");
        }

        // ---- which programs are DJI's ---------------------------------------------------------------------------------------------

        /// <summary>Running programs that exist only here.</summary>
        private sealed class PretendProcesses : IProcesses
        {
            public sealed class P
            {
                public string Path, Started, Maker = "";
                public string[] Usb = new string[0];
                /// <summary>from then on Windows tells what is inside</summary>
                public long Open;
            }
            public readonly Dictionary<uint, P> All = new Dictionary<uint, P>();
            public readonly List<Place> List = new List<Place>();
            public long Now;
            public int Inside, Lists;

            private P At(uint id) { Inside++; P p = All[id]; return Now >= p.Open ? p : new P { Path = p.Path, Started = "" }; }
            public ICollection<uint> Ids() { return All.Keys.ToList(); }
            public string Path(uint id) { return All[id].Path; }
            public string Started(uint id) { P p = At(id); return p.Started ?? p.Path; }
            public string Maker(uint id) { return At(id).Maker; }
            public ICollection<string> UsbLibraries(uint id) { return At(id).Usb; }
            public IDisposable Watch(uint id, out Func<bool> ended) { ended = () => false; return null; }
            public List<Place> Places() { Lists++; return List.ToList(); }

            /// <summary>One program, looked at for the first time and after ten seconds.</summary>
            public static DjiNow Of(string path, string maker, string usb, params Place[] list) { return Of(path, path, maker, usb, list); }
            public static DjiNow Of(string path, string started, string maker, string usb, params Place[] list)
            {
                var w = new PretendProcesses();
                w.List.AddRange(list);
                w.All.Add(7, new P { Path = path, Started = started, Maker = maker, Usb = usb.Length == 0 ? new string[0] : usb.Split(' ') });
                return new DjiPrograms(w, () => w.Now).Look();
            }
        }

        // DJI Assistant 2's own files on the owner's computer: the file, its maker, the USB library it uses
        private static readonly string[][] Assistant2 =
        {
            new[] { "DJI Assistant 2.exe", "Shenzhen DJI Technology Co.,Ltd", "" }, new[] { @"DJIEngine\DJIBrowser\DJIBrowser.exe", "GitHub, Inc.", "" }, new[] { @"DJIEngine\DJIService.exe", "", "libusb0_dji.dll" },
            new[] { @"DJIEngine\DJIServiceCore.exe", "", "" }, new[] { @"DJIEngine\DJISimulatorUI.exe", "DJI", "" }, new[] { @"DJIEngine\VisionStarter.exe", "", "" }, new[] { @"DJIEngine\DJILogWin.exe", "", "" }
        };

        /// <summary>DJI's installer lets the person choose the folder; the hidden parts are known everywhere.</summary>
        public static void DJI_Assistant_2_is_known_wherever_it_was_installed()
        {
            const string title = "DJI Assistant 2 (Consumer Drones Series)";
            Func<string, Place> entry = folder => Place.Of(title + " version V2.1.42.0", "DJI", folder);
            Place studio = Place.Of("DJI Studio", "DJI", @"E:\soft\DJI Studio");
            Action<string, Func<string, DjiNow>> all = (where, of) =>
            {
                foreach (string[] f in Assistant2)
                    Is(of(f[0]).Work, f[0].Contains("DJIService") ? AtWork.Background : AtWork.Yes, where + ": " + f[0]);
            };
            all("the installer's own folder", f => PretendProcesses.Of(@"C:\Program Files (x86)\DJI Product\" + title + @"\" + f, "", ""));
            all("another folder, by its name", f => PretendProcesses.Of(@"E:\soft\" + title + @"\" + f, "", ""));
            all("another folder, by the list of apps", f => PretendProcesses.Of(@"D:\tools\drone\" + f.Replace("DJIEngine", "engine"), "", "", studio, entry(@"D:\tools\drone\")));
            all("among other programs", f => PretendProcesses.Of(@"E:\soft\" + f.Replace("DJIEngine", "engine"), "", "", entry(@"E:\soft"), studio));
            all("lower case", f => PretendProcesses.Of((@"D:\Tools\Drone\" + f.Replace("DJIEngine", "engine")).ToLowerInvariant(), "", "", entry(@"D:\Tools\Drone\")));
            all("Windows' short names", f => PretendProcesses.Of(@"C:\PROGRA~2\DJIPRO~1\DJIASS~1\" + f.Replace("DJIEngine", "DJIENG~1").Replace("DJIBrowser\\", "DJIBRO~1\\"), "", ""));
            all("short names, by the list of apps", f => PretendProcesses.Of(@"D:\TOOLSF~1\DRONES~1\" + f.Replace("DJIEngine", "engine"), "", "", entry(@"D:\Tools for me\Drones and more\")));
            all("the list of apps has the short names", f => PretendProcesses.Of(@"D:\Tools for me\Drones and more\" + f.Replace("DJIEngine", "engine"), "", "", entry(@"D:\TOOLSF~1\DRONES~1")));
            Is(PretendProcesses.Of(@"C:\PROGRA~2\DJIPRO~1\DJIASS~1\DJIENG~1\DJISER~1.EXE", "", "").Work, AtWork.Background, "a hidden part by its short name");
            // the folder was moved and a link left behind: Windows tells the real place, the program was started over the link
            foreach (string[] f in Assistant2.Where(x => DjiRule.LooksDji(x[0].Replace("DJIEngine", ""))))
                Is(PretendProcesses.Of(@"F:\big\x\" + f[0].Replace("DJIEngine", "engine"), @"D:\tools\drone\" + f[0].Replace("DJIEngine", "engine"), f[1], f[2], entry(@"D:\tools\drone\")).Work, f[0].Contains("DJIService") ? AtWork.Background : AtWork.Yes, "over a link: " + f[0]);
            Is(PretendProcesses.Of(@"D:\tools\drone\Assistant.exe", "", "", entry(@"D:\tools\drone\")).Title, title, "its name for the person, without the version");
            Is(PretendProcesses.Of(@"E:\x\" + title + @"\DJIEngine\DJIBrowser\DJIBrowser.exe", "", "").Title, title, "its name by the folder");
            Is(PretendProcesses.Of(@"C:\Users\anna\DJIEngine\DJIService.exe", "", "").Title, "DJI Assistant 2", "never the name of a person's folder");
            Is(PretendProcesses.Of(@"E:\da2\DJIService.exe", "", "libusb0_dji.dll").Work, AtWork.Yes, "a hidden part in a folder nobody knows: DJI's as long as it runs");
            Is(PretendProcesses.Of(@"E:\da2\DJIService.exe", "", "libusb-1.0.dll").Work, AtWork.Yes, "the hidden part of the FPV series names no maker and has the other library");
            Is(PretendProcesses.Of(@"E:\da2\DJITool.exe", "", "libusb-1.0.dll libusb0_dji.dll").Work, AtWork.Yes, "whatever has DJI's own USB library");

            Is(PretendProcesses.Of(@"E:\soft\DJI Studio\1.2\DJI Studio.exe", "DJI", "", studio, entry(@"E:\soft")).Work, AtWork.No, "DJI Studio beside it stays another program");
            Is(PretendProcesses.Of(@"E:\soft2\DJI.exe", "", "", entry(@"E:\soft")).Work, AtWork.No, "a folder that only begins like it");
            foreach (string none in new[] { null, "", @"C:\", "C:", @"\\server\x\y", "relative", Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86) + @"\", Environment.GetFolderPath(Environment.SpecialFolder.Windows) })
                Is(entry(none), null, "no folder of its own: " + none);
            Is(Place.Of(title, "Somebody", @"C:\x").Dji || Place.Of("Tools for DJI Assistant 2", "DJI", @"C:\x").Dji || Place.Of("DJI Studio", "DJI", @"C:\x").Dji, false, "only DJI's own entry for DJI Assistant 2");
        }

        public static void A_DJI_Assistant_2_that_is_installed_later_is_known_at_its_first_start()
        {
            var w = new PretendProcesses();
            for (uint i = 100; i < 200; i++) w.All.Add(i, new PretendProcesses.P { Path = @"C:\Program Files\Browser\browser.exe" });
            var d = new DjiPrograms(w, () => w.Now);
            for (; w.Now < 70000; w.Now += 500) Is(d.Look().Work, AtWork.No, "nothing yet");
            Is(w.Lists <= 3, true, "the list of apps was read " + w.Lists + " times in 70 s");
            Is(w.Inside, 0, "nobody looked into the browser");
            w.List.Add(Place.Of("DJI Assistant 2 (Consumer Drones Series) version V2.1.42.0", "DJI", @"D:\tools\drone\"));
            w.All.Add(7, new PretendProcesses.P { Path = @"D:\tools\drone\DJIBrowser.exe" });
            Is(d.Look().Work, AtWork.Yes, "at the first look");
            // DJI Studio stays for days: the list is not read again and again because of it
            var s = new PretendProcesses();
            s.All.Add(7, new PretendProcesses.P { Path = @"E:\soft\DJI Studio\DJI Studio.exe", Maker = "DJI" });
            var e = new DjiPrograms(s, () => s.Now);
            for (; s.Now < 3600000; s.Now += 500) e.Look();
            Is(s.Lists <= 60 + 120, true, "with DJI Studio the list was read " + s.Lists + " times in an hour");
        }

        /// <summary>In a program's first moment Windows tells its file and nothing of what is inside.</summary>
        public static void A_DJI_program_looked_at_in_its_first_moment_is_known_a_second_later()
        {
            var w = new PretendProcesses();
            var d = new DjiPrograms(w, () => w.Now);
            w.All.Add(7, new PretendProcesses.P { Path = @"D:\Games\DJI Virtual Flight\Game.exe", Maker = "Shenzhen DJI Technology Co.,Ltd", Usb = new[] { "libusb-1.0.dll" }, Open = 200 });
            Is(d.Look().Work, AtWork.No, "nothing can be read yet");
            for (w.Now = 500; d.Look().Work == AtWork.No && w.Now < 60000; w.Now += 500) { }
            Is(w.Now <= 1000, true, "known after " + w.Now + " ms");
            // the same number is used again for another program: known at the latest after the usual time
            var x = new PretendProcesses();
            var e = new DjiPrograms(x, () => x.Now);
            x.All.Add(7, new PretendProcesses.P { Path = @"C:\x\y.exe" });
            e.Look();
            x.All[7] = new PretendProcesses.P { Path = @"C:\DJI Product\a.exe" };
            for (x.Now = 500; e.Look().Work == AtWork.No && x.Now < 60000; x.Now += 500) { }
            Is(x.Now <= DjiPrograms.AgainMs, true, "a used number after " + x.Now + " ms");
        }

        public static void Other_programs_count_by_maker_and_library()
        {
            Func<string, string, bool, AtWork> of = (path, maker, library) => PretendProcesses.Of(path, maker, library ? "libusb-1.0.dll" : "").Work;
            Is(of(@"E:\soft\DJI Studio\1.2.25.31368\QuickLookDaemon.exe", "DJI", false), AtWork.No, "DJI Studio stays in the background and reads no controller");
            Is(of(@"D:\Games\DJI Virtual Flight\DJIVirtualFlight.exe", "DJI", true), AtWork.Yes, "a DJI program elsewhere with the USB library");
            Is(of(@"C:\DJI\tool.exe", "Shenzhen DJI Technology Co.,Ltd", true), AtWork.Yes, "by its maker, whatever the file is called");
            Is(of(@"C:\x\DJI Assistant 2.exe", "Somebody", true), AtWork.No, "never by the file's name alone");
            Is(of(@"C:\x\zadig.exe", "Pete Batard", true), AtWork.No, "another program with the USB library");
            Is(of(@"C:\DJI Product\ShramkoControllerSetup.exe", "DJI", true), AtWork.No, "never our own");
            Is(of("", "DJI", true), AtWork.No, "a process that tells nothing");
            Is(DjiRule.NamesDji("Djibouti Telecom") || DjiRule.NamesDji("ADJIX"), false, "DJI is a word of its own");
            Is(PretendProcesses.Of(@"D:\Games\DJI Virtual Flight\DJIVirtualFlight.exe", "DJI", "libusb0.dll").Title, "DJIVirtualFlight", "elsewhere the file's name");
            Is(PretendProcesses.Of(@"C:\DJI Product\Tool.exe", "", "").Title, "Tool", "right in the folder");
        }

        /// <summary>The real list of apps of this computer, whatever is in it.</summary>
        public static void The_list_of_apps_can_be_read()
        {
            var clock = System.Diagnostics.Stopwatch.StartNew();
            List<Place> all = Place.Installed();
            Console.WriteLine("      list of apps: " + all.Count + " folders, " + all.Count(p => p.Dji) + " of DJI Assistant 2, read in " + clock.ElapsedMilliseconds + " ms");
            Is(all.TrueForAll(p => p.Folder.Length > 1 && p.Folder[0].Length == 2), true, "every one is a folder on a disk");
        }

        /// <summary>
        /// The maker is read out of a loaded program (here: libraries loaded into this test, Windows lays both out the same way), and
        /// no cut or changed copy makes the reader fail.
        /// </summary>
        public static void The_maker_is_read_from_a_loaded_program()
        {
            int read = 0;
            using (var p = System.Diagnostics.Process.GetCurrentProcess())
                foreach (System.Diagnostics.ProcessModule m in p.Modules)
                {
                    if (read == 3 || m.ModuleMemorySize > 4000000 || string.IsNullOrEmpty(System.Diagnostics.FileVersionInfo.GetVersionInfo(m.FileName).CompanyName)) continue;
                    read++;
                    var image = new byte[m.ModuleMemorySize];
                    if (!Load(m, image)) { read--; continue; }
                    Func<byte[], Func<long, int, byte[]>> from = b => (at, size) => { if (at < 0 || size < 0 || at + size > b.Length) return null; var part = new byte[size]; Array.Copy(b, at, part, 0, size); return part; };
                    Is(ImageMaker.Of(from(image)), System.Diagnostics.FileVersionInfo.GetVersionInfo(m.FileName).CompanyName, m.ModuleName);
                    var luck = new Random(7);
                    for (int i = 0; i < 2000; i++)
                    {
                        var bad = (byte[])image.Clone();
                        for (int n = 0; n < 30; n++) bad[2 + luck.Next(1022)] = (byte)luck.Next(256);
                        if (i % 2 == 0) Array.Resize(ref bad, luck.Next(bad.Length));
                        ImageMaker.Of(from(bad));
                        if (image.Length > 300000 && i == 200) break;
                    }
                }
            Is(read > 0, true, "at least one was read");
        }

        private static bool Load(System.Diagnostics.ProcessModule m, byte[] to)
        {
            IntPtr got;
            return Native.ReadProcessMemory(System.Diagnostics.Process.GetCurrentProcess().Handle, m.BaseAddress, to, new IntPtr(to.Length), out got) && got.ToInt64() == to.Length;
        }

        /// <summary>The real look at this computer's programs: reads only. It must not fail and must not count this test.</summary>
        public static void The_running_programs_can_be_read()
        {
            var d = new DjiPrograms();
            DjiNow a = d.Look(), b = d.Look();
            Is(a.Files.Exists(f => f.StartsWith("SelfTest", StringComparison.OrdinalIgnoreCase)), false, "this test is none of DJI's");
            Is(b.Work, a.Work, "the same twice");
        }

        // ---- the part that stays: installed, removed, taken back -----------------------------------------------------------------------

        public static void Setup_installs_the_part_and_Undo_removes_it()
        {
            var p = new Pretend(false, "RC2"); p.Talks.Add("RC2/0");
            Is(Set(p).Outcome, Outcome.Done, "setup");
            Is(p.Stay.Installed && p.Stay.Running && p.Tree[0].Ready, true, "service and driver");
            int calls = p.Stay.Calls.Count;
            Result again = Set(p);
            Is(again.Outcome, Outcome.Already, "again"); Is(again.Changed, false, "again: changed"); Is(p.Stay.Calls.Count, calls, "again: the service was not touched");
            p.Gone.Add(Pretend.Channel("other socket", 0, true));
            Is(Back(p).Outcome, Outcome.Undone, "undo");
            Is(p.Stay.Installed, false, "the part is gone"); Is(p.Tree[0].Service, "libusb0_dji", "the driver from before"); Is(p.Gone.Count, 0, "the entry of the other socket too");
            Is(Back(p).Outcome, Outcome.NothingToUndo, "a second Undo");
            p.Tree.Clear();
            Is(Back(p).Outcome, Outcome.NoController, "without a controller");
        }

        public static void Undo_works_without_a_controller()
        {
            var p = new Pretend(true);
            p.Stay.Installed = p.Stay.Running = true;
            p.Gone.Add(Pretend.Channel("RC2", 0, true));
            Result r = Back(p);
            Is(r.Outcome, Outcome.Undone, "undo"); Is(p.Stay.Installed, false, "the part"); Is(p.Gone.Count, 0, "the entry");
        }

        public static void The_setup_of_version_1_0_gets_the_part_and_keeps_its_driver()
        {
            var p = new Pretend(true, "RC2"); p.Talks.Add("RC2/0");
            Result r = Set(p);
            Is(r.Outcome, Outcome.Done, "outcome"); Is(r.Changed, true, "changed"); Is(p.Changes, 0, "driver changes"); Is(p.Stay.Read().Good, true, "the part runs");
            var old = new Pretend(true, "RC2"); old.Talks.Add("RC2/0");
            old.Stay.Installed = old.Stay.Running = old.Stay.Old = true;
            Is(Set(old).Outcome, Outcome.Done, "an older part"); Is(old.Stay.Read().Good, true, "is replaced");
            Is(old.Stay.Calls[0], "prepare", "the new one is there and checked before the earlier one stops");
        }

        public static void With_a_DJI_program_open_the_channel_is_not_touched()
        {
            foreach (bool ready in new[] { false, true })
            {
                var p = new Pretend(ready, "RC2") { Programs = AtWork.Yes };
                Result r = Set(p);
                Is(r.Outcome, Outcome.WithDji, "outcome"); Is(r.ExitCode, 0, "exit code"); Is(p.Changes, 0, "driver changes"); Is(p.Stay.Running, true, "the service runs and does the rest");
                Is(Set(p).Changed, false, "again");
                Is(Back(p).Outcome, Outcome.Undone, "Undo meanwhile"); Is(p.Stay.Installed, false, "the part is gone");
            }
            // only a hidden part is left: it may be finishing an update, so the button does not even ask for the channel
            var b = new Pretend(false, "RC2") { Programs = AtWork.Background };
            Result h = Set(b);
            Is(h.Outcome, Outcome.WithHidden, "a hidden part of DJI's"); Is(h.ExitCode, 0, "exit code"); Is(b.Changes + b.Tries, 0, "the channel was not asked for"); Is(b.Stay.Running, true, "the service waits for it");
            Is(Set(b).Outcome, Outcome.WithHidden, "again"); Is(b.Changes + b.Tries, 0, "again: not asked for");
        }

        public static void A_setup_that_changed_nothing_leaves_no_part_behind()
        {
            foreach (Outcome t in new[] { Outcome.Busy, Outcome.Failed, Outcome.Unplugged })
            {
                var p = new Pretend(false, "RC2") { At = "RC2/0", Trouble = t };
                Result r = Set(p);
                Is(r.Outcome, t, "outcome"); Is(r.Changed, false, t + ": changed"); Is(p.Stay.Installed, false, t + ": the part");
                var had = new Pretend(false, "RC2") { At = "RC2/0", Trouble = t };
                had.Stay.Installed = had.Stay.Running = true;
                Set(had);
                Is(had.Stay.Running, true, t + ": a part that was there before runs on");
            }
        }

        public static void A_part_that_cannot_be_installed_changes_nothing()
        {
            foreach (string step in new[] { "prepare", "install", "start" })
            {
                var p = new Pretend(false, "RC2"); p.Stay.Fails = step;
                Result r = Set(p);
                Is(r.Outcome, Outcome.StayFailed, step); Is(r.Changed, false, step + ": changed"); Is(r.ExitCode, 4, step + ": exit code"); Is(p.Changes, 0, step + ": driver changes"); Is(p.Stay.Installed, false, step + ": the part");
            }
            // it started once and not a second time: the driver goes back too, or DJI's programs would not see the controller
            var late = new Pretend(false, "RC2"); late.Stay.Fails = "start"; late.Stay.From = 2;
            Result l = Set(late);
            Is(l.Outcome, Outcome.StayFailed, "second start"); Is(l.Changed, false, "second start: changed"); Is(late.Tree[0].Service, "libusb0_dji", "second start: driver"); Is(late.Stay.Installed, false, "second start: the part");
        }

        /// <summary>An earlier version of the part is there and works. Whatever goes wrong with the new one, DJI's programs keep the controller.</summary>
        public static void An_earlier_part_works_on_when_the_new_one_cannot_be_installed()
        {
            Func<string, int, Pretend> earlier = (step, from) =>
            {
                var p = new Pretend(true, "RC2");
                p.Stay.Installed = p.Stay.Running = p.Stay.Old = true; p.Stay.Fails = step; p.Stay.From = from;
                return p;
            };
            Pretend first = earlier("prepare", 1);
            Result r = Set(first);
            Is(r.Outcome, Outcome.StayFailed, "the copy fails"); Is(r.Changed, false, "the copy fails: changed");
            Is(first.Stay.Calls.Contains("stop"), false, "the earlier one was not even stopped"); Is(first.Stay.Running && first.Stay.Old, true, "it runs");
            foreach (string step in new[] { "install", "start" })
            {
                Pretend p = earlier(step, 1); p.Stay.OnlyNew = true;
                r = Set(p);
                Is(r.Outcome, Outcome.StayFailed, step); Is(r.Changed, false, step + ": changed"); Is(p.Changes, 0, step + ": driver changes"); Is(p.Stay.Running && p.Stay.Old, true, step + ": the earlier one runs again");
            }
            // neither the new one nor the earlier one starts: a controller with Windows' driver and no service would be lost to DJI's programs
            foreach (int from in new[] { 1, 2 })
            {
                Pretend p = earlier("start", from);
                p.Tree.Add(Pretend.Channel("other", 0, false)); // a second controller to set, so the service stops and starts once more
                p.Gone.Add(Pretend.Channel("away", 0, true));
                r = Set(p);
                Is(r.Outcome, Outcome.StayTakenBack, "no start from " + from); Is(r.Changed, true, "changed"); Is(r.ExitCode, 4, "exit code");
                Is(p.Tree.TrueForAll(c => c.Service == "libusb0_dji") && p.Gone.Count == 0, true, "every controller is DJI's, also one that is away"); Is(p.Stay.Installed, false, "nothing of the part is left");
            }
            // the setup of version 1.0 had no part: when the new one never starts again, DJI's programs get the controller back
            var old = new Pretend(true, "RC2", "other"); old.Tree[1].Guids.Clear();
            old.Stay.Fails = "start"; old.Stay.From = 2;
            r = Set(old);
            Is(r.Outcome, Outcome.StayTakenBack, "1.0"); Is(old.Tree[0].Service, "libusb0_dji", "1.0: driver");
            // and when a browser holds it, the words say that the driver is not back
            Pretend held = earlier("start", 1); held.At = "RC2/0"; held.Trouble = Outcome.Busy;
            Is(Set(held).Outcome, Outcome.FailedLeft, "held");
        }

        /// <summary>Windows' own search takes "name.*" for "name" as well, and that is the folder with the part that works.</summary>
        public static void Sweeping_leaves_our_own_folder_alone()
        {
            string root = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "sweep"), name = "Our Folder";
            if (Directory.Exists(root)) Directory.Delete(root, true);
            string[] stay = { name, name + ".old", name + ".0123456789abcdef0123456789abcdeg", name + "x.0123456789abcdef0123456789abcdef", "0123456789abcdef0123456789abcdef" };
            foreach (string d in stay.Concat(new[] { name + ".0123456789abcdef0123456789abcdef" })) { Directory.CreateDirectory(Path.Combine(root, d)); File.WriteAllText(Path.Combine(root, d, "a.txt"), "x"); }
            Stay.Sweep(root, name);
            Is(string.Join("|", Directory.GetDirectories(root).Select(Path.GetFileName).OrderBy(x => x, StringComparer.Ordinal)), string.Join("|", stay.OrderBy(x => x, StringComparer.Ordinal)), "what is left");
            Directory.Delete(root, true);
        }

        // ---- the program's own file -----------------------------------------------------------------------------------------------------------

        /// <summary>Every change of the file is found: headers, code, the end, a byte more or less.</summary>
        public static void Only_the_file_that_runs_is_taken()
        {
            byte[] me = OwnFile.Bytes();
            IntPtr at = Marshal.GetHINSTANCE(typeof(SelfTest).Module);
            Is(me.Length, (int)new FileInfo(typeof(SelfTest).Assembly.Location).Length, "all of it");
            int pe = BitConverter.ToInt32(me, 60);
            var luck = new Random(11);
            var places = new List<int> { 0, 60, pe, pe + 6, pe + 24 + 16, me.Length - 1, me.Length / 2 };
            for (int i = 0; i < 300; i++) places.Add(luck.Next(me.Length));
            foreach (int i in places)
            {
                if (i >= pe + 48 && i < pe + 56) continue; // where Windows notes the address
                byte was = me[i];
                me[i] ^= 0x40;
                Is(OwnFile.IsLoaded(me, at), false, "changed at " + i);
                me[i] = was;
            }
            Is(OwnFile.IsLoaded(me, at), true, "the file as it is");
            Is(OwnFile.IsLoaded(me.Concat(new byte[] { 0 }).ToArray(), at), false, "a byte more");
            Is(OwnFile.IsLoaded(me.Take(me.Length - 512).ToArray(), at), false, "cut off");
            Is(OwnFile.IsLoaded(new byte[4], at) || OwnFile.IsLoaded(new byte[4096], at), false, "another file");
            OwnFile.Release();
        }

        /// <summary>
        /// A copy of this test plays the setup: it is started, waits, and then takes its own file. Meanwhile this one does what a
        /// hostile program of the same person can do: it moves the whole folder away and puts another one there.
        /// </summary>
        public static void A_folder_that_was_swapped_is_found_out()
        {
            string root = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "swap"), dir = Path.Combine(root, "d"), exe = Path.Combine(dir, "Setup.exe");
            Action clean = () => { for (int i = 0; Directory.Exists(root); i++) try { Directory.Delete(root, true); } catch (Exception) { if (i > 50) throw; System.Threading.Thread.Sleep(100); } };
            Func<string, string, Action, string> play = (start, how, meanwhile) =>
            {
                using (var p = System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(start, "--own-file " + how) { UseShellExecute = false, RedirectStandardInput = true, RedirectStandardOutput = true, CreateNoWindow = true }))
                {
                    Is(p.StandardOutput.ReadLine(), "waits", how);
                    meanwhile();
                    p.StandardInput.WriteLine();
                    string word = p.StandardOutput.ReadLine();
                    p.WaitForExit();
                    return word;
                }
            };
            Func<string> move = () => { try { Directory.Move(dir, Path.Combine(root, "away")); return "moved"; } catch (IOException) { return "refused"; } };
            byte[] me = File.ReadAllBytes(typeof(SelfTest).Assembly.Location);
            Action fresh = () => { clean(); Directory.CreateDirectory(dir); File.WriteAllBytes(exe, me); };
            string moved = "";
            fresh();
            Is(play(exe, "late", () => { }), "ours", "nothing happens");
            Is(play(exe, "late", () => { moved = move(); Directory.CreateDirectory(dir); File.WriteAllText(exe, "EVIL"); }), "refused file", "the folder was swapped");
            Is(moved, "moved", "control: the folder of a running program can be moved");
            fresh();
            Is(play(exe, "late", () => { File.Move(exe, exe + ".old"); File.WriteAllText(exe, "EVIL"); }), "refused file", "the file was swapped");
            fresh();
            Is(play(exe, "first", () => { moved = move(); }), "ours", "the file was opened first");
            Is(moved, "refused", "then the folder cannot be moved");
            // Downloads can be a link to another disk: the names differ, the file is the same
            fresh();
            string link = Path.Combine(root, "link");
            using (var c = System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(Path.Combine(Environment.SystemDirectory, "cmd.exe"), "/d /c mklink /J \"" + link + "\" \"" + dir + "\"") { UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true })) c.WaitForExit();
            Is(File.Exists(Path.Combine(link, "Setup.exe")), true, "control: the link is there");
            Is(play(Path.Combine(link, "Setup.exe"), "first", () => { }), "ours", "started over a link");
            Directory.Delete(link);
            clean();
        }

        /// <summary>The part of the copy (Main sends it here).</summary>
        private static int PlaySetup(string how)
        {
            if (how == "first") OwnFile.Hold();
            Console.WriteLine("waits");
            Console.ReadLine();
            try { Console.WriteLine(OwnFile.Bytes().Length > 0 ? "ours" : "empty"); }
            catch (WorkError e) { Console.WriteLine("refused " + e.Code); }
            return 0;
        }

        // ---- the lock ------------------------------------------------------------------------------------------------------------------------------

        /// <summary>The tests run without rights, so here the place belongs to this person. One that belongs to nobody here cannot be made or opened.</summary>
        public static void Only_administrators_can_hold_the_lock()
        {
            using (var me = System.Security.Principal.WindowsIdentity.GetCurrent())
            {
                bool first, second;
                string name = "ShramkoTest" + Guid.NewGuid().ToString("N"); // another run of this test may be going on
                using (new AdministratorsOnly(me.User, name, "First"))
                using (new System.Threading.Mutex(true, @"First\Work", out first))
                using (new AdministratorsOnly(me.User, name, "Second"))
                using (new System.Threading.Mutex(false, @"Second\Work", out second))
                {
                    Is(first, true, "the first copy has it"); Is(second, false, "the second one finds it");
                }
                bool made = true;
                try { new AdministratorsOnly(new System.Security.Principal.SecurityIdentifier("S-1-5-21-1-2-3-4"), "ShramkoTest2", "Third").Dispose(); }
                catch (System.ComponentModel.Win32Exception) { made = false; }
                Is(made, false, "made by somebody who is not of those it is for");
            }
        }

        public static void Undo_that_cannot_finish_leaves_everything_as_it_was()
        {
            foreach (Outcome t in new[] { Outcome.Busy, Outcome.Failed })
            {
                var p = new Pretend(true, "C5", "C5") { At = "C5/1", Trouble = t };
                p.Stay.Installed = p.Stay.Running = true;
                Result r = Back(p);
                Is(r.Outcome, t, "outcome"); Is(r.Part, null, t + ": no half"); Is(p.Stay.Running, true, t + ": the service runs again");
            }
            var left = new Pretend(true, "RC2"); left.Stay.Installed = left.Stay.Running = true; left.Stay.Fails = "remove";
            Result s = Back(left);
            Is(s.Outcome, Outcome.StayLeft, "the part does not go"); Is(s.ExitCode, 4, "exit code"); Is(left.Tree[0].Service, "libusb0_dji", "the driver is back all the same");
        }

        public static void One_channel_by_name_leaves_the_part_alone()
        {
            var p = new Pretend(false, "C5", "C5");
            Work.Setup(p, p.Stay, "C5/1", Quiet);
            Is(p.Tree[1].Ready && !p.Tree[0].Ready, true, "only that channel"); Is(p.Stay.Calls.Count, 0, "the part");
            Is(Work.Undo(p, p.Stay, "C5/1", Quiet).Outcome, Outcome.Undone, "back"); Is(p.Stay.Calls.Count, 0, "the part");
        }

        // ---- who may change the folder ------------------------------------------------------------------------------------------------------

        public static void Only_Windows_and_administrators_may_change_the_folder()
        {
            const string head = "O:BAG:BAD:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)";
            Is(Rights.WhoElse(head + "(A;OICI;0x1200a9;;;BU)"), null, "our folder");
            Is(Rights.WhoElse("O:S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464D:PAI(A;;FA;;;S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464)(A;;0x1301bf;;;SY)(A;OICIIO;GA;;;SY)(A;;0x1301bf;;;BA)(A;;0x1200a9;;;BU)(A;OICIIO;GA;;;CO)(A;;0x1200a9;;;AC)"), null, "Program Files");
            Is(Rights.WhoElse(head + "(A;OICI;0x1301bf;;;BU)"), "S-1-5-32-545", "users may write");
            Is(Rights.WhoElse(head + "(A;OICI;0x1200ab;;;AU)"), "S-1-5-11", "everybody signed in may add a file");
            Is(Rights.WhoElse(head + "(A;;GW;;;WD)"), "S-1-1-0", "everybody, generic");
            Is(Rights.WhoElse(head + "(A;;WD;;;BU)") != null, true, "may change the rights");
            Is(Rights.WhoElse("O:S-1-5-21-1-2-3-1001D:PAI(A;;FA;;;BA)") != null, true, "a person owns it");
            Is(Rights.WhoElse("O:BA") != null, true, "no list at all");
        }

        public static void The_structures_of_the_service_have_the_sizes_Windows_expects()
        {
            Is(Marshal.SizeOf(typeof(Native.CM_NOTIFY_FILTER)), 416, "CM_NOTIFY_FILTER");
            Is(Marshal.SizeOf(typeof(Native.SERVICE_STATUS)), 28, "SERVICE_STATUS");
        }

        public static void The_states_of_the_window_follow_from_controller_part_and_programs()
        {
            Func<Snapshot, bool, AtWork, string> state = (s, good, dji) =>
            {
                s.Part = new StayState { Installed = good, Running = good, Good = good };
                s.Dji = new DjiNow { Work = dji };
                return s.State;
            };
            Snapshot ready = Connected("WINUSB", "winusb.inf", true), theirs = Connected("libusb0_dji", "oem131.inf", false), bare = Connected("", "", false), other = Connected("someother", "oem9.inf", false);
            Is(state(ready, false, AtWork.No), "one-more-step", "set up by 1.0");
            Is(state(ready, true, AtWork.No), "ready", "all set");
            Is(state(ready, true, AtWork.Background), "ready", "a background part changes nothing");
            Is(state(theirs, true, AtWork.Yes), "with-dji", "DJI's turn");
            Is(state(theirs, true, AtWork.No), "changing-over", "closed a moment ago");
            Is(state(theirs, true, AtWork.Background), "with-hidden-dji-part", "closed, a hidden part goes on");
            Is(state(bare, true, AtWork.No), "changing-over", "in another socket");
            Is(state(theirs, false, AtWork.Yes), "needs-setup", "never set up");
            Is(state(other, true, AtWork.No), "needs-setup", "another program's driver: only the button changes it");
            Is(state(new Snapshot(), true, AtWork.Yes), "no-controller", "none");
        }

        private static Result Set(Pretend p) { return Work.Setup(p, p.Stay, null, Quiet); }
        private static Result Back(Pretend p) { return Work.Undo(p, p.Stay, null, Quiet); }
    }
}
