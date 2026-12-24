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
    internal static class SelfTest
    {
        /// <summary>folder for the pictures of the window (first argument), or null</summary>
        private static string pictures;

        [STAThread]
        private static int Main(string[] args)
        {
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
            foreach (string bad in new[] { "--setup", "--undo", "--setup --undo --quiet", "--force", "--device", "--setup --quiet --product 0020", "--worker setup", "--worker setup --pipe other",
                "--worker both --pipe ShramkoControllerSetup-0123456789abcdef0123456789abcdef", "--device x", "status" })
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
                    int n = Regex.Matches(s, @"\{0\}").Count;
                    if (holes < 0) holes = n;
                    Is(n, holes, t + " " + Texts.Languages[l] + " places to fill in");
                    if (l == 3 && t != T.Title) Is(Regex.IsMatch(s, "[\u0400-\u04FF]") || s.Trim() == "{0}", true, t + " is Russian");
                    if (l > 0 && t != T.Title) Is(s == Texts.In(t, 0), false, t + " " + Texts.Languages[l] + " is translated");
                    Is(Regex.IsMatch(s, "bridge|WebUSB|WinUSB|GUID|claim", RegexOptions.IgnoreCase), false, t + " has no jargon");
                }
            }
        }

        // ---- the window ---------------------------------------------------------------------------------------------------------------

        private static Snapshot Connected(string service, string inf, bool ready, int controllers = 1)
        {
            var s = new Snapshot();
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
                ready = Connected("WINUSB", "winusb.inf", true), two = Connected("", "", false, 2);
            foreach (string lang in Texts.Languages)
            {
                Texts.Use(lang);
                using (var w = new MainWindow(new Log(false), false))
                {
                    w.StartPosition = System.Windows.Forms.FormStartPosition.Manual;
                    w.Location = new System.Drawing.Point(-20000, -20000);
                    w.ShowInTaskbar = false;
                    w.Show();
                    Action<string, Snapshot, Outcome?, bool, bool> look = (name, s, end, button, undo) =>
                    {
                        w.Preview(s, end, "0xE0000219", end == Outcome.Undone && s == dji ? "libusb0_dji" : "");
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
                }
            }
            Texts.Use("en");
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
