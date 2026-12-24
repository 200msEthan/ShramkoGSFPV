// Whose turn it is with the controller. The stick channel has one driver at a time, so DJI's programs and the simulator take
// turns: while a DJI program is open the channel is DJI's, otherwise it has Windows' own driver. This file decides, the
// service (Service.cs) calls it again and again, and Driver.cs does the two changes. Nobody is ever pushed: a channel that a
// program has open refuses the change, and then this waits and looks again. No Windows call in here, so test/ runs all of it.

using System;
using System.Collections.Generic;

namespace Shramko.ControllerSetup
{
    /// <summary>Is DJI at work? Background: no DJI program is open, but a part of one that has no window still runs.</summary>
    internal enum AtWork { No, Background, Yes }

    /// <summary>DJI's programs now: at work or not, their name for the person, the names of their files.</summary>
    internal sealed class DjiNow
    {
        public AtWork Work;
        public string Title = "";
        public List<string> Files = new List<string>();

        public Json ToJson() { return new Json().Add("work", Work.ToString().ToLowerInvariant()).Add("program", Title).Add("files", Files); }
    }

    internal sealed class Turns
    {
        /// <summary>the pause between two looks while a controller is connected (chosen)</summary>
        public const int LookMs = 500;
        /// <summary>a channel is taken back this long after the last DJI program was missed: one that starts a second one leaves a gap (estimate)</summary>
        public const int AfterCloseMs = 2000;
        /// <summary>a controller that has just come is left to Windows for this long (estimate)</summary>
        public const int ArrivedMs = 1000;
        /// <summary>
        /// A controller that comes back while only a background part of a DJI program runs stays DJI's for this long: an update
        /// restarts the controller, and its program may need a moment to open it again (estimate).
        /// </summary>
        public const int BackgroundQuietMs = 30000;
        /// <summary>this many changes to DJI within the time, and the channel stays DJI's until it is over (chosen)</summary>
        public const int FlipsMax = 6, FlipsMs = 60000;
        /// <summary>a channel that was just changed is left alone for so long, unless a DJI program starts or ends (chosen)</summary>
        private const int DoneMs = 5000;
        /// <summary>the pauses after a refusal or an error, each longer than the one before (chosen)</summary>
        private static readonly int[] HeldMs = { 1000, 2000, 5000, 10000 }, ErrorMs = { 5000, 15000, 60000, 300000 };
        /// <summary>DJI waits: a refusal is asked again after a second; an error soon too</summary>
        private static readonly int[] HandHeldMs = { 1000 }, HandErrorMs = { 1000, 2000, 5000, 10000, 30000 };

        private sealed class Seen
        {
            public long Since, NextTry = long.MinValue;
            public int Fails;
            public string Said;
        }

        private readonly IDevices w;
        private readonly Func<long> clock;
        private readonly Action<string> log;
        private readonly Dictionary<string, Seen> seen = new Dictionary<string, Seen>(StringComparer.OrdinalIgnoreCase);
        private readonly Queue<long> flips = new Queue<long>();
        private long lastWork = long.MinValue;
        private AtWork before = AtWork.No;
        private bool resting;

        public Turns(IDevices devices, Func<long> clock, Action<string> log) { w = devices; this.clock = clock; this.log = log; }

        /// <summary>A controller has come or gone since the last look (Windows' own message; a quick restart may fall between two looks).</summary>
        public void DeviceEvent() { foreach (Seen s in seen.Values) s.Since = clock(); }

