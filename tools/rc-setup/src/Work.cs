// The two jobs, from start to the words the person reads: Setup and Undo. Both need administrator rights and are the same
// for the window's button and for --quiet.

using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Threading;

namespace Shramko.ControllerSetup
{
    internal enum Outcome
    {
        /// <summary>set up, and the controller told its sticks</summary>
        Done,
        /// <summary>it was set up before; nothing was changed</summary>
        Already,
        /// <summary>set up, but no answer yet</summary>
        Silent,
        /// <summary>set up, and another program (the browser) took the channel before we could ask</summary>
        InUse,
        NoController,
        NotElevated,
        /// <summary>--device named something this program must not touch</summary>
        NotAllowed,
        Unplugged,
        /// <summary>another program has the channel open; nothing was changed</summary>
        Busy,
        Restart,
        NoInf,
        /// <summary>a Windows error; the channel has its previous driver again</summary>
        Failed,
        /// <summary>a Windows error, and the previous driver is not back</summary>
        FailedLeft,
        /// <summary>the job did not end in time (the window's word)</summary>
        Unfinished,
        Undone,
        NothingToUndo,
        /// <summary>several stick channels: some have the change, the job stopped at the next one (Result.Part)</summary>
        Partly,
        /// <summary>set up, and a DJI program has the controller now; the service gives it to the simulator afterwards</summary>
        WithDji,
        /// <summary>the part that stays could not be installed; nothing was changed</summary>
        StayFailed,
        /// <summary>Undo gave the controller back, but the part that stays could not be removed</summary>
        StayLeft,
        /// <summary>set up, and a hidden part of a DJI program still runs; the service waits for it</summary>
        WithHidden,
        /// <summary>the part that stays does not run any more, so everything was taken back: DJI's programs have the controller</summary>
        StayTakenBack
    }

    /// <summary>A job that stopped between two stick channels: how far it came and what stopped it.</summary>
    internal sealed class Part
    {
        /// <summary>Busy, Failed, FailedLeft, Unplugged or Restart: how it stands with the channel that stopped the job</summary>
        public Outcome Why;
        public bool Undo;
        /// <summary>channels that are done (set up, or for Undo taken back), of all that were to be done</summary>
        public int Done, Of;
        /// <summary>after Setup: every connected controller gives its sticks already (or the browser is reading them), so one can fly</summary>
        public bool Usable;

        public Json ToJson()
        {
            return new Json().Add("done", Done).Add("of", Of).Add("stoppedBy", Result.Word(Why)).Add("usable", Usable);
        }
    }

    internal sealed class Result
    {
        public Outcome Outcome;
        public string Code = "";
        public string Why = "";
        public bool Changed;
        public bool Answered;
        public int[] Sticks;
        /// <summary>after Undo: the driver Windows chose, empty for none</summary>
        public string DriverAfter = "";
        /// <summary>only with Outcome.Partly</summary>
        public Part Part;

        public int ExitCode
        {
            get
            {
                switch (Outcome)
                {
                    case Outcome.Done:
                    case Outcome.Already:
                    case Outcome.Silent:
                    case Outcome.InUse:
                    case Outcome.WithDji:
                    case Outcome.WithHidden:
                    case Outcome.Undone:
                    case Outcome.NothingToUndo: return 0;
                    case Outcome.NoController: return 2;
                    case Outcome.NotElevated: return 3;
                    default: return 4;
                }
            }
        }

        public static string Word(Outcome o)
        {
            switch (o)
            {
                case Outcome.NoController: return "no-controller";
                case Outcome.NotElevated: return "not-elevated";
                case Outcome.NotAllowed: return "not-allowed";
                case Outcome.InUse: return "in-use-by-browser";
                case Outcome.FailedLeft: return "failed-driver-not-back";
                case Outcome.NothingToUndo: return "nothing-to-undo";
                case Outcome.NoInf: return "no-winusb-inf";
                case Outcome.WithDji: return "with-dji";
                case Outcome.StayFailed: return "part-not-installed";
                case Outcome.StayLeft: return "part-not-removed";
                case Outcome.WithHidden: return "with-hidden-dji-part";
                case Outcome.StayTakenBack: return "part-failed-all-taken-back";
                default: return o.ToString().ToLowerInvariant();
            }
        }
    }

