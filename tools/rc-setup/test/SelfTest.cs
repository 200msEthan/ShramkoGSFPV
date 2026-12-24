// Tests of the pure parts against the repo's recorded frames (packages/input/test/fixtures/dji-rc2). Reads files, opens no
// device, changes nothing. Exit code 0 when every test passed.

using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;

namespace Shramko.ControllerSetup.Test
{
    internal static partial class SelfTest
    {
        /// <summary>folder for the pictures of the window (first argument), or null</summary>
        private static string pictures;

        [STAThread]
        private static int Main(string[] args)
        {
            if (args.Length == 2 && args[0] == "--own-file") return PlaySetup(args[1]);
            pictures = args.Length > 0 ? args[0] : null;
            System.Windows.Forms.Application.EnableVisualStyles(); // text is drawn as the program draws it
            System.Windows.Forms.Application.SetCompatibleTextRenderingDefault(false);
            int failed = 0, passed = 0;
            foreach (MethodInfo m in typeof(SelfTest).GetMethods(BindingFlags.Static | BindingFlags.Public | BindingFlags.DeclaredOnly))
            {
                try { m.Invoke(null, null); passed++; Console.WriteLine("ok    " + m.Name); }
                catch (TargetInvocationException e) { failed++; Console.WriteLine("FAIL  " + m.Name + ": " + e.InnerException.Message); }
            }
            Console.WriteLine(passed + " passed, " + failed + " failed");
            return failed == 0 ? 0 : 1;
        }

        private static void Is<TValue>(TValue got, TValue want, string what)
        {
            if (!EqualityComparer<TValue>.Default.Equals(got, want)) throw new Exception(what + ": got " + got + ", want " + want);
        }

        private const string Channel = @"USB\VID_2CA3&PID_1021&MI_00\6&1A2B3C4D&0&0000", Stick = @"USB\Class_FF&SubClass_43&Prot_01";
        private static readonly string[] StickIds = { Stick, @"USB\Class_FF&SubClass_43", @"USB\Class_FF" };

        // ---- which devices ----------------------------------------------------------------------------------------------

        public static void Ids_are_read_from_the_whole_instance_id()
        {
            UsbId a = UsbId.Parse(Channel);
            Is(a.Vendor, 0x2CA3, "vendor"); Is(a.Product, 0x1021, "product"); Is(a.Interface, (int?)0, "interface");
            UsbId b = UsbId.Parse(@"usb\vid_2ca3&pid_1020&mi_0a\6&1&0&000A");
            Is(b.Interface, (int?)10, "interface is hexadecimal");
            Is(UsbId.Parse(@"USB\VID_2CA3&PID_1021\123456789ABCDEF").Interface, (int?)null, "whole device");
            foreach (string bad in new[] { null, "", @"USB\ROOT_HUB30\4&1&0&0", @"HID\VID_2CA3&PID_1021&MI_00\7&1&0&0000", @"USB\VID_2CA3&PID_1021&MI_00", @"X USB\VID_2CA3&PID_1021&MI_00\6&1",
                @"USB\VID_2CA3&PID_1021&MI_00\6&1\..\..\Services", @"USB\VID_2CA3&PID_10210&MI_00\6&1", @"USB\VID_2CA3&PID_1021&REV_0504&MI_00\6&1" })
                Is(UsbId.Parse(bad), null, "refused id '" + bad + "'");
        }

        public static void Only_the_stick_channel_of_the_two_controllers_is_allowed()
        {
            Is(AllowList.IsStickChannel(Channel, StickIds), true, "RC 2");
            Is(AllowList.IsStickChannel(Channel.Replace("1021", "1020"), StickIds), true, "C5");
            Is(AllowList.IsStickChannel(Channel.Replace("1021", "0020"), StickIds), false, "drones and goggles");
            Is(AllowList.IsStickChannel(Channel.Replace("1021", "1023"), StickIds), false, "another DJI product");
            Is(AllowList.IsStickChannel(Channel.Replace("2CA3", "2CA4"), StickIds), false, "another vendor");
            Is(AllowList.IsStickChannel(@"USB\VID_2CA3&PID_1021\1234", StickIds), false, "the whole device");
            Is(AllowList.IsStickChannel(Channel, new[] { @"USB\MS_COMP_WINUSB", @"USB\Class_FF&SubClass_42&Prot_01" }), false, "the channel beside it");
            Is(AllowList.IsStickChannel(Channel, new[] { @"USB\Class_FF&SubClass_43" }), false, "class without protocol");
            Is(AllowList.IsStickChannel(Channel, new string[0]), false, "no compatible ids");
            Is(AllowList.IsStickChannel(Channel, null), false, "null");
        }

        public static void Only_a_1021_with_one_channel_is_called_RC2()
        {
            Is(AllowList.ControllerName(0x1021, 1), "DJI RC 2", "RC 2");
            Is(AllowList.ControllerName(0x1021, 2), null, "the unnamed one with two");
            Is(AllowList.ControllerName(0x1020, 2), null, "C5");
        }

        // ---- the entry of winusb.inf --------------------------------------------------------------------------------------

        private static InfEntry E(string d, string s, string h) { return new InfEntry { Description = d, Section = s, HardwareId = h }; }