        /// <summary>One look and what follows from it. True: a controller is connected, look again soon.</summary>
        public bool Look()
        {
            List<StickChannel> here = w.Present();
            foreach (string id in new List<string>(seen.Keys)) if (!here.Exists(c => Same(c.InstanceId, id))) seen.Remove(id);
            if (here.Count == 0) return false;
            DjiNow dji = w.Dji();
            // from the look that misses it: the look before may be seconds old, a channel in use lets a change wait that long
            if (dji.Work == AtWork.Yes || before == AtWork.Yes) lastWork = clock();
            if (dji.Work != before)
            {
                log("DJI: " + (dji.Work == AtWork.Yes ? "open: " : dji.Work == AtWork.Background ? "closed, still running: " : "closed") + string.Join(", ", dji.Files));
                before = dji.Work;
                foreach (Seen s in seen.Values) { s.Fails = 0; s.NextTry = long.MinValue; s.Said = null; }
            }
            foreach (StickChannel c in here)
            {
                Seen s;
                if (!seen.TryGetValue(c.InstanceId, out s))
                {
                    seen.Add(c.InstanceId, s = new Seen { Since = clock() });
                    log(Mask.Text(c.InstanceId) + ": here, " + Driver.Describe(c));
                }
                if (clock() < s.NextTry) continue;
                if (dji.Work == AtWork.Yes) { if (c.Ours) Hand(c, s); }
                else if (MayTake(c, s, dji.Work)) Take(c, s);
            }
            return true;
        }

        /// <summary>To DJI: exactly what Undo does with the channel. Windows then chooses DJI's driver.</summary>
        private void Hand(StickChannel c, Seen s)
        {
            Try(c, s, "to DJI", HandHeldMs, HandErrorMs, () =>
            {
                StickChannel now = w.GiveBack(c, log);
                if (now != null && now.Ours) throw new WorkError(Outcome.Failed, "still WinUSB", "Windows put its own driver back");
                flips.Enqueue(clock());
            });
        }

        /// <summary>Back to the simulator. A Bind that fails gives the channel back to Windows itself, so it ends as DJI's.</summary>
        private void Take(StickChannel c, Seen s)
        {
            Try(c, s, "to the simulator", HeldMs, ErrorMs, () => w.Bind(c, log));
        }

        private void Try(StickChannel c, Seen s, string what, int[] held, int[] error, Action step)
        {
            long at = clock();
            try
            {
                step();
                s.Fails = 0;
                s.Said = null;
                s.NextTry = clock() + DoneMs;
                log("interface " + c.Number + " " + what + ": done in " + (clock() - at) + " ms");
            }
            catch (Exception e)
            {
                WorkError known = e as WorkError;
                int[] pause = known != null && known.Outcome == Outcome.Busy ? held : error;
                s.NextTry = clock() + pause[Math.Min(s.Fails++, pause.Length - 1)];
                string say = "interface " + c.Number + " " + what + ": " + (known != null && known.Outcome == Outcome.Busy ? "a program has it open, waiting" : e.GetType().Name + " " + e.Message);
                if (say != s.Said) log(say); // the same words again and again would fill the log
                s.Said = say;
            }
        }

        private bool MayTake(StickChannel c, Seen s, AtWork work)
        {
            if (c.Ready || !Takeable(c)) return false;
            long now = clock();
            if (lastWork != long.MinValue && now - lastWork < AfterCloseMs) return false;
            if (now - s.Since < (work == AtWork.Background ? BackgroundQuietMs : ArrivedMs)) return false;
            while (flips.Count > 0 && now - flips.Peek() > FlipsMs) flips.Dequeue();
            if (flips.Count >= FlipsMax)
            {
                if (!resting) log("too many changes in a minute: the channel stays DJI's for now");
                resting = true;
                return false;
            }
            resting = false;
            return w.Quiet();
        }

        /// <summary>
        /// Only a channel without a driver, with DJI's, or with Windows' own that is not complete. A driver that another program
        /// chose, and a channel the person switched off in Device Manager (problem 22), are nobody's business here.
        /// </summary>
        public static bool Takeable(StickChannel c)
        {
            if (c.Problem == 22) return false;
            return c.Service.Length == 0 || c.Ours || IsDjiDriver(c);
        }

        /// <summary>DJI's drivers of this channel are libusb-win32's under names of their own: libusb0_device, libusb0_dji.</summary>
        public static bool IsDjiDriver(StickChannel c)
        {
            return c.Service.StartsWith("libusb0", StringComparison.OrdinalIgnoreCase) || DjiRule.NamesDji(c.Provider);
        }

        private static bool Same(string a, string b) { return string.Equals(a, b, StringComparison.OrdinalIgnoreCase); }
    }
}