    /// <summary>
    /// A place for names that only administrators can make or open (Windows calls it a private namespace), so nobody else can
    /// hold this program's lock and keep Setup and Undo waiting.
    /// </summary>
    internal sealed class AdministratorsOnly : IDisposable
    {
        public const string Prefix = "ShramkoControllerSetup";
        private const int AlreadyExists = 183;
        private IntPtr boundary, place;

        public AdministratorsOnly() : this(new SecurityIdentifier(WellKnownSidType.BuiltinAdministratorsSid, null), Prefix, Prefix) { }

        /// <summary>
        /// who: whoever makes or opens the place must be this (the tests are no administrators); name: of the place, the same for
        /// every copy; prefix: what this process calls it
        /// </summary>
        internal AdministratorsOnly(SecurityIdentifier who, string name, string prefix)
        {
            var rights = new RawSecurityDescriptor("D:P(A;;GA;;;SY)(A;;GA;;;" + who.Value + ")");
            byte[] sd = new byte[rights.BinaryLength], sid = new byte[who.BinaryLength];
            rights.GetBinaryForm(sd, 0);
            who.GetBinaryForm(sid, 0);
            IntPtr p = Marshal.AllocHGlobal(sd.Length);
            try
            {
                Marshal.Copy(sd, 0, p, sd.Length);
                boundary = Native.CreateBoundaryDescriptorW(name, 0);
                if (boundary == IntPtr.Zero || !Native.AddSIDToBoundaryDescriptor(ref boundary, sid)) throw new Win32Exception(Marshal.GetLastWin32Error());
                var a = new Native.SECURITY_ATTRIBUTES { Size = Marshal.SizeOf(typeof(Native.SECURITY_ATTRIBUTES)), Descriptor = p };
                for (int i = 0; place == IntPtr.Zero; i++)
                {
                    place = Native.CreatePrivateNamespaceW(ref a, boundary, prefix);
                    if (place != IntPtr.Zero) break;
                    int e = Marshal.GetLastWin32Error();
                    if (e != AlreadyExists) throw new Win32Exception(e);
                    place = Native.OpenPrivateNamespaceW(boundary, prefix); // another copy made it, and may just be ending
                    if (place == IntPtr.Zero && i == 20) throw new Win32Exception(Marshal.GetLastWin32Error());
                    if (place == IntPtr.Zero) Thread.Sleep(50);
                }
            }
            catch { Dispose(); throw; }
            finally { Marshal.FreeHGlobal(p); }
        }

        public void Dispose()
        {
            if (place != IntPtr.Zero) Native.ClosePrivateNamespace(place, 0);
            if (boundary != IntPtr.Zero) Native.DeleteBoundaryDescriptor(boundary);
            place = boundary = IntPtr.Zero;
        }
    }

    internal static class Work
    {
        /// <summary>how long a controller that has just been set up may take to answer (estimate)</summary>
        private const int AnswerMs = 3000;
        /// <summary>the second stick channel of a controller whose first one answered (estimate)</summary>
        private const int SecondMs = 500;

        public static bool IsAdministrator()
        {
            using (WindowsIdentity me = WindowsIdentity.GetCurrent())
                return new WindowsPrincipal(me).IsInRole(WindowsBuiltInRole.Administrator);
        }

        /// <summary>the real devices and the real part that stays; the tests bring their own</summary>
        public static readonly IDevices Windows = new WindowsDevices();
        public static readonly IStay Part = new Stay();

