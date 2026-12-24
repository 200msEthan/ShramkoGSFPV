// Tests of version 1.1: whose turn it is with the controller, which programs count as DJI's, the part that stays (installed,
// removed, taken back when a step fails), who may change its folder. Pretend controllers and a pretend clock, no Windows change.

using System;
using System.Collections.Generic;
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
            public string Fails = "";
            /// <summary>the step fails from this call on (1: the first)</summary>
            public int From = 1;
            public readonly List<string> Calls = new List<string>();

            private void Step(string name)
            {
                Calls.Add(name);
                if (Fails == name && Calls.Count(c => c == name) >= From) throw new WorkError(Outcome.StayFailed, "5", name + " pretended to fail");
            }

            public StayState Read() { return new StayState { Installed = Installed, Running = Running, Version = Installed ? Old ? "1.0.9" : "1.1.0" : "", Good = Installed && Running && !Old }; }
            public void Install(Action<string> log) { Step("install"); Installed = true; Old = false; }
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

        public static void A_background_part_that_has_the_channel_open_is_waited_for()
        {
            var l = new Life(new Pretend(true, "RC2"));
            l.P.Programs = AtWork.Yes; l.Run(3000);
            l.P.Programs = AtWork.Background; l.P.At = "RC2/0"; l.P.Trouble = Outcome.Busy; l.P.Tries = 0;
            l.Run(60000);
            Is(l.P.Tries >= 6 && l.P.Tries <= 9, true, "tries in a minute, each pause longer: " + l.P.Tries);
            Is(l.Dji, true, "still DJI's");
            l.P.At = null;
            l.Run(10500);
            Is(l.Simulator, true, "taken once it let go");
        }

        public static void A_background_part_that_holds_nothing_does_not_keep_the_controller()
        {
            var l = new Life(new Pretend(true, "RC2"));
            l.Run(30000);
            l.P.Programs = AtWork.Yes; l.Run(3000);
            l.P.Programs = AtWork.Background; l.Run(3500);
            Is(l.Simulator, true, "back with the simulator");
            // an update may go on without a window: a controller that restarts now is DJI's for a while
            l.P.Programs = AtWork.Yes; l.Run(3000);
            List<StickChannel> tree = l.P.Tree.ToList();
            l.P.Programs = AtWork.Background; l.P.Tree.Clear(); l.Run(3000); l.P.Tree.AddRange(tree); l.Event();
            l.Run(29000);
            Is(l.Dji, true, "half a minute DJI's after a restart");
            l.Run(3000);
            Is(l.Simulator, true, "then the simulator's");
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
            p.Tree[1].Service = "someother";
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

        public static void DJIs_programs_are_known_by_folder_maker_and_library()
        {
            const string da2 = @"C:\Program Files (x86)\DJI Product\DJI Assistant 2 (Consumer Drones Series)\";
            Func<string, uint, string, bool, AtWork> of = (path, session, maker, library) => DjiRule.Of(path, session, () => maker, () => library);
            Is(of(da2 + "DJI Assistant 2.exe", 1, "", false), AtWork.Yes, "DJI Assistant 2");
            Is(of(da2 + @"DJIEngine\DJIBrowser\DJIBrowser.exe", 2, "GitHub, Inc.", false), AtWork.Yes, "its window");
            Is(of(da2.ToLowerInvariant() + @"djiengine\djiservice.exe", 1, "", true), AtWork.Background, "its background part");
            Is(of(da2 + @"DJIEngine\DJIServiceCore.exe", 1, "", true), AtWork.Background, "the other one");
            Is(of(da2 + "DJI Assistant 2.exe", 0, "", true), AtWork.No, "nobody sees a window of session 0");
            Is(of(@"E:\soft\DJI Studio\1.2.25.31368\QuickLookDaemon.exe", 1, "DJI", false), AtWork.No, "DJI Studio stays in the background and reads no controller");
            Is(of(@"D:\Games\DJI Virtual Flight\DJIVirtualFlight.exe", 1, "DJI", true), AtWork.Yes, "a DJI program elsewhere with the USB library");
            Is(of(@"C:\DJI\tool.exe", 1, "Shenzhen DJI Technology Co.,Ltd", true), AtWork.Yes, "by its maker, whatever the file is called");
            Is(of(@"C:\x\DJI Assistant 2.exe", 1, "Somebody", true), AtWork.No, "never by the name alone");
            Is(of(@"C:\x\zadig.exe", 1, "Pete Batard", true), AtWork.No, "another program with the USB library");
            Is(of(@"C:\DJI Product\ShramkoControllerSetup.exe", 1, "DJI", true), AtWork.No, "never our own");
            Is(of("", 1, "DJI", true), AtWork.No, "a process that tells nothing");
            bool asked = false;
            Is(DjiRule.Of(@"C:\Program Files\Mozilla Firefox\firefox.exe", 1, () => { asked = true; return "DJI"; }, () => { asked = true; return true; }), AtWork.No, "nothing of DJI in its path");
            Is(asked, false, "such a program is not looked into");
            Is(DjiRule.NamesDji("Djibouti Telecom") || DjiRule.NamesDji("ADJIX"), false, "DJI is a word of its own");
            Is(DjiRule.Title(da2 + @"DJIEngine\DJIBrowser\DJIBrowser.exe"), "DJI Assistant 2 (Consumer Drones Series)", "name for the person");
            Is(DjiRule.Title(@"D:\Games\DJI Virtual Flight\DJIVirtualFlight.exe"), "DJIVirtualFlight", "elsewhere the file's name");
            Is(DjiRule.Title(@"C:\DJI Product\Tool.exe"), "Tool", "right in the folder");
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
            return Native.ReadProcessMemory(Native.GetCurrentProcess(), m.BaseAddress, to, new IntPtr(to.Length), out got) && got.ToInt64() == to.Length;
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
            var b = new Pretend(false, "RC2") { Programs = AtWork.Background, At = "RC2/0", Trouble = Outcome.Busy };
            Is(Set(b).Outcome, Outcome.WithDji, "a background part of DJI's has it open"); Is(b.Stay.Running, true, "the service waits for it");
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
            foreach (string step in new[] { "install", "start" })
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
            Is(state(bare, true, AtWork.No), "changing-over", "in another socket");
            Is(state(theirs, false, AtWork.Yes), "needs-setup", "never set up");
            Is(state(other, true, AtWork.No), "needs-setup", "another program's driver: only the button changes it");
            Is(state(new Snapshot(), true, AtWork.Yes), "no-controller", "none");
        }

        private static Result Set(Pretend p) { return Work.Setup(p, p.Stay, null, Quiet); }
        private static Result Back(Pretend p) { return Work.Undo(p, p.Stay, null, Quiet); }
    }
}
