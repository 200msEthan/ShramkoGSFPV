// The two jobs, from start to the words the person reads: Setup and Undo. Both need administrator rights and are the same
// for the window's button and for --quiet.

using System;
using System.Collections.Generic;
using System.Diagnostics;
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
        NothingToUndo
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
                default: return o.ToString().ToLowerInvariant();
            }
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
                using (var one = new Mutex(true, @"Global\ShramkoControllerSetup.Work", out first))
                {
                    if (!first && !Wait(one)) return new Result { Outcome = Outcome.Busy, Code = "second copy", Why = "another copy of this program is working" };
                    try { return undo ? Undo(device, log) : Setup(device, log); }
                    finally { one.ReleaseMutex(); }
                }
            }
            catch (WorkError e)
            {
                log("result: " + Result.Word(e.Outcome) + ", " + e.Message);
                return new Result { Outcome = e.Outcome, Code = e.Code, Why = e.Message };
            }
            catch (UnauthorizedAccessException)
            {
                return new Result { Outcome = Outcome.Busy, Code = "second copy", Why = "another copy of this program is working for another user" };
            }
            catch (Exception e)
            {
                log("unexpected: " + e.GetType().Name + " " + Mask.Text(e.Message));
                return new Result { Outcome = Outcome.FailedLeft, Code = e.GetType().Name, Why = Mask.Text(e.Message) };
            }
        }

        private static bool Wait(Mutex m)
        {
            try { return m.WaitOne(60000); }
            catch (AbandonedMutexException) { return true; }
        }

        private static List<StickChannel> Chosen(string device)
        {
            var list = new List<StickChannel>();
            foreach (Controller c in Pnp.Read().Controllers)
                foreach (StickChannel s in c.Channels)
                    if (device == null || string.Equals(device, s.InstanceId, StringComparison.OrdinalIgnoreCase)) list.Add(s);
            return list;
        }

        private static Result Setup(string device, Action<string> log)
        {
            List<StickChannel> all = Chosen(device);
            if (all.Count == 0) return new Result { Outcome = Outcome.NoController, Why = "no DJI controller with a stick channel is connected" };
            bool changed = false;
            foreach (StickChannel c in all)
            {
                log(Mask.Text(c.InstanceId) + ": " + Driver.Describe(c) + (c.Ready ? ", nothing to do" : ""));
                if (c.Ready) continue;
                if (!changed) Driver.CheckWindowsDriver(log);
                Driver.Bind(c, log);
                changed = true;
            }
            Result r = Prove(all, log);
            r.Changed = changed;
            if (!changed && (r.Outcome == Outcome.Done || r.Outcome == Outcome.InUse)) r.Outcome = Outcome.Already;
            log("result: " + Result.Word(r.Outcome));
            return r;
        }

        /// <summary>
        /// Asks every controller for its sticks. Good is an answer on one of its channels (a controller with two uses one of them), or
        /// a channel the browser holds already.
        /// </summary>
        public static Result Prove(List<StickChannel> all, Action<string> log)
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
                    AskResult a = Channel.Ask(c.InstanceId, answered ? SecondMs : AnswerMs, log);
                    if (a.State == Reply.Answered) { answered = true; r.Sticks = r.Sticks ?? a.Sticks; }
                    else if (a.State == Reply.InUse) inUse = true;
                    else if (!Pnp.IsPresent(c.InstanceId)) gone = true;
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

        private static Result Undo(string device, Action<string> log)
        {
            List<StickChannel> all = Chosen(device);
            if (all.Count == 0) return new Result { Outcome = Outcome.NoController, Why = "no DJI controller with a stick channel is connected" };
            List<StickChannel> ours = all.FindAll(c => c.Ours);
            if (ours.Count == 0) return new Result { Outcome = Outcome.NothingToUndo, Why = "this program's change is not on the controller" };
            var r = new Result { Outcome = Outcome.Undone };
            foreach (StickChannel c in ours)
            {
                log(Mask.Text(c.InstanceId) + ": " + Driver.Describe(c));
                StickChannel now = Driver.GiveBack(c, log);
                r.Changed = true;
                if (now == null) { r.Outcome = Outcome.Unplugged; r.Why = "the controller was unplugged"; continue; }
                if (now.Ours && now.Ready) throw new WorkError(Outcome.Failed, "still WinUSB", "Windows put the same driver back");
                if (now.Service.Length > 0) r.DriverAfter = now.Service;
            }
            log("result: " + Result.Word(r.Outcome) + ", driver now: " + (r.DriverAfter.Length == 0 ? "none" : r.DriverAfter));
            return r;
        }
    }
}