        public static Result Run(bool undo, string device, Action<string> log)
        {
            try
            {
                if (!IsAdministrator()) return new Result { Outcome = Outcome.NotElevated, Why = "administrator rights are needed" };
                if (device != null)
                {
                    UsbId id = UsbId.Parse(device);
                    if (!AllowList.IsController(id) || id.Interface == null || (Pnp.IsPresent(device) && Pnp.ReadChannel(device) == null))
                        return new Result { Outcome = Outcome.NotAllowed, Why = "this program touches only the stick channel (FF.43.01) of the DJI controllers 2CA3:1021 and 2CA3:1020" };
                }
                bool first;
                using (new AdministratorsOnly())
                using (var one = new Mutex(true, AdministratorsOnly.Prefix + @"\Work", out first))
                {
                    if (!first && !Wait(one)) return new Result { Outcome = Outcome.Busy, Code = "second copy", Why = "another copy of this program is working" };
                    try { return undo ? Undo(Windows, Part, device, log) : Setup(Windows, Part, device, log); }
                    finally { one.ReleaseMutex(); }
                }
            }
            catch (WorkError e)
            {
                log("result: " + Result.Word(e.Outcome) + ", " + e.Message);
                return new Result { Outcome = e.Outcome, Code = e.Code, Why = e.Message, Changed = e.Changed };
            }
            catch (Exception e)
            {
                // the jobs answer for every error on a channel themselves (Stopped), so this one came before any change
                log("unexpected: " + e.GetType().Name + " " + Mask.Text(e.Message));
                return new Result { Outcome = Outcome.Failed, Code = e.GetType().Name, Why = Mask.Text(e.Message) };
            }
        }

        private static bool Wait(Mutex m)
        {
            try { return m.WaitOne(60000); }
            catch (AbandonedMutexException) { return true; }
        }

        private static List<StickChannel> Chosen(IDevices w, string device)
        {
            return w.Present().FindAll(s => device == null || string.Equals(device, s.InstanceId, StringComparison.OrdinalIgnoreCase));
        }

        /// <summary>
        /// The button: the part that stays (Stay.cs) and the driver on every stick channel. With --device only that channel, and the
        /// part is left as it is. While the driver is changed here the service stands still, so the two never work at once.
        /// </summary>
        internal static Result Setup(IDevices w, IStay stay, string device, Action<string> log)
        {
            List<StickChannel> all = Chosen(w, device);
            if (all.Count == 0) return new Result { Outcome = Outcome.NoController, Why = "no DJI controller with a stick channel is connected" };
            StayState part = stay.Read();
            bool install = device == null && !part.Good;
            DjiNow dji = w.Dji();
            // the button does not touch the channel either while a hidden part runs: it may be finishing an update. The service knows
            // when to ask for it (Turns.cs). With --device there is only the asking of now
            bool theirs = dji.Work == AtWork.Yes || (dji.Work == AtWork.Background && device == null && !all.TrueForAll(c => c.Ready));
            if (part.Good && theirs) return WithDji(dji, false, log);
            if (!install && all.TrueForAll(c => c.Ready)) return Channels(w, all, null, log);
            bool ours = all.Exists(c => c.Ours) || part.Installed; // it was set up before this press

            if (install)
            {
                w.CheckWindowsDriver(log); // before the first change
                try
                {
                    stay.Prepare(log); // until here an earlier part works on, whatever goes wrong
                    if (part.Installed) stay.Stop(log);
                    stay.Install(log);
                    stay.Start(log); // a service that cannot run is found out before the controller is touched
                }
                catch (Exception e) { return NoPart(w, stay, part, e, log); }
                if (theirs) return WithDji(dji, true, log); // the service takes it from here
            }
            if (install || part.Running) stay.Stop(log);
            string failed = null;
            Result r = Channels(w, all, () =>
            {
                try { if (install || part.Running) stay.Start(log); }
                catch (Exception e) { log("the service did not start again: " + e.Message); failed = e.Message; }
            }, log);
            bool touched = r.Changed;
            if (install && failed == null)
            {
                r.Changed = true;
                if (r.Outcome == Outcome.Already) r.Outcome = Outcome.Done; // the driver was there from version 1.0, the part is new
            }
            // DJI's background part has the channel open: the service waits for it, the person need not
            if (failed == null && r.Outcome == Outcome.Busy && dji.Work == AtWork.Background && (install || part.Good)) return WithDji(dji, install, log);
            if (failed != null) return AllBack(w, stay, ours, "service", failed, log);
            if (install && !part.Installed && !touched && Unchanged(r.Outcome) && !w.Present().Exists(c => c.Ours))
            {
                Result none = TakeAway(stay, log);
                if (none != null) return none;
                r.Changed = false;
            }
            return r;
        }

