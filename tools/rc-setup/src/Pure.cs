// The decisions of the program that need no Windows call: which devices it may touch, which entry of winusb.inf it takes,
// what a state means, how serial numbers are hidden, how the JSON is written. Tested by test/ on any computer.

using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace Shramko.ControllerSetup
{
    /// <summary>Vendor, product and interface number out of a Windows instance id (USB\VID_2CA3&amp;PID_1021&amp;MI_00\...).</summary>
    internal sealed class UsbId
    {
        private static readonly Regex Shape = new Regex(
            @"^USB\\VID_([0-9A-F]{4})&PID_([0-9A-F]{4})(?:&MI_([0-9A-F]{2}))?\\([^\\]+)$",
            RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

        public int Vendor { get; private set; }
        public int Product { get; private set; }
        /// <summary>null for the whole device</summary>
        public int? Interface { get; private set; }

        /// <summary>null unless the whole text has exactly this shape: nothing is guessed from a part of it.</summary>
        public static UsbId Parse(string instanceId)
        {
            Match m = Shape.Match(instanceId ?? "");
            if (!m.Success) return null;
            return new UsbId
            {
                Vendor = Hex(m.Groups[1].Value),
                Product = Hex(m.Groups[2].Value),
                Interface = m.Groups[3].Success ? Hex(m.Groups[3].Value) : (int?)null
            };
        }

        private static int Hex(string s)
        {
            return int.Parse(s, NumberStyles.HexNumber, CultureInfo.InvariantCulture);
        }
    }

    /// <summary>What the program may touch. Everything else on the computer is refused, whoever asks.</summary>
    internal static class AllowList
    {
        public const int Vendor = 0x2CA3;
        /// <summary>1021: DJI RC 2. 1020: the DJI controller that calls itself "C5". Never 0020 (drones and goggles).</summary>
        private static readonly int[] Products = { 0x1021, 0x1020 };
        /// <summary>the stick channel: a vendor interface FF.43.01, as Windows writes it into the compatible ids</summary>
        public const string StickChannelId = @"USB\Class_FF&SubClass_43&Prot_01";

        public static bool IsController(UsbId id)
        {
            return id != null && id.Vendor == Vendor && Array.IndexOf(Products, id.Product) >= 0;
        }

        /// <summary>Only one interface of an allowed controller, and only of the stick channel's class.</summary>
        public static bool IsStickChannel(string instanceId, IEnumerable<string> compatibleIds)
        {
            UsbId id = UsbId.Parse(instanceId);
            if (!IsController(id) || id.Interface == null || compatibleIds == null) return false;
            foreach (string c in compatibleIds)
                if (string.Equals(c, StickChannelId, StringComparison.OrdinalIgnoreCase)) return true;
            return false;
        }

        /// <summary>The name to show. 1021 is also used by a controller with two stick channels, so only one channel is an RC 2.</summary>
        public static string ControllerName(int product, int stickChannels)
        {
            return product == 0x1021 && stickChannels == 1 ? "DJI RC 2" : null;
        }
    }

    /// <summary>One driver entry of winusb.inf. The description is translated by Windows, the other two never are.</summary>
    internal sealed class InfEntry
    {
        public string Description;
        public string Section;
        public string HardwareId;
    }

    internal static class InfChoice
    {
        public const string Section = "WINUSB";
        public const string HardwareId = @"USB\MS_COMP_WINUSB";

        /// <summary>
        /// Index of Windows' plain WinUSB entry, or -1. Matched by section and hardware id; when a Windows version changes one
        /// of the two, the other alone is enough. The other entry of that file (Android's ADB) matches neither.
        /// </summary>
        public static int Pick(IList<InfEntry> entries)
        {
            int one = -1;
            for (int i = 0; i < entries.Count; i++)
            {
                bool s = Same(entries[i].Section, Section), h = Same(entries[i].HardwareId, HardwareId);
                if (s && h) return i;
                if ((s || h) && one < 0) one = i;
            }
            return one;
        }

        private static bool Same(string a, string b)
        {
            return string.Equals((a ?? "").Trim(), b, StringComparison.OrdinalIgnoreCase);
        }
    }

    /// <summary>What a stick channel's driver state means.</summary>
    internal static class Verdict
    {
        public const string Ready = "ready", NeedsSetup = "needs-setup", NoController = "no-controller";
        /// <summary>set up by version 1.0: the part that stays is missing (or older); a DJI program has the controller; the service is at it</summary>
        public const string OneMoreStep = "one-more-step", WithDji = "with-dji", ChangingOver = "changing-over";
        /// <summary>the DJI program's window is closed, a hidden part of it still runs: the service waits for it</summary>
        public const string WithHiddenPart = "with-hidden-dji-part";

        /// <summary>
        /// Ready: Windows' own USB driver runs on it and at least one interface id is registered, so a browser can open it. An id
        /// another program registered is as good as ours (a browser reads them all), so it is left alone.
        /// </summary>
        public static bool IsReady(string service, int problem, bool started, ICollection<string> guids)
        {
            return string.Equals(service, "WinUSB", StringComparison.OrdinalIgnoreCase) && problem == 0 && started
                && guids != null && guids.Count > 0;
        }

        /// <summary>
        /// Undo touches only what this program made: Windows' driver from winusb.inf, or our interface id. A driver another
        /// program put there (its own oemNN.inf) stays.
        /// </summary>
        public static bool IsOurs(string service, string inf, ICollection<string> guids, string ourGuid)
        {
            if (!string.Equals(service, "WinUSB", StringComparison.OrdinalIgnoreCase)) return false;
            if (string.Equals(inf, "winusb.inf", StringComparison.OrdinalIgnoreCase)) return true;
            if (guids == null) return false;
            foreach (string g in guids)
                if (string.Equals(g, ourGuid, StringComparison.OrdinalIgnoreCase)) return true;
            return false;
        }
    }

    /// <summary>Hides serial numbers and people's names before anything is shown or written.</summary>
    internal static class Mask
    {
        // USB\VID_2CA3&PID_1021\<serial>. A part Windows made itself always has a "&" in it and is no serial number.
        private static readonly Regex Instance = new Regex(
            @"(USB[\\#]VID_[0-9A-F]{4}&PID_[0-9A-F]{4}(?:&MI_[0-9A-F]{2})?[\\#])([^\\#&\s""]+)(?=$|[\\#\s""])",
            RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        // the product name of a DJI controller ends with "_SN:<serial>"
        private static readonly Regex Named = new Regex(@"(SN[:=])\s*[^\s"",;]+", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

        // a path in quotes, as Windows' and .NET's errors name a file: only the file's own name stays
        private static readonly Regex Quoted = new Regex(@"(['""])(?:[A-Z]:|\\)[^'""]*\\([^'""\\]*)\1", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        // anywhere else: the name of a person's folder, and Windows' number for a person
        private static readonly Regex Person = new Regex(@"(\\Users\\)(?:[^\\'""]+(?=\\)|[^\\'""\s]+)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        private static readonly Regex Sid = new Regex(@"\bS-1-5-21(?:-\d+)+", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

        /// <summary>For everything that is written down or shown to others: no serial number, no name of a person, no path to a person's files.</summary>
        public static string Text(string s)
        {
            if (string.IsNullOrEmpty(s)) return "";
            s = Named.Replace(Instance.Replace(s, "$1***"), "$1***");
            return Sid.Replace(Person.Replace(Quoted.Replace(s, "$1...\\$2$1"), "$1***"), "S-1-5-21-***");
        }
    }

    /// <summary>A small JSON writer: objects (ordered pairs), lists, text, numbers, true/false, null.</summary>
    internal sealed class Json
    {
        private readonly List<KeyValuePair<string, object>> pairs = new List<KeyValuePair<string, object>>();

        public Json Add(string name, object value)
        {
            pairs.Add(new KeyValuePair<string, object>(name, value));
            return this;
        }

        public override string ToString()
        {
            var b = new StringBuilder();
            Write(b, this);
            return b.ToString();
        }

        private static void Write(StringBuilder b, object v)
        {
            if (v == null) b.Append("null");
            else if (v is string s) Quote(b, s);
            else if (v is bool f) b.Append(f ? "true" : "false");
            else if (v is Json j)
            {
                b.Append('{');
                for (int i = 0; i < j.pairs.Count; i++)
                {
                    if (i > 0) b.Append(',');
                    Quote(b, j.pairs[i].Key);
                    b.Append(':');
                    Write(b, j.pairs[i].Value);
                }
                b.Append('}');
            }
            else if (v is System.Collections.IEnumerable list)
            {
                b.Append('[');
                bool first = true;
                foreach (object o in list)
                {
                    if (!first) b.Append(',');
                    first = false;
                    Write(b, o);
                }
                b.Append(']');
            }
            else b.Append(Convert.ToString(v, CultureInfo.InvariantCulture));
        }

        private static void Quote(StringBuilder b, string s)
        {
            b.Append('"');
            foreach (char c in s)
            {
                if (c == '"' || c == '\\') b.Append('\\').Append(c);
                else if (c < ' ' || c > '~') b.Append("\\u").Append(((int)c).ToString("x4", CultureInfo.InvariantCulture));
                else b.Append(c);
            }
            b.Append('"');
        }
    }

    /// <summary>What was asked on the command line.</summary>
    internal sealed class Options
    {
        public enum Kind { Window, Uninstall, Status, Setup, Undo, Worker, Service, Bad }

        public Kind Mode = Kind.Window;
        /// <summary>--device: only this stick channel (it must still pass the allow-list)</summary>
        public string Device;
        /// <summary>--lang: the window's language for this start</summary>
        public string Language;
        /// <summary>the worker's job and the name of the window's pipe</summary>
        public bool WorkerUndo;
        public string Pipe;
        public string Error;

        private static readonly Regex PipeName = new Regex(@"^ShramkoControllerSetup-[0-9a-f]{32}$", RegexOptions.CultureInvariant);

        public static Options Parse(string[] args)
        {
            var o = new Options();
            bool quiet = false;
            for (int i = 0; i < args.Length; i++)
            {
                switch (args[i])
                {
                    case "--status": if (!o.Take(Kind.Status)) return o; break;
                    case "--setup": if (!o.Take(Kind.Setup)) return o; break;
                    case "--undo": if (!o.Take(Kind.Undo)) return o; break;
                    case "--uninstall": if (!o.Take(Kind.Uninstall)) return o; break;
                    case "--service": if (args.Length != 1) return Fail("--service is started by Windows only"); o.Mode = Kind.Service; return o;
                    case "--quiet": quiet = true; break;
                    case "--device":
                    case "--lang":
                    case "--worker":
                    case "--pipe":
                        if (i + 1 >= args.Length) return Fail(args[i] + " needs a value");
                        string v = args[++i];
                        if (args[i - 1] == "--device") o.Device = v;
                        else if (args[i - 1] == "--lang") o.Language = v;
                        else if (args[i - 1] == "--pipe") o.Pipe = v;
                        else
                        {
                            if (!o.Take(Kind.Worker)) return o;
                            if (v != "setup" && v != "undo") return Fail("--worker is setup or undo");
                            o.WorkerUndo = v == "undo";
                        }
                        break;
                    default: return Fail("unknown argument " + args[i]);
                }
            }
            if ((o.Mode == Kind.Setup || o.Mode == Kind.Undo) && !quiet) return Fail("--setup and --undo need --quiet; without them the window opens");
            if (o.Mode == Kind.Worker && (o.Pipe == null || !PipeName.IsMatch(o.Pipe))) return Fail("--worker is started by the window only");
            if (o.Device != null && o.Mode != Kind.Status && o.Mode != Kind.Setup && o.Mode != Kind.Undo) return Fail("--device goes with --status, --setup or --undo");
            return o;
        }

        private bool Take(Kind k)
        {
            if (Mode == Kind.Window) { Mode = k; return true; }
            Mode = Kind.Bad;
            Error = "only one of --status, --setup, --undo, --uninstall";
            return false;
        }

        private static Options Fail(string why)
        {
            return new Options { Mode = Kind.Bad, Error = why };
        }
    }
}