        public static void The_plain_WinUSB_entry_is_found_in_any_language()
        {
            InfEntry adb = E("ADB Device", "ADB", @"USB\Class_ff&SubClass_42&Prot_01"), plain = E("WinUSB-Ger\u00E4t", "WINUSB", @"USB\MS_COMP_WINUSB");
            Is(InfChoice.Pick(new[] { adb, plain }), 1, "German Windows");
            Is(InfChoice.Pick(new[] { plain, adb }), 0, "order");
            Is(InfChoice.Pick(new[] { adb, E("x", "WinUsb_Install", @"usb\ms_comp_winusb") }), 1, "hardware id alone");
            Is(InfChoice.Pick(new[] { E("x", "winusb", ""), plain }), 1, "both beat one");
        }

        public static void A_file_without_the_entry_gives_none()
        {
            Is(InfChoice.Pick(new[] { E("ADB Device", "ADB", @"USB\Class_ff&SubClass_42&Prot_01"), E("WinUsb Device", "Other", @"USB\X") }), -1, "the description never decides");
            Is(InfChoice.Pick(new InfEntry[0]), -1, "empty");
            Is(InfChoice.Pick(new[] { E(null, null, null) }), -1, "nothing told");
        }

        // ---- what a state means ---------------------------------------------------------------------------------------------

        public static void Ready_needs_the_driver_running_and_an_id()
        {
            string[] id = { "{7D3B0E52-6C1E-4B0B-9B8A-2F1D6E4C9A10}" }, none = new string[0];
            Is(Verdict.IsReady("WinUSB", 0, true, id), true, "ready");
            Is(Verdict.IsReady("WINUSB", 0, true, new[] { "{00000000-0000-0000-0000-000000000001}" }), true, "an id of another program is as good");
            Is(Verdict.IsReady("WinUSB", 0, true, none), false, "no id: a browser cannot open it");
            Is(Verdict.IsReady("WinUSB", 10, false, id), false, "does not start");
            Is(Verdict.IsReady("WinUSB", 0, false, id), false, "not running");
            Is(Verdict.IsReady("libusb0", 0, true, id), false, "DJI's kind of driver");
            Is(Verdict.IsReady("", 28, false, none), false, "no driver");
        }

        public static void Undo_leaves_the_work_of_other_programs()
        {
            const string our = "{7D3B0E52-6C1E-4B0B-9B8A-2F1D6E4C9A10}";
            Is(Verdict.IsOurs("WinUSB", "winusb.inf", new[] { our }, our), true, "ours");
            Is(Verdict.IsOurs("WinUSB", "winusb.inf", new string[0], our), true, "ours, stopped before the id");
            Is(Verdict.IsOurs("WinUSB", "oem12.inf", new[] { our.ToLowerInvariant() }, our), true, "our id");
            Is(Verdict.IsOurs("WinUSB", "oem12.inf", new[] { "{00000000-0000-0000-0000-000000000001}" }, our), false, "Zadig's");
            Is(Verdict.IsOurs("libusb0_dji", "oem131.inf", new string[0], our), false, "DJI's");
            Is(Verdict.IsOurs("", "", null, our), false, "none");
        }

        // ---- frames -----------------------------------------------------------------------------------------------------------

        private static string Repo()
        {
            for (var d = new DirectoryInfo(AppDomain.CurrentDomain.BaseDirectory); d != null; d = d.Parent)
                if (File.Exists(Path.Combine(d.FullName, "pnpm-workspace.yaml"))) return d.FullName;
            throw new Exception("the repository was not found above " + AppDomain.CurrentDomain.BaseDirectory);
        }

        private static byte[] Hex(string s) { return Enumerable.Range(0, s.Length / 2).Select(i => Convert.ToByte(s.Substring(2 * i, 2), 16)).ToArray(); }

        private static List<Dictionary<string, object>> Recording(string name)
        {
            var js = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
            var all = js.Deserialize<Dictionary<string, object>>(File.ReadAllText(Path.Combine(Repo(), "packages", "input", "test", "fixtures", "dji-rc2", name)));
            return ((System.Collections.ArrayList)all["frames"]).Cast<Dictionary<string, object>>().ToList();
        }

        public static void The_request_is_the_recorded_one()
        {
            // docs/wip/rc2.md (e): the first request of the recording, sequence 0x34eb
            Is(BitConverter.ToString(Duml.StickRequest(0x34EB)), BitConverter.ToString(Hex("550d04330a06eb344006017424")), "bytes");
            Is(BitConverter.ToString(Duml.StickRequest(0x134EB)), BitConverter.ToString(Duml.StickRequest(0x34EB)), "the sequence has 16 bits");
        }