        /// <summary>endings after which "nothing was changed" is said</summary>
        private static bool Unchanged(Outcome o) { return o == Outcome.Busy || o == Outcome.Failed || o == Outcome.NoInf || o == Outcome.Unplugged; }

        private static Result Ended(Result r, Action<string> log)
        {
            log("result: " + Result.Word(r.Outcome) + (r.Why.Length > 0 ? ", " + r.Why : ""));
            return r;
        }

        private static Result WithDji(DjiNow dji, bool changed, Action<string> log)
        {
            bool open = dji.Work == AtWork.Yes;
            return Ended(new Result { Outcome = open ? Outcome.WithDji : Outcome.WithHidden, Changed = changed, Why = (open ? "a DJI program has the controller: " : "a hidden part of a DJI program still runs: ") + string.Join(", ", dji.Files) }, log);
        }

        /// <summary>
        /// The part does not run, and without it DJI's programs would not see a controller that has Windows' driver. So that driver
        /// goes too, everywhere, and what is left of the part. before: the controller was set up before this press.
        /// </summary>
        private static Result AllBack(IDevices w, IStay stay, bool before, string code, string why, Action<string> log)
        {
            Result back = GiveBackAll(w, w.Away(), null, log);
            if (back.Outcome != Outcome.Undone && !(back.Outcome == Outcome.Unplugged && back.Changed))
                return Ended(new Result { Outcome = Outcome.FailedLeft, Code = code, Why = why + "; taking the driver back: " + back.Why, Changed = true }, log);
            Result none = TakeAway(stay, log);
            if (none != null) return none;
            return Ended(new Result { Outcome = before ? Outcome.StayTakenBack : Outcome.StayFailed, Code = code, Why = why, Changed = before }, log);
        }

        /// <summary>
        /// The part could not be installed. The earlier one works on: in most cases it was not even stopped. When it does not start
        /// again, everything is taken back. When there was none, what is there of the new one goes.
        /// </summary>
        private static Result NoPart(IDevices w, IStay stay, StayState before, Exception e, Action<string> log)
        {
            log("the part that stays could not be installed: " + e.GetType().Name + " " + e.Message);
            string why = Mask.Text(e.Message);
            var r = new Result { Outcome = Outcome.StayFailed, Code = Code(e), Why = why };
            if (before.Installed)
            {
                try
                {
                    stay.Restore(log);
                    stay.Start(log); // it may run already
                    return Ended(r, log);
                }
                catch (Exception x)
                {
                    log("the earlier one did not start again: " + x.Message);
                    return AllBack(w, stay, true, r.Code, why, log);
                }
            }
            return TakeAway(stay, log) ?? Ended(r, log);
        }

        /// <summary>null when the part is gone</summary>
        private static Result TakeAway(IStay stay, Action<string> log)
        {
            try { stay.Remove(log); return null; }
            catch (Exception e) { return Ended(new Result { Outcome = Outcome.StayLeft, Code = Code(e), Why = Mask.Text(e.Message), Changed = true }, log); }
        }

        private static string Code(Exception e) { return e is WorkError ? ((WorkError)e).Code : e.GetType().Name; }

