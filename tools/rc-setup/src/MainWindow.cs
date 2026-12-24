// The one window: a line that says whether a controller is connected, what the button will change, one green button, Undo.

using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;
using System.Windows.Forms.Automation;

namespace Shramko.ControllerSetup
{
    internal sealed class MainWindow : Form
    {
        private static readonly Color
            Ground = Color.FromArgb(15, 20, 26), Ink = Color.FromArgb(236, 241, 246), Quiet = Color.FromArgb(168, 180, 192),
            Green = Color.FromArgb(34, 160, 90), GreenHover = Color.FromArgb(40, 180, 102), GreenOff = Color.FromArgb(46, 58, 70),
            Good = Color.FromArgb(74, 222, 128), Warn = Color.FromArgb(253, 214, 99), Off = Color.FromArgb(110, 122, 134);

        private readonly Label dot, state, words, change;
        private readonly Button button;
        private readonly LinkLabel undo, details;
        private readonly System.Windows.Forms.Timer poll;
        private readonly Log log;
        private readonly bool live, uninstall;
        /// <summary>since when the controller is changing over; the green button comes back when that never ends</summary>
        private Stopwatch changing;
        private const int StuckMs = 15000;
        /// <summary>the program's file was removed by "Uninstall": the window only tells the ending</summary>
        private bool removed;

        private Snapshot now = new Snapshot();
        private bool reading, busy;
        /// <summary>what the last press ended with, until the next press or until it no longer fits</summary>
        private T? outcome;
        private string outcomeText;
        private bool outcomeIsProblem;
        /// <summary>the last press was "Undo": then the green button is no "Try again", it would set the controller up</summary>
        private bool outcomeOfUndo;

        /// <summary>live false: the window looks at no device by itself (the tests show it what they want, see Preview)</summary>
        public MainWindow(Log log, bool live, bool uninstall = false)
        {
            this.log = log;
            this.uninstall = uninstall;
            this.live = live;
            SuspendLayout();
            Text = Texts.Get(T.Title);
            Font = new Font("Segoe UI", 10.5f);
            AutoScaleDimensions = new SizeF(96f, 96f);
            AutoScaleMode = AutoScaleMode.Dpi;
            BackColor = Ground;
            ForeColor = Ink;
            FormBorderStyle = FormBorderStyle.FixedSingle;
            MaximizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream("app.ico")) Icon = new Icon(s);

            const int wide = 480;
            dot = new Label { AutoSize = true, Text = "\u25CF", Font = new Font("Segoe UI", 14f), Margin = new Padding(0, 0, 8, 0), AccessibleRole = AccessibleRole.Graphic, AccessibleName = " " };
            state = new Label { AutoSize = true, MaximumSize = new Size(wide - 40, 0), Font = new Font("Segoe UI Semibold", 13f), Margin = new Padding(0, 3, 0, 0), LiveSetting = AutomationLiveSetting.Polite, Name = "state" };
            words = new Label { AutoSize = true, MaximumSize = new Size(wide, 0), Font = new Font("Segoe UI", 11.5f), Margin = new Padding(0, 14, 0, 0), LiveSetting = AutomationLiveSetting.Polite, Name = "words" };
            change = new Label { AutoSize = true, MaximumSize = new Size(wide, 0), ForeColor = Quiet, Margin = new Padding(0, 14, 0, 0), Name = "change" };
            button = new BigButton
            {
                Name = "go",
                Size = new Size(wide, 56),
                Margin = new Padding(0, 20, 0, 0),
                Font = new Font("Segoe UI Semibold", 14f),
                Cursor = Cursors.Hand
            };
            button.Click += (s, e) => Press();
            undo = Link("undo", T.Undo);
            undo.LinkClicked += (s, e) => Start(true);
            details = Link("details", T.Details);
            details.LinkClicked += (s, e) => OpenLog();

            var top = Row();
            top.Controls.Add(dot);
            top.Controls.Add(state);
            var bottom = Row();
            bottom.Margin = new Padding(0, 14, 0, 0);
            bottom.Controls.Add(undo);
            bottom.Controls.Add(details);
            var page = new FlowLayoutPanel { FlowDirection = FlowDirection.TopDown, WrapContents = false, AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, Padding = new Padding(28, 24, 28, 22), MinimumSize = new Size(wide + 56, 0), Location = Point.Empty };
            page.Controls.AddRange(new Control[] { top, words, change, button, bottom });
            Controls.Add(page);
            AutoSize = true;
            AutoSizeMode = AutoSizeMode.GrowAndShrink;
            AcceptButton = button;
            ResumeLayout(true);