        public static void Every_recorded_frame_is_read_and_only_stick_replies_count()
        {
            foreach (string name in new[] { "frames-rest.json", "frames-rest-2.json" })
            {
                List<Dictionary<string, object>> frames = Recording(name);
                var buffer = new List<byte>();
                int replies = 0, others = 0;
                foreach (Dictionary<string, object> f in frames)
                {
                    // cut in the middle, with garbage between the frames, as a pipe may deliver them
                    byte[] b = Hex((string)f["hex"]);
                    buffer.AddRange(new byte[] { 0x00, 0x55, 0x01 });
                    buffer.AddRange(b.Take(9));
                    List<DumlFrame> early = Duml.TakeFrames(buffer);
                    Is(early.Count, 0, "half a frame is no frame");
                    buffer.AddRange(b.Skip(9));
                    List<DumlFrame> got = Duml.TakeFrames(buffer);
                    Is(got.Count, 1, "frames in one frame");
                    Is(got[0].Sequence, (int)f["seq"], "sequence");
                    if (Duml.IsStickReply(got[0]))
                    {
                        replies++;
                        int[] want = ((System.Collections.ArrayList)f["values"]).Cast<int>().ToArray();
                        Is(string.Join(" ", Duml.StickValues(got[0])), string.Join(" ", want), "sticks");
                    }
                    else others++;
                }
                Is(replies, frames.Count(f => (int)f["set"] == 6 && (int)f["type"] == 128), name + " replies");
                Is(replies > 0 && others > 0, true, name + " has both kinds");
            }
        }

        public static void A_frame_with_one_wrong_byte_is_never_taken()
        {
            byte[] good = Hex((string)Recording("frames-rest.json").First(f => (int)f["set"] == 6)["hex"]);
            for (int i = 0; i < good.Length; i++)
            {
                byte[] bad = (byte[])good.Clone();
                bad[i] ^= 0x10;
                Is(Duml.TakeFrames(new List<byte>(bad)).Count, 0, "byte " + i + " changed");
            }
            Is(Duml.TakeFrames(new List<byte>(good)).Count, 1, "unchanged");
        }

        public static void Values_in_another_layout_are_no_sticks()
        {
            Func<byte[], DumlFrame> reply = p => new DumlFrame { Type = 0x80, Set = 6, Id = 1, Sender = 6, Receiver = 0x0A, Payload = p };
            byte[] rest = { 0, 0, 4, 1, 0, 4, 2, 0, 4, 3, 0, 4, 4, 0, 4, 5, 0, 4, 6 };
            Is(Duml.StickValues(reply(rest)).Length, 6, "the recorded one");
            byte[] code = (byte[])rest.Clone(); code[0] = 0xE0;
            Is(Duml.StickValues(reply(code)), null, "an error code");
            byte[] order = (byte[])rest.Clone(); order[3] = 2;
            Is(Duml.StickValues(reply(order)), null, "another channel order");
            byte[] far = (byte[])rest.Clone(); far[2] = 0xFF;
            Is(Duml.StickValues(reply(far)), null, "out of range");
            Is(Duml.StickValues(reply(new byte[0])), null, "empty");
            Is(Duml.IsStickReply(new DumlFrame { Type = 0x40, Set = 6, Id = 1, Receiver = 0x0A, Payload = rest }), false, "a request is no reply");
            Is(Duml.IsStickReply(new DumlFrame { Type = 0x80, Set = 6, Id = 1, Receiver = 0x2A, Payload = rest }), false, "not for us");
        }

        // ---- serial numbers, JSON, arguments, texts ----------------------------------------------------------------------------

        public static void Serial_numbers_are_hidden_and_the_rest_stays()
        {
            Is(Mask.Text(@"USB\VID_2CA3&PID_1021\1581F5BKX23456"), @"USB\VID_2CA3&PID_1021\***", "the device");
            Is(Mask.Text(@"entry USB\VID_2CA3&PID_1021\1581F5BKX23456: no driver"), @"entry USB\VID_2CA3&PID_1021\1581F5BKX23456: no driver".Replace("1581F5BKX23456:", "***"), "inside a line");
            Is(Mask.Text(Channel), Channel, "an id Windows made is no serial number");
            Is(Mask.Text(@"\\?\usb#vid_2ca3&pid_1021#1581f5bkx23456#{a5dcbf10-6530-11d2-901f-00c04fb951ed}"), @"\\?\usb#vid_2ca3&pid_1021#***#{a5dcbf10-6530-11d2-901f-00c04fb951ed}", "a path");
            Is(Mask.Text("KATMAI-IDP _SN:1a2b3c4d"), "KATMAI-IDP _SN:***", "the name");
            Is(Mask.Text(null), "", "null");
        }

        /// <summary>The log and the JSON are sent to us by people: Windows' errors name files with the whole path.</summary>
        public static void Names_of_people_and_paths_to_their_files_are_hidden()
        {
            foreach (string s in new[]
            {
                @"Could not find file 'C:\Users\Anna Maria\Downloads\ShramkoControllerSetup.exe'.", @"Access to the path ""D:\Profiles\Anna Maria\x y\a.exe"" is denied.", @"'\\server\home\Anna Maria\a.exe'",
                @"started from C:\Users\Anna Maria\Downloads\a.exe now", @"c:\users\ANNAMA~1\x.exe", @"\Device\HarddiskVolume3\Users\Anna Maria\a.exe", @"C:\Users\Anna"
            }) Is(Regex.IsMatch(Mask.Text(s), "anna|maria|annama", RegexOptions.IgnoreCase), false, s + " -> " + Mask.Text(s));
            Is(Mask.Text(@"Could not find file 'C:\Users\Anna\Downloads\a.exe'."), @"Could not find file '...\a.exe'.", "the file's own name stays");
            Is(Mask.Text("S-1-5-21-1004336348-1177238915-682003330-1001 can change it"), "S-1-5-21-*** can change it", "Windows' number for a person");
            foreach (string s in new[] { @"copied to C:\Program Files\Shramko Controller Setup", "S-1-5-32-545 can change it", "DJI: open: DJIBrowser.exe" }) Is(Mask.Text(s), s, "stays");
        }