        /// <summary>The driver on every channel that needs it. then: called when the last driver change is over, before the sticks are asked for.</summary>
        private static Result Channels(IDevices w, List<StickChannel> all, Action then, Action<string> log)
        {
            bool changed = false;
            int done = all.FindAll(c => c.Ready).Count;
            foreach (StickChannel c in all)
            {
                log(Mask.Text(c.InstanceId) + ": " + Driver.Describe(c) + (c.Ready ? ", nothing to do" : ""));
                if (c.Ready) continue;
                try
                {
                    if (!changed) w.CheckWindowsDriver(log);
                    w.Bind(c, log);
                }
                catch (Exception e)
                {
                    if (then != null) then();
                    return Stopped(w, all, false, done, changed, e, log);
                }
                changed = true;
                done++;
            }
            if (then != null) then();
            Result r;
            try { r = Prove(w, all, log); }
            catch (Exception e) { r = new Result { Outcome = Outcome.Silent, Code = e.GetType().Name, Why = "the driver is set, asking the controller failed: " + Mask.Text(e.Message) }; }
            r.Changed = changed;
            if (!changed && (r.Outcome == Outcome.Done || r.Outcome == Outcome.InUse)) r.Outcome = Outcome.Already;
            log("result: " + Result.Word(r.Outcome));
            return r;
        }

        /// <summary>
        /// A job stopped at one channel. When other channels have the change (made now or in an earlier press), the ending of that
        /// one channel ("nothing was changed", "the same driver as before") would be false for the controller: then the ending is
        /// Partly, with the count and the reason. After Setup the finished channels are asked for the sticks: a controller with two
        /// channels tells them on either, and the page tries both, so one that answers is enough to fly.
        /// </summary>
        private static Result Stopped(IDevices w, List<StickChannel> all, bool undo, int done, bool changed, Exception any, Action<string> log)
        {
            WorkError e = any as WorkError ?? new WorkError(Outcome.FailedLeft, any.GetType().Name, any.GetType().Name + " " + Mask.Text(any.Message)) { Changed = true };
            var r = new Result { Outcome = e.Outcome, Code = e.Code, Why = e.Message, Changed = changed || e.Changed };
            if (e.Set) done++;
            bool known = e.Outcome == Outcome.Busy || e.Outcome == Outcome.Failed || e.Outcome == Outcome.FailedLeft || e.Outcome == Outcome.Unplugged || e.Outcome == Outcome.Restart;
            if (done > 0 && done < all.Count && (changed || known))
            {
                r.Outcome = Outcome.Partly;
                r.Part = new Part { Undo = undo, Why = known ? e.Outcome : Outcome.Failed, Done = done, Of = all.Count };
                r.Why = done + " of " + all.Count + " stick channels done, then: " + e.Message;
                if (!undo)
                {
                    try
                    {
                        List<StickChannel> set = w.Present().FindAll(c => c.Ready && all.Exists(a => a.InstanceId == c.InstanceId));
                        Result p = Prove(w, set, log);
                        r.Answered = p.Answered;
                        r.Sticks = p.Sticks;
                        r.Part.Usable = (p.Outcome == Outcome.Done || p.Outcome == Outcome.InUse) && all.TrueForAll(a => set.Exists(c => c.ParentId == a.ParentId));
                    }
                    catch (Exception x) { log("asking for the sticks failed: " + x.GetType().Name + " " + Mask.Text(x.Message)); }
                }
            }
            log("result: " + Result.Word(r.Outcome) + ", " + r.Why);
            return r;
        }

        /// <summary>
        /// Asks every controller for its sticks. Good is an answer on one of its channels (a controller with two uses one of them), or
        /// a channel the browser holds already.
        /// </summary>
        public static Result Prove(IDevices w, List<StickChannel> all, Action<string> log)
        {
            var r = new Result { Outcome = Outcome.Done };
            var byController = new Dictionary<string, List<StickChannel>>(StringComparer.OrdinalIgnoreCase);
            foreach (StickChannel c in all)
            {
                List<StickChannel> list;
                if (!byController.TryGetValue(c.ParentId, out list)) byController.Add(c.ParentId, list = new List<StickChannel>());
                list.Add(c);
            }
            foreach (List<StickChannel> one in byController.Values)
            {
                bool answered = false, inUse = false, gone = false;
                foreach (StickChannel c in one)
                {
                    AskResult a = w.Ask(c.InstanceId, answered ? SecondMs : AnswerMs, log);
                    if (a.State == Reply.Answered) { answered = true; r.Sticks = r.Sticks ?? a.Sticks; }
                    else if (a.State == Reply.InUse) inUse = true;
                    else if (!w.IsPresent(c.InstanceId)) gone = true;
                }
                if (answered) r.Answered = true;
                else if (inUse) { if (r.Outcome == Outcome.Done) r.Outcome = Outcome.InUse; }
                else if (gone) r.Outcome = Outcome.Unplugged;
                else if (r.Outcome != Outcome.Unplugged) r.Outcome = Outcome.Silent;
            }
            if (r.Outcome == Outcome.InUse && r.Answered) r.Outcome = Outcome.Done;
            if (r.Outcome == Outcome.Silent) r.Why = "the driver is set, the controller does not answer yet";
            if (r.Outcome == Outcome.Unplugged) r.Why = "the controller was unplugged";
            return r;
        }

