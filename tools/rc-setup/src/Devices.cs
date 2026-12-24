// What the two jobs (Work.cs) and the service (Turns.cs) need from Windows, as one small list. The program uses Windows; the self-tests put pretend
// controllers here, so the endings that need bad luck (a channel in use, an error, a pulled cable, a restart) are tested too.

using System;
using System.Collections.Generic;

namespace Shramko.ControllerSetup
{
    internal interface IDevices
    {
        /// <summary>every stick channel that is connected now, controller by controller, lowest number first</summary>
        List<StickChannel> Present();
        /// <summary>stick channels with this program's change whose controller is not connected now</summary>
        List<StickChannel> Away();
        bool IsPresent(string id);
        void CheckWindowsDriver(Action<string> log);
        void Bind(StickChannel c, Action<string> log);
        StickChannel GiveBack(StickChannel c, Action<string> log);
        /// <summary>takes the change off a channel that is not connected</summary>
        void Forget(StickChannel c, Action<string> log);
        AskResult Ask(string id, int answerMs, Action<string> log);
        DjiNow Dji();
        /// <summary>Windows has no driver work under way</summary>
        bool Quiet();
    }

    internal sealed class WindowsDevices : IDevices
    {
        public List<StickChannel> Present()
        {
            var list = new List<StickChannel>();
            foreach (Controller c in Pnp.Read().Controllers) list.AddRange(c.Channels);
            return list;
        }

        private readonly DjiPrograms programs = new DjiPrograms();

        public List<StickChannel> Away() { return Pnp.Away(); }
        public bool IsPresent(string id) { return Pnp.IsPresent(id); }
        public void CheckWindowsDriver(Action<string> log) { Driver.CheckWindowsDriver(log); }
        public void Bind(StickChannel c, Action<string> log) { Driver.Bind(c, log); }
        public StickChannel GiveBack(StickChannel c, Action<string> log) { return Driver.GiveBack(c, log); }
        public void Forget(StickChannel c, Action<string> log) { Driver.Forget(c, log); }
        public DjiNow Dji() { return programs.Look(); }
        public bool Quiet() { return Driver.Quiet(); }
        public AskResult Ask(string id, int answerMs, Action<string> log) { return Channel.Ask(id, answerMs, log); }
    }
}