        public static void Json_can_be_read_back()
        {
            string text = new Json().Add("a", "q\"\\\u0416\n").Add("n", 5).Add("t", true).Add("none", null)
                .Add("list", new List<Json> { new Json().Add("x", 1.5), new Json() }).Add("ints", new[] { 1, 2 }).ToString();
            var back = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(text);
            Is((string)back["a"], "q\"\\\u0416\n", "text"); Is((int)back["n"], 5, "number"); Is((bool)back["t"], true, "bool"); Is(back["none"], null, "null");
            Is(((System.Collections.ArrayList)back["list"]).Count, 2, "list"); Is(((System.Collections.ArrayList)back["ints"]).Count, 2, "numbers");
        }

        public static void Arguments_are_taken_exactly()
        {
            Func<string, Options> p = s => Options.Parse(s.Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries));
            Is(p("").Mode, Options.Kind.Window, "none");
            Is(p("--status").Mode, Options.Kind.Status, "status");
            Is(p("--setup --quiet").Mode, Options.Kind.Setup, "setup");
            Is(p("--quiet --undo").Mode, Options.Kind.Undo, "undo");
            Is(p("--lang pl").Language, "pl", "lang");
            Is(p("--service").Mode, Options.Kind.Service, "service");
            Is(p("--uninstall").Mode, Options.Kind.Uninstall, "uninstall");
            foreach (string bad in new[] { "--setup", "--undo", "--setup --undo --quiet", "--force", "--device", "--setup --quiet --product 0020", "--worker setup", "--worker setup --pipe other",
                "--worker both --pipe ShramkoControllerSetup-0123456789abcdef0123456789abcdef", "--device x", "status", "--service --quiet", "--status --service", "--undo --uninstall --quiet" })
                Is(p(bad).Mode, Options.Kind.Bad, "refused '" + bad + "'");
            Is(p("--worker undo --pipe ShramkoControllerSetup-0123456789abcdef0123456789abcdef").WorkerUndo, true, "worker");
        }

        public static void Every_text_is_there_in_four_languages()
        {
            foreach (T t in Enum.GetValues(typeof(T)))
            {
                int holes = -1;
                for (int l = 0; l < Texts.Languages.Length; l++)
                {
                    string s = Texts.In(t, l);
                    Is(string.IsNullOrWhiteSpace(s), false, t + " " + Texts.Languages[l]);
                    int n = Regex.Matches(s, @"\{\d\}").Count;
                    if (holes < 0) holes = n;
                    Is(n, holes, t + " " + Texts.Languages[l] + " places to fill in");
                    if (l == 3 && t != T.Title) Is(Regex.IsMatch(s, "[\u0400-\u04FF]") || s.Trim() == "{0}", true, t + " is Russian");
                    if (l > 0 && t != T.Title) Is(s == Texts.In(t, 0), false, t + " " + Texts.Languages[l] + " is translated");
                    Is(Regex.IsMatch(s, "bridge|WebUSB|WinUSB|GUID|claim", RegexOptions.IgnoreCase), false, t + " has no jargon");
                }
            }
        }

        // ---- the window ---------------------------------------------------------------------------------------------------------------

        private static Snapshot Connected(string service, string inf, bool ready, int controllers = 1, bool part = false, AtWork dji = AtWork.No)
        {
            var s = new Snapshot { Part = new StayState { Installed = part, Running = part, Good = part }, Dji = new DjiNow { Work = dji, Title = "DJI Assistant 2 (Consumer Drones Series)" } };
            for (int i = 0; i < controllers; i++)
            {
                var c = new Controller { Product = 0x1021, InstanceId = "x" + i };
                c.Channels.Add(new StickChannel { Product = 0x1021, Service = service, Inf = inf, Started = service.Length > 0, Problem = service.Length > 0 ? 0 : 28 });
                if (ready) c.Channels[0].Guids.Add(Pnp.InterfaceGuid);
                s.Controllers.Add(c);
            }
            return s;
        }