        /// <summary>
        /// Everything back: the driver of every connected controller, the driver choice Windows keeps for those that are not
        /// connected, and the part that stays. When one channel cannot be given back, the part stays and runs again: a controller
        /// with this program's driver and without the service would be lost to DJI's programs. With --device only that channel.
        /// </summary>
        internal static Result Undo(IDevices w, IStay stay, string device, Action<string> log)
        {
            StayState part = device == null ? stay.Read() : new StayState();
            List<StickChannel> away = device == null ? w.Away() : new List<StickChannel>(), all = Chosen(w, device);
            if (!part.Installed && away.Count == 0)
            {
                if (all.Count == 0) return new Result { Outcome = Outcome.NoController, Why = "no DJI controller with a stick channel is connected" };
                if (!all.Exists(c => c.Ours)) return new Result { Outcome = Outcome.NothingToUndo, Why = "this program's change is not on the controller" };
            }
            if (part.Installed) stay.Stop(log); // it changes nothing on the way: a turn under way goes to its end
            Result r = GiveBackAll(w, away, device, log);
            bool all_back = r.Outcome == Outcome.Undone || (r.Outcome == Outcome.Unplugged && r.Changed);
            if (!part.Installed) return r;
            if (all_back) return TakeAway(stay, log) ?? r;
            if (part.Running)
            {
                stay.Start(log);
                // the service sets again what this Undo gave back, so nothing is "partly" taken back in the end
                if (r.Outcome == Outcome.Partly) { r.Outcome = r.Part.Why == Outcome.FailedLeft ? Outcome.Failed : r.Part.Why; r.Part = null; r.Changed = false; }
            }
            return r;
        }

        private static Result GiveBackAll(IDevices w, List<StickChannel> away, string device, Action<string> log)
        {
            List<StickChannel> ours = Chosen(w, device).FindAll(c => c.Ours);
            var r = new Result { Outcome = Outcome.Undone };
            int done = 0;
            foreach (StickChannel c in ours)
            {
                log(Mask.Text(c.InstanceId) + ": " + Driver.Describe(c));
                StickChannel now;
                try
                {
                    now = w.GiveBack(c, log);
                    if (now != null && now.Ours && now.Ready) throw new WorkError(Outcome.Failed, "still WinUSB", "Windows put the same driver back");
                }
                catch (Exception e) { return Stopped(w, ours, true, done, done > 0, e, log); }
                done++;
                r.Changed = true;
                // the controller has left, but the entry is removed all the same: Windows chooses anew at the next plug-in
                if (now == null) { r.Outcome = Outcome.Unplugged; r.Why = "the controller was unplugged"; continue; }
                if (now.Service.Length > 0) r.DriverAfter = now.Service;
            }
            foreach (StickChannel c in away)
            {
                log("not connected: " + Mask.Text(c.InstanceId) + ", " + Driver.Describe(c));
                try { w.Forget(c, log); r.Changed = true; }
                catch (Exception e) { return Ended(new Result { Outcome = Outcome.Failed, Code = Code(e), Why = Mask.Text(e.Message), Changed = r.Changed }, log); }
            }
            log("result: " + Result.Word(r.Outcome) + ", driver now: " + (r.DriverAfter.Length == 0 ? "none" : r.DriverAfter));
            return r;
        }
    }
}
