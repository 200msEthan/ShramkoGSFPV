// The proof: open the stick channel the way a browser does, ask once "where are your sticks", wait for a right answer, let
// go again. Needs no rights. The question is the only thing ever sent to the controller.

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;

namespace Shramko.ControllerSetup
{
    internal enum Reply { Answered, Silent, InUse, NotOpen }

    internal sealed class AskResult
    {
        public Reply State;
        public int[] Sticks;
        public int Replies;
        public long FirstMs = -1;
        public int Error;
    }

    internal static class Channel
    {
        /// <summary>how long a channel may take to appear after its driver started (estimate)</summary>
        private const int OpenMs = 6000;
        /// <summary>a channel that is there but refused for this long is held by another program (estimate)</summary>
        private const int RefusedMs = 1500;
        /// <summary>one wait inside the USB calls (estimate)</summary>
        private const uint PipeMs = 100;

        public static AskResult Ask(string instanceId, int answerMs, Action<string> log)
        {
            var clock = Stopwatch.StartNew();
            long refusedSince = -1;
            int error = 0;
            while (clock.ElapsedMilliseconds < OpenMs)
            {
                StickChannel c = Pnp.ReadChannel(instanceId);
                if (c == null) break;
                foreach (string path in Pnp.InterfacePaths(c))
                {
                    IntPtr file = Native.CreateFileW(path, Native.GENERIC_READ | Native.GENERIC_WRITE, Native.FILE_SHARE_READ | Native.FILE_SHARE_WRITE,
                        IntPtr.Zero, Native.OPEN_EXISTING, Native.FILE_FLAG_OVERLAPPED, IntPtr.Zero);
                    if (file == Native.Invalid)
                    {
                        error = Marshal.GetLastWin32Error();
                        continue;
                    }
                    try
                    {
                        IntPtr usb;
                        if (!Native.WinUsb_Initialize(file, out usb)) { error = Marshal.GetLastWin32Error(); continue; }
                        try { return Talk(usb, c.Number, answerMs, log); }
                        finally { Native.WinUsb_Free(usb); }
                    }
                    finally { Native.CloseHandle(file); }
                }
                bool refused = error == Native.ERROR_ACCESS_DENIED || error == Native.ERROR_SHARING_VIOLATION || error == Native.ERROR_BUSY;
                if (!refused) refusedSince = -1;
                else if (refusedSince < 0) refusedSince = clock.ElapsedMilliseconds;
                else if (clock.ElapsedMilliseconds - refusedSince > RefusedMs)
                {
                    log("interface " + c.Number + ": another program has the channel open (error " + error + ")");
                    return new AskResult { State = Reply.InUse, Error = error };
                }
                Thread.Sleep(100);
            }
            log("the channel could not be opened (error " + error + ")");
            return new AskResult { State = Reply.NotOpen, Error = error };
        }

        private static AskResult Talk(IntPtr usb, int number, int answerMs, Action<string> log)
        {
            Native.USB_INTERFACE_DESCRIPTOR d;
            if (!Native.WinUsb_QueryInterfaceSettings(usb, 0, out d)) return new AskResult { State = Reply.NotOpen, Error = Marshal.GetLastWin32Error() };
            // the last check before a byte goes out: the opened interface is the stick channel
            if (d.InterfaceNumber != number || d.InterfaceClass != 0xFF || d.InterfaceSubClass != 0x43 || d.InterfaceProtocol != 0x01)
            {
                log("the opened interface is not the stick channel: nothing was sent");
                return new AskResult { State = Reply.NotOpen };
            }
            byte pipeIn = 0, pipeOut = 0;
            for (byte i = 0; i < d.NumEndpoints; i++)
            {
                Native.WINUSB_PIPE_INFORMATION p;
                if (!Native.WinUsb_QueryPipe(usb, 0, i, out p) || p.PipeType != Native.UsbdPipeTypeBulk) continue;
                if ((p.PipeId & 0x80) != 0) { if (pipeIn == 0) pipeIn = p.PipeId; }
                else if (pipeOut == 0) pipeOut = p.PipeId;
            }
            if (pipeIn == 0 || pipeOut == 0) { log("the stick channel has no pair of bulk pipes"); return new AskResult { State = Reply.NotOpen }; }
            uint wait = PipeMs;
            if (!Native.WinUsb_SetPipePolicy(usb, pipeIn, Native.PIPE_TRANSFER_TIMEOUT, 4, ref wait)
                || !Native.WinUsb_SetPipePolicy(usb, pipeOut, Native.PIPE_TRANSFER_TIMEOUT, 4, ref wait))
                return new AskResult { State = Reply.NotOpen, Error = Marshal.GetLastWin32Error() };

            var r = new AskResult { State = Reply.Silent };
            var clock = Stopwatch.StartNew();
            var rest = new List<byte>();
            var chunk = new byte[512];
            int sequence = 0;
            while (clock.ElapsedMilliseconds < answerMs)
            {
                uint done;
                byte[] ask = Duml.StickRequest(++sequence);
                if (!Native.WinUsb_WritePipe(usb, pipeOut, ask, (uint)ask.Length, out done, IntPtr.Zero))
                {
                    r.Error = Marshal.GetLastWin32Error();
                    if (r.Error != Native.ERROR_SEM_TIMEOUT) break; // gone or broken, not merely slow
                    continue;
                }
                if (!Native.WinUsb_ReadPipe(usb, pipeIn, chunk, (uint)chunk.Length, out done, IntPtr.Zero))
                {
                    r.Error = Marshal.GetLastWin32Error();
                    if (r.Error != Native.ERROR_SEM_TIMEOUT) break;
                    continue;
                }
                for (int i = 0; i < done; i++) rest.Add(chunk[i]);
                foreach (DumlFrame f in Duml.TakeFrames(rest))
                {
                    if (!Duml.IsStickReply(f) || f.Sequence < 1 || f.Sequence > sequence) continue;
                    if (r.Replies++ == 0) r.FirstMs = clock.ElapsedMilliseconds;
                    r.Sticks = Duml.StickValues(f) ?? r.Sticks;
                    r.State = Reply.Answered;
                    r.Error = 0;
                }
                if (r.State == Reply.Answered) break;
            }
            log("interface " + number + (r.State == Reply.Answered
                ? ": the controller answered after " + r.FirstMs + " ms, sticks " + (r.Sticks == null ? "in another layout" : string.Join(" ", r.Sticks))
                : ": no answer in " + clock.ElapsedMilliseconds + " ms (error " + r.Error + ")"));
            return r;
        }
    }
}