        /// <summary>Every state in every language, far off the screen: nothing throws, nothing is cut off, one button.</summary>
        public static void The_window_shows_every_state_in_every_language()
        {
            Snapshot none = new Snapshot(), other = new Snapshot { OtherDji = true }, bare = Connected("", "", false), dji = Connected("libusb0_dji", "oem131.inf", false),
                ready = Connected("WINUSB", "winusb.inf", true, 1, true), first = Connected("WINUSB", "winusb.inf", true), open = Connected("libusb0_dji", "oem131.inf", false, 1, true, AtWork.Yes), hidden = Connected("libusb0_dji", "oem131.inf", false, 1, true, AtWork.Background),
                over = Connected("", "", false, 1, true), stays = new Snapshot { Part = new StayState { Installed = true, Running = true, Good = true } }, two = Connected("", "", false, 2);
            foreach (string lang in Texts.Languages)
            {
                Texts.Use(lang);
                using (var w = new MainWindow(new Log(false), false))
                {
                    w.StartPosition = System.Windows.Forms.FormStartPosition.Manual;
                    w.Location = new System.Drawing.Point(-20000, -20000);
                    w.ShowInTaskbar = false;
                    w.Show();
                    Part part = null;
                    Action<string, Snapshot, Outcome?, bool, bool> look = (name, s, end, button, undo) =>
                    {
                        w.Preview(s, end == null ? null : new LaunchResult { Outcome = end.Value, Code = "0xE0000219", DriverAfter = end == Outcome.Undone && s == dji ? "libusb0_dji" : "", Part = part },
                            name.Contains("undo"));
                        System.Windows.Forms.Application.DoEvents();
                        if (pictures != null) Directory.CreateDirectory(pictures);
                        if (pictures != null) using (var b = new System.Drawing.Bitmap(w.Width, w.Height))
                        {
                            w.DrawToBitmap(b, new System.Drawing.Rectangle(0, 0, w.Width, w.Height));
                            b.Save(Path.Combine(pictures, lang + "-" + name + ".png"));
                        }
                        string at = lang + " " + name;
                        Is(One(w, "go").Visible, button, at + ": the button");
                        Is(One(w, "undo").Visible, undo, at + ": Undo");
                        foreach (string part in new[] { "state", "words", "change", "go", "undo", "details" })
                        {
                            System.Windows.Forms.Control c = One(w, part);
                            if (!c.Visible) continue;
                            var r = w.RectangleToClient(c.Parent.RectangleToScreen(c.Bounds));
                            Is(w.ClientRectangle.Contains(r), true, at + ": " + part + " is inside the window");
                            var need = System.Windows.Forms.TextRenderer.MeasureText(c.Text, c.Font, new System.Drawing.Size(c.MaximumSize.Width > 0 ? c.MaximumSize.Width : int.MaxValue, int.MaxValue), System.Windows.Forms.TextFormatFlags.WordBreak | System.Windows.Forms.TextFormatFlags.NoPadding);
                            Is(need.Height <= c.Height + 2 && (part != "go" || need.Width < c.Width - 20), true, at + ": " + part + " is not cut (" + need + " in " + c.Size + ")");
                        }
                    };
                    look("01-nothing", none, null, true, false);
                    look("02-other-dji", other, null, true, false);
                    look("03-found", bare, null, true, false);
                    look("04-found-dji-driver", dji, null, true, false);
                    look("05-two", two, null, true, false);
                    look("06-already", ready, null, false, true);
                    look("07-done", ready, Outcome.Done, false, true);
                    look("08-silent", ready, Outcome.Silent, true, true);
                    look("09-unplugged", none, Outcome.Unplugged, true, false);
                    look("10-busy", dji, Outcome.Busy, true, false);
                    look("11-restart", bare, Outcome.Restart, true, false);
                    look("12-failed", dji, Outcome.Failed, true, false);
                    look("13-failed-left", bare, Outcome.FailedLeft, true, false);
                    look("14-undone", bare, Outcome.Undone, true, false);
                    look("15-undone-dji", dji, Outcome.Undone, true, false);
                    look("16-no-inf", bare, Outcome.NoInf, true, false);
                    look("17-undo-unplugged", none, Outcome.Unplugged, true, false);
                    Is(One(w, "go").Text, Texts.Get(T.Button), lang + ": after Undo the green button is no \"try again\"");
                    look("40-one-more-step", first, null, true, true);
                    look("41-with-dji", open, null, false, true);
                    look("42-done-with-dji", open, Outcome.WithDji, false, true);
                    look("43-changing-over", over, null, false, true);
                    look("44-nothing-connected-part-there", stays, null, true, true);
                    look("45-part-not-installed", dji, Outcome.StayFailed, true, false);
                    look("48-with-hidden-part", hidden, null, false, true);
                    look("49-done-with-hidden-part", hidden, Outcome.WithHidden, false, true);
                    look("50-part-failed-all-taken-back", dji, Outcome.StayTakenBack, true, false);
                    look("46-undo-part-not-removed", stays, Outcome.StayLeft, true, true);
                    look("47-undo-busy", ready, Outcome.Busy, false, true);
                    Snapshot half = TwoChannels(true);
                    int n = 18;
                    foreach (bool back in new[] { false, true })
                        foreach (Outcome why in Troubles)
                        {
                            part = new Part { Undo = back, Why = why, Done = 1, Of = 2, Usable = !back && why != Outcome.Unplugged };
                            look(n++ + (back ? "-undo" : "-setup") + "-partly-" + Result.Word(why), why == Outcome.Unplugged ? none : half, Outcome.Partly, true, why != Outcome.Unplugged);
                            Is(One(w, "go").Text, Texts.Get(back ? T.Button : T.Again), lang + ": the green button says what it does");
                        }
                }
            }
            Texts.Use("en");
        }

        // ---- several stick channels: a job that stops between two of them ----------------------------------------------------------------

        private static readonly Outcome[] Troubles = { Outcome.Busy, Outcome.Failed, Outcome.FailedLeft, Outcome.Unplugged, Outcome.Restart };

