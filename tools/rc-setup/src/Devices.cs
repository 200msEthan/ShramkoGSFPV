// What the two jobs (Work.cs) need from Windows, as one small list. The program uses Windows; the self-tests put pretend
// controllers here, so the endings that need bad luck (a channel in use, an error, a pulled cable, a restart) are tested too.

using System;
using System.Collections.Generic;

namespace Shramko.ControllerSetup
{
    internal interface IDevices
    {
        /// <summary>every stick channel that is connected now, controller by controller, lowest number first</summary>
        List<StickChannel> Present();
        bool IsPresent(string id);
        void CheckWindowsDriver(Action<string> log);
        void Bind(StickChannel c, Action<string> log);
        StickChannel GiveBack(StickChannel c, Action<string> log);
        AskResult Ask(string id, int answerMs, Action<string> log);
    }

    internal sealed class WindowsDevices : IDevices
    {
        public List<StickChannel> Present()
        {
            var list = new List<StickChannel>();
            foreach (Controller c in Pnp.Read().Controllers) list.AddRange(c.Channels);
            return list;
        }

        public bool IsPresent(string id) { return Pnp.IsPresent(id); }
        public void CheckWindowsDriver(Action<string> log) { Driver.CheckWindowsDriver(log); }
        public void Bind(StickChannel c, Action<string> log) { Driver.Bind(c, log); }
        public StickChannel GiveBack(StickChannel c, Action<string> log) { return Driver.GiveBack(c, log); }
        public AskResult Ask(string id, int answerMs, Action<string> log) { return Channel.Ask(id, answerMs, log); }
    }
}