            poll = new System.Windows.Forms.Timer { Interval = 1000 };
            poll.Tick += (s, e) => Look();
            Show(new Snapshot());
        }

        private static FlowLayoutPanel Row()
        {
            return new FlowLayoutPanel { FlowDirection = FlowDirection.LeftToRight, WrapContents = false, AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, Margin = Padding.Empty };
        }

        private static LinkLabel Link(string name, T text)
        {
            return new LinkLabel
            {
                Name = name,
                Text = Texts.Get(text),
                AutoSize = true,
                Margin = new Padding(0, 0, 22, 0),
                LinkColor = Quiet,
                ActiveLinkColor = Ink,
                DisabledLinkColor = GreenOff,
                LinkBehavior = LinkBehavior.AlwaysUnderline
            };
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            int dark = 1;
            Native.DwmSetWindowAttribute(Handle, 20, ref dark, 4); // a dark title bar; older Windows 10 does not know it and says so
        }

        protected override void OnShown(EventArgs e)
        {
            base.OnShown(e);
            if (!live) return;
            if (uninstall)
            {
                Show(Pnp.Now());
                Start(true);
            }
            Look();
            poll.Start();
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            if (busy && e.CloseReason == CloseReason.UserClosing) e.Cancel = true; // a change is being made; it ends by itself
            base.OnFormClosing(e);
        }

        protected override void WndProc(ref Message m)
        {
            base.WndProc(ref m);
            if (m.Msg == 0x219 && live && IsHandleCreated) Look(); // WM_DEVICECHANGE: something was plugged in or out
        }

        /// <summary>The green button, drawn the same in every Windows theme; grey while it cannot be pressed.</summary>
        private sealed class BigButton : Button
        {
            private bool over;

            public BigButton() { SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true); }

            protected override void OnMouseEnter(EventArgs e) { over = true; Invalidate(); base.OnMouseEnter(e); }

            protected override void OnMouseLeave(EventArgs e) { over = false; Invalidate(); base.OnMouseLeave(e); }