        /// <summary>A controller with two stick channels; half: the first one is set up already.</summary>
        private static Snapshot TwoChannels(bool half)
        {
            var c = new Controller { Product = 0x1020, InstanceId = "C5" };
            for (int i = 0; i < 2; i++) c.Channels.Add(Pretend.Channel("C5", i, half && i == 0));
            var s = new Snapshot();
            s.Controllers.Add(c);
            return s;
        }

        /// <summary>Controllers that exist only here. DJI's driver is on every channel until Setup, and comes back with Undo.</summary>
        private sealed class Pretend : IDevices
        {
            public readonly List<StickChannel> Tree = new List<StickChannel>();
            /// <summary>the channel (its place in Tree at the start) where something goes wrong, and what</summary>
            public string At;
            public Outcome Trouble;
            /// <summary>the trouble is an error nobody foresaw</summary>
            public bool Unforeseen;
            /// <summary>unplugged after the change was complete</summary>
            public bool AfterTheChange;
            public readonly HashSet<string> Talks = new HashSet<string>();

            public Pretend(bool ready, params string[] controllersOfChannels)
            {
                foreach (string id in controllersOfChannels) Tree.Add(Channel(id, Tree.Count(c => c.ParentId == id), ready));
            }

            public static StickChannel Channel(string parent, int number, bool ready)
            {
                var c = new StickChannel { InstanceId = parent + "/" + number, ParentId = parent, Product = 0x1020, Number = number, Started = true, Service = "libusb0_dji", Inf = "oem131.inf" };
                if (ready) Set(c);
                return c;
            }

            private static void Set(StickChannel c) { c.Service = "WINUSB"; c.Inf = "winusb.inf"; c.Guids = new List<string> { Pnp.InterfaceGuid }; }

            private static StickChannel Copy(StickChannel c)
            {
                return new StickChannel { InstanceId = c.InstanceId, ParentId = c.ParentId, Product = c.Product, Number = c.Number, Service = c.Service, Inf = c.Inf, Provider = c.Provider, Problem = c.Problem, Started = c.Started, Guids = new List<string>(c.Guids) };
            }

            /// <summary>the part that stays; while it runs, Setup and Undo must not change a driver themselves</summary>
            public readonly PretendStay Stay = new PretendStay();
            public AtWork Programs = AtWork.No;
            public bool Installing;
            public readonly List<StickChannel> Gone = new List<StickChannel>();
            /// <summary>driver changes made, steps that met the trouble, looks at the running programs</summary>
            public int Changes, Tries, Asked;
            /// <summary>called in the middle of a change</summary>
            public Action Slow;

            public List<StickChannel> Away() { return Gone.ConvertAll(Copy); }
            public void Forget(StickChannel c, Action<string> log) { Gone.RemoveAll(g => g.InstanceId == c.InstanceId); }
            public DjiNow Dji() { Asked++; return new DjiNow { Work = Programs, Title = "DJI Assistant 2", Files = { "DJIBrowser.exe" } }; }
            public bool Quiet() { return !Installing; }

            private void Hit(StickChannel c)
            {
                if (Stay.Running) throw new Exception("a driver change while the service runs");
                if (Slow != null) Slow();
                if (c.InstanceId != At) { Changes++; return; }
                Tries++;
                if (Unforeseen) throw new InvalidOperationException("nobody expected this");
                StickChannel real = Tree.Single(t => t.InstanceId == c.InstanceId);
                if (Trouble == Outcome.FailedLeft) { real.Service = ""; real.Inf = ""; real.Guids.Clear(); }
                if (Trouble == Outcome.Unplugged) Tree.RemoveAll(t => t.ParentId == c.ParentId);
                throw new WorkError(Trouble, "0xE0000219", "pretended") { Changed = Trouble == Outcome.FailedLeft || Trouble == Outcome.Restart || AfterTheChange, Set = AfterTheChange };
            }

            public List<StickChannel> Present() { return Tree.ConvertAll(Copy); }
            public bool IsPresent(string id) { return Tree.Exists(c => c.InstanceId == id); }
            public void CheckWindowsDriver(Action<string> log) { }

            public void Bind(StickChannel c, Action<string> log)
            {
                Hit(c);
                Set(Tree.Single(t => t.InstanceId == c.InstanceId));
            }

            public StickChannel GiveBack(StickChannel c, Action<string> log)
            {
                Hit(c);
                StickChannel t = Tree.SingleOrDefault(x => x.InstanceId == c.InstanceId);
                if (t == null) return null;
                t.Service = "libusb0_dji"; t.Inf = "oem131.inf"; t.Guids.Clear();
                return Copy(t);
            }

            public AskResult Ask(string id, int ms, Action<string> log)
            {
                return Talks.Contains(id) ? new AskResult { State = Reply.Answered, Sticks = new[] { 1024, 1024, 1024, 1024, 1024, 1024 } } : new AskResult { State = Reply.Silent };
            }
        }

        private static void Quiet(string line) { }

        /// <summary>The words of the window for a result, after its way through the pipe.</summary>
        private static string Words(MainWindow w, Pretend p, Result r, bool undo)
        {
            var s = new Snapshot();
            foreach (var g in p.Tree.GroupBy(c => c.ParentId)) s.Controllers.Add(new Controller { Product = 0x1020, InstanceId = g.Key, Channels = g.ToList() });
            w.Preview(s, LaunchResult.Parse(LaunchResult.Line(r)), undo);
            return One(w, "words").Text;
        }

        /// <summary>The ending of a job that changed one channel and then met this trouble at the next.</summary>
        private static void Stops(bool undo, Outcome trouble, bool unforeseen = false)
        {
            string at = (undo ? "Undo, " : "Setup, ") + trouble + (unforeseen ? " (unforeseen)" : "");
            var p = new Pretend(undo, "C5", "C5") { At = "C5/1", Trouble = trouble, Unforeseen = unforeseen };
            Result r = undo ? Back(p) : Set(p);
            foreach (string lang in Texts.Languages)
            {
                Texts.Use(lang);
                using (var w = new MainWindow(new Log(false), false))
                {
                    string words = Words(w, p, r, undo);
                    foreach (T no in new[] { T.Busy, T.Failed, T.FailedLeft, T.Unplugged, T.Restart })
                        Is(words == Texts.Get(no, r.Code), false, at + " " + lang + ": says \"" + words + "\", as if no channel had been changed");
                    Is(words.Contains(Texts.Get(undo ? T.UndoPart : T.SetupPart, 1, 2)), true, at + " " + lang + ": says what was changed and what was not");
                    if (trouble != Outcome.Restart) Is(words.Contains(Texts.Get(T.Undo)), true, at + " " + lang + ": names Undo");
                    if (trouble != Outcome.Restart && !undo) Is(words.Contains(Texts.Get(T.Again)), true, at + " " + lang + ": names \"Try again\"");
                }
            }
            Texts.Use("en");
            Is(Result.Word(r.Outcome), "partly", at + ": outcome");
            Is(r.Changed, true, at + ": changed");
            Is(r.ExitCode, 4, at + ": exit code");
            Is(r.Part.Why, trouble, at + ": reason");
            Is(r.Part.ToJson().ToString(), "{\"done\":1,\"of\":2,\"stoppedBy\":\"" + Result.Word(trouble) + "\",\"usable\":false}", at + ": JSON");
        }

        public static void Setup_that_stops_at_the_second_channel_busy() { Stops(false, Outcome.Busy); }
        public static void Setup_that_stops_at_the_second_channel_failed() { Stops(false, Outcome.Failed); }
        public static void Setup_that_stops_at_the_second_channel_failed_and_left() { Stops(false, Outcome.FailedLeft); }
        public static void Setup_that_stops_at_the_second_channel_unplugged() { Stops(false, Outcome.Unplugged); }
        public static void Setup_that_stops_at_the_second_channel_restart() { Stops(false, Outcome.Restart); }
        public static void Setup_that_stops_at_the_second_channel_unforeseen() { Stops(false, Outcome.FailedLeft, true); }
        public static void Undo_that_stops_at_the_second_channel_busy() { Stops(true, Outcome.Busy); }
        public static void Undo_that_stops_at_the_second_channel_failed() { Stops(true, Outcome.Failed); }
        public static void Undo_that_stops_at_the_second_channel_unplugged() { Stops(true, Outcome.Unplugged); }
        public static void Undo_that_stops_at_the_second_channel_restart() { Stops(true, Outcome.Restart); }

        /// <summary>The first channel stops the job: nothing was changed, and the plain ending is the right one.</summary>
        public static void A_job_that_stops_at_the_first_channel_changed_nothing()
        {
            foreach (bool undo in new[] { false, true })
                foreach (Outcome t in new[] { Outcome.Busy, Outcome.Failed, Outcome.Unplugged })
                {
                    var p = new Pretend(undo, "C5", "C5") { At = "C5/0", Trouble = t };
                    Result r = undo ? Back(p) : Set(p);
                    Is(r.Outcome, t, undo + " " + t);
                    Is(r.Changed, false, undo + " " + t + ": changed");
                    Is(r.ExitCode, 4, undo + " " + t + ": exit code");
                }
            // one channel alone, and the driver from before is not back, or a restart is needed: that is a change
            foreach (Outcome t in new[] { Outcome.FailedLeft, Outcome.Restart })
            {
                Result r = Set(new Pretend(false, "RC2") { At = "RC2/0", Trouble = t });
                Is(r.Outcome, t, "one channel " + t);
                Is(r.Changed, true, "one channel " + t + ": changed");
            }
        }

        /// <summary>Pressed again while the second channel is still in use: this press changed nothing, the controller is still half set up.</summary>
        public static void Pressed_again_it_goes_on_where_it_stopped()
        {
            var p = new Pretend(false, "C5", "C5") { At = "C5/1", Trouble = Outcome.Busy };
            p.Talks.Add("C5/0"); p.Talks.Add("C5/1");
            Set(p);
            Result again = Set(p);
            Is(again.Outcome, Outcome.Partly, "still in use");
            Is(again.Changed, false, "this press changed nothing");
            p.At = null;
            Result free = Set(p);
            Is(free.Outcome, Outcome.Done, "free again");
            Is(free.Changed, true, "the second channel was set");
            Is(p.Tree.TrueForAll(c => c.Ready), true, "both are ready");
            p.At = "C5/1";
            Is(Back(p).Outcome, Outcome.Busy, "Undo stops");
            p.At = null;
            Is(Back(p).Outcome, Outcome.Undone, "Undo goes on");
            Is(p.Tree.TrueForAll(c => c.Service == "libusb0_dji"), true, "both are back");
        }