            protected override void OnPaint(PaintEventArgs e)
            {
                using (var b = new SolidBrush(!Enabled ? GreenOff : over ? GreenHover : Green)) e.Graphics.FillRectangle(b, ClientRectangle);
                TextRenderer.DrawText(e.Graphics, Text, Font, ClientRectangle, Enabled ? Color.White : Quiet, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine);
                if (Focused && ShowFocusCues) ControlPaint.DrawFocusRectangle(e.Graphics, Rectangle.Inflate(ClientRectangle, -4, -4), Color.White, Green);
            }
        }

        // ---- the live line ------------------------------------------------------------------------------------------------

        private void Look()
        {
            if (reading || busy || IsDisposed) return;
            reading = true;
            ThreadPool.QueueUserWorkItem(_ =>
            {
                Snapshot s = null;
                try { s = Pnp.Now(); }
                catch (Exception e) { log.Write("reading the devices failed: " + e.GetType().Name + " " + e.Message); }
                Do(() =>
                {
                    reading = false;
                    if (s != null && !busy) Show(s);
                });
            });
        }

        private void Do(Action a)
        {
            try { if (IsHandleCreated && !IsDisposed) BeginInvoke(a); }
            catch (InvalidOperationException) { } // the window was closed meanwhile
        }

        private void Show(Snapshot s)
        {
            if (s.State != now.State)
            {
                log.Write("state: " + s.State);
                // an ending that praises the setup does not fit a controller that has left; one that explains a problem stays
                if (outcome != null && !outcomeIsProblem && s.State != Verdict.Ready && outcome != T.Undone && outcome != T.UndoneDriver && outcome != T.NothingToUndo) outcome = null;
                if ((outcome == T.DoneWithDji && s.State != Verdict.WithDji) || (outcome == T.DoneWithHidden && s.State != Verdict.WithHiddenPart)) outcome = null;
                if ((s.State == Verdict.Ready || s.State == Verdict.WithDji || s.State == Verdict.WithHiddenPart) && outcomeIsProblem && outcome != T.Silent) outcome = null;
            }
            if (s.State != Verdict.ChangingOver) changing = null;
            now = s;
            bool there = s.Controllers.Count > 0, ready = s.State == Verdict.Ready, dji = s.State == Verdict.WithDji, hidden = s.State == Verdict.WithHiddenPart;
            if (s.State == Verdict.ChangingOver && changing == null) changing = Stopwatch.StartNew();
            bool wait = changing != null && changing.ElapsedMilliseconds < StuckMs;
            dot.ForeColor = ready || dji ? Good : there ? Warn : Off;
            if (s.Controllers.Count > 1) Put(state, Texts.Get(T.FoundMany, s.Controllers.Count));
            else if (there) Put(state, Texts.Get(T.Found, s.Controllers[0].Name ?? Texts.Get(T.AnyController)));
            else Put(state, Texts.Get(T.Connect));

            if (outcome != null) { Put(words, outcomeText); words.ForeColor = outcomeIsProblem ? Warn : Good; }
            else if (ready) { Put(words, Texts.Get(T.Already)); words.ForeColor = Good; }
            else
            {
                Put(words, dji ? Texts.Get(T.WithDji, s.Dji.Title) : hidden ? Texts.Get(T.WithHidden) : s.State == Verdict.ChangingOver ? Texts.Get(T.ChangingOver) : s.State == Verdict.OneMoreStep ? Texts.Get(T.OneMoreStep) : !there && s.OtherDji ? Texts.Get(T.OtherDji) : "");
                words.ForeColor = Ink;
            }
            words.Visible = words.Text.Length > 0;

            // before the press: what it does; afterwards: what stays and how to remove it. After a job that stopped between two
            // channels the words say it already, channel by channel
            bool set = ready || dji || hidden || s.State == Verdict.ChangingOver;
            Put(change, set ? Texts.Get(T.TakesTurns) + "\r\n" + Texts.Get(T.StaysHere) : Texts.Get(T.WillChange) + "\r\n" + Texts.Get(T.TakesTurns) + "\r\n" + Texts.Get(T.NothingElse));
            change.Visible = outcome != T.SetupPart && !removed;

            bool check = outcome == T.Silent && ready;
            Put(button, Texts.Get(check ? T.CheckAgain : outcome != null && outcomeIsProblem && !outcomeOfUndo ? T.Again : T.Button));
            button.Visible = (!(ready || dji || hidden || wait) || check) && !removed;
            button.Enabled = there;
            undo.Visible = (s.Part.Installed || s.Controllers.Exists(c => c.Channels.Exists(x => x.Ours))) && !removed;
            undo.Enabled = true;
            details.Visible = outcome != null && outcomeIsProblem;
        }

        private static void Put(Control c, string text)
        {
            if (c.Text == text) return; // the same words are not said again to a screen reader
            c.Text = text;
            var spoken = c as Label;
            if (spoken != null && spoken.LiveSetting != AutomationLiveSetting.Off && c.IsHandleCreated) c.AccessibilityObject.RaiseLiveRegionChanged();
        }

        // ---- the press ------------------------------------------------------------------------------------------------------

        private void Press()
        {
            if (busy) return;
            if (outcome == T.Silent && now.State == Verdict.Ready) CheckOnly();
            else Start(false);
        }

        private void Begin(T text)
        {
            busy = true;
            outcome = null;
            Put(words, Texts.Get(text));
            words.ForeColor = Ink;
            words.Visible = true;
            change.Visible = false;
            details.Visible = false;
            undo.Enabled = false;
            button.Enabled = false;
        }

        private void Start(bool isUndo)
        {
            if (busy) return;
            Begin(T.PressYes);
            log.Write(isUndo ? "undo pressed" : "setup pressed");
            IntPtr window = Handle;
            var t = new Thread(() =>
            {
                LaunchResult r;
                try { r = Elevate.Run(isUndo, window, () => Do(() => Put(words, Texts.Get(isUndo ? T.Undoing : T.Working))), log.Write); }
                catch (Exception e)
                {
                    log.Write("unexpected: " + e.GetType().Name + " " + e.Message);
                    r = new LaunchResult { Launch = Launch.NotStarted, Code = e.GetType().Name };
                }
                Do(() => Finish(r, isUndo));
            }) { IsBackground = true };
            t.SetApartmentState(ApartmentState.STA);
            t.Start();
        }

        /// <summary>The driver is on already and only the answer was missing: asking again needs no rights.</summary>
        private void CheckOnly()
        {
            Begin(T.Checking);
            ThreadPool.QueueUserWorkItem(_ =>
            {
                Result r;
                try
                {
                    System.Collections.Generic.List<StickChannel> all = Work.Windows.Present();
                    r = all.Count == 0 ? new Result { Outcome = Outcome.NoController } : Work.Prove(Work.Windows, all, log.Write);
                }
                catch (Exception e)
                {
                    log.Write("unexpected: " + e.GetType().Name + " " + e.Message);
                    r = new Result { Outcome = Outcome.Silent };
                }
                Do(() => Finish(new LaunchResult { Launch = Launch.Finished, Outcome = r.Outcome }, false));
            });
        }

        private void Finish(LaunchResult r, bool isUndo)
        {
            busy = false;
            outcomeOfUndo = isUndo;
            switch (r.Launch)
            {
                case Launch.Declined: Say(T.Declined, true, null); break;
                case Launch.NoAnswer: Say(T.NoAnswer, true, null); break;
                case Launch.NotStarted: Say(T.NotStarted, true, r.Code); break;
                case Launch.Unfinished: Say(T.Unfinished, true, null); break;
                default: SayOutcome(r); break;
            }
            log.Write("the window says: " + outcome);
            Snapshot s = now;
            removed = !File.Exists(Application.ExecutablePath);
            try { s = Pnp.Now(); }
            catch (Exception e) { log.Write("reading the devices failed: " + e.GetType().Name); }
            now = s; // the words of this ending belong to the state it left behind
            Show(s);
            if (button.Visible && button.Enabled) button.Focus();
        }

        private void SayOutcome(LaunchResult r)
        {
            switch (r.Outcome)
            {
                case Outcome.Done:
                case Outcome.InUse: Say(T.Done, false, null); break;
                case Outcome.Already: Say(T.Already, false, null); break;
                case Outcome.WithDji: Say(T.DoneWithDji, false, null); break;
                case Outcome.WithHidden: Say(T.DoneWithHidden, false, null); break;
                case Outcome.StayTakenBack: Say(T.StayTakenBack, true, r.Code); break;
                case Outcome.StayFailed: Say(T.StayFailed, true, r.Code); break;
                case Outcome.StayLeft: Say(T.StayLeft, true, r.Code); break;
                case Outcome.Silent: Say(T.Silent, true, null); break;
                case Outcome.NoController: Say(T.NoController, true, null); break;
                case Outcome.Unplugged: Say(outcomeOfUndo ? T.UndoUnplugged : T.Unplugged, true, null); break;
                case Outcome.Busy: Say(T.Busy, true, null); break;
                case Outcome.Restart: Say(T.Restart, true, null); break;
                case Outcome.NoInf: Say(T.NoInf, true, null); break;
                case Outcome.Unfinished: Say(T.Unfinished, true, null); break;
                case Outcome.Undone: Say(r.DriverAfter.Length == 0 ? T.Undone : T.UndoneDriver, false, r.DriverAfter); break;
                case Outcome.NothingToUndo: Say(T.NothingToUndo, false, null); break;
                case Outcome.Failed: Say(T.Failed, true, r.Code); break;
                case Outcome.Partly:
                    outcome = r.Part.Undo ? T.UndoPart : T.SetupPart;
                    outcomeIsProblem = true;
                    outcomeText = Texts.Partly(r.Part, r.Code);
                    break;
                case Outcome.NotElevated:
                case Outcome.NotAllowed: Say(T.NotStarted, true, Result.Word(r.Outcome)); break;
                default: Say(T.FailedLeft, true, r.Code); break;
            }
        }

        private void Say(T text, bool problem, string value)
        {
            outcome = text;
            outcomeIsProblem = problem;
            outcomeText = value == null ? Texts.Get(text) : Texts.Get(text, value);
        }

        /// <summary>For the tests: the window as it looks with these controllers and after this ending.</summary>
        internal void Preview(Snapshot s, LaunchResult ending, bool isUndo)
        {
            now = s;
            outcome = null;
            outcomeOfUndo = isUndo;
            if (ending != null) SayOutcome(ending);
            Show(s);
        }

        private void OpenLog()
        {
            try { Process.Start(new ProcessStartInfo(Path.Combine(Environment.SystemDirectory, "notepad.exe"), "\"" + Log.FilePath + "\"") { UseShellExecute = false }); }
            catch (Exception e) { log.Write("the log could not be opened: " + e.GetType().Name); }
        }
    }
}