        /// <summary>The page tries every stick channel, so one that answers is enough; it is said only when it is true of every controller.</summary>
        public static void One_channel_that_answers_is_enough_to_fly()
        {
            foreach (bool talks in new[] { true, false })
            {
                var p = new Pretend(false, "C5", "C5") { At = "C5/1", Trouble = Outcome.Busy };
                if (talks) p.Talks.Add("C5/0");
                Result r = Set(p);
                Is(r.Answered, talks, "answered");
                Is(r.Part.Usable, talks, "one can fly");
                using (var w = new MainWindow(new Log(false), false)) Is(Words(w, p, r, false).Contains(Texts.Get(T.PartUsable)), talks, "and it is said");
            }
            var two = new Pretend(false, "A", "B") { At = "B/0", Trouble = Outcome.Busy };
            two.Talks.Add("A/0");
            Result s = Set(two);
            Is(s.Outcome, Outcome.Partly, "two controllers");
            Is(s.Answered, true, "one of them answers");
            Is(s.Part.Usable, false, "but not every one");
        }

        public static void Unplugged_after_the_last_change_is_no_half_job()
        {
            var p = new Pretend(false, "C5", "C5") { At = "C5/1", Trouble = Outcome.Unplugged, AfterTheChange = true };
            Result r = Set(p);
            Is(r.Outcome, Outcome.Unplugged, "setup"); Is(r.Changed, true, "setup: changed"); Is(r.ExitCode, 4, "setup: exit code");
            var gone = new Pretend(true, "C5", "C5");
            var u = new Leaves(gone);
            Result b = Work.Undo(u, new PretendStay(), null, Quiet);
            Is(b.Outcome, Outcome.Unplugged, "undo"); Is(b.Changed, true, "undo: changed"); Is(b.ExitCode, 4, "undo: exit code");
            using (var w = new MainWindow(new Log(false), false)) Is(Words(w, gone, b, true), Texts.Get(T.UndoUnplugged), "undo: the words");
        }

        /// <summary>A controller that leaves right after Undo removed the first entry.</summary>
        private sealed class Leaves : IDevices
        {
            private readonly Pretend p;
            public Leaves(Pretend p) { this.p = p; }
            public List<StickChannel> Present() { return p.Present(); }
            public bool IsPresent(string id) { return p.IsPresent(id); }
            public void CheckWindowsDriver(Action<string> log) { }
            public void Bind(StickChannel c, Action<string> log) { p.Bind(c, log); }
            public StickChannel GiveBack(StickChannel c, Action<string> log) { p.Tree.Clear(); return null; }
            public AskResult Ask(string id, int ms, Action<string> log) { return p.Ask(id, ms, log); }
            public List<StickChannel> Away() { return p.Away(); }
            public void Forget(StickChannel c, Action<string> log) { }
            public DjiNow Dji() { return p.Dji(); }
            public bool Quiet() { return true; }
        }

        public static void The_result_goes_through_the_pipe()
        {
            var r = new Result { Outcome = Outcome.Partly, Code = "a|b", Part = new Part { Undo = true, Why = Outcome.Restart, Done = 2, Of = 3, Usable = true } };
            LaunchResult l = LaunchResult.Parse(LaunchResult.Line(r));
            Is(l.Outcome, Outcome.Partly, "outcome"); Is(l.Code, "a b", "code");
            Is(l.Part.Undo && l.Part.Usable && l.Part.Why == Outcome.Restart && l.Part.Done == 2 && l.Part.Of == 3, true, "how far it came");
            Is(LaunchResult.Parse(LaunchResult.Line(new Result { Outcome = Outcome.Undone, DriverAfter = "libusb0" })).DriverAfter, "libusb0", "driver");
            foreach (string bad in new[] { "", "0", "0||", "99|||", "x|||", "16|||", "16|||1,2,3", "16|||1,99,1,2,0", "0|||1,2,3,4,1", "0||||" }) Is(LaunchResult.Parse(bad), null, "refused '" + bad + "'");
        }

        private static System.Windows.Forms.Control One(System.Windows.Forms.Control root, string name)
        {
            return root.Controls.Find(name, true).Single();
        }

        public static void The_structures_have_the_sizes_Windows_expects_on_x64()
        {
            Is(IntPtr.Size, 8, "x64");
            Is(Marshal.SizeOf(typeof(Native.SP_DEVINFO_DATA)), 32, "SP_DEVINFO_DATA");
            Is(Marshal.SizeOf(typeof(Native.SP_DRVINFO_DATA)), 1568, "SP_DRVINFO_DATA_W");
            Is(Marshal.SizeOf(typeof(Native.SP_DEVINSTALL_PARAMS)), 584, "SP_DEVINSTALL_PARAMS_W");
            Is(Marshal.SizeOf(typeof(Native.SHELLEXECUTEINFO)), 112, "SHELLEXECUTEINFOW");
            Is(Marshal.SizeOf(typeof(Native.USB_INTERFACE_DESCRIPTOR)), 9, "USB_INTERFACE_DESCRIPTOR");
            Is(Marshal.SizeOf(typeof(Native.WINUSB_PIPE_INFORMATION)), 12, "WINUSB_PIPE_INFORMATION");
        }
    }
}
