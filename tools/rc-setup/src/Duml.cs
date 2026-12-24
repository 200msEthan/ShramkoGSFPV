// The controller's frames, as packages/input/src/dji-duml.ts has them (the sources of every number are named there).
// This program can build exactly one frame: the question "where are your sticks". There is no way to send another.

using System.Collections.Generic;

namespace Shramko.ControllerSetup
{
    internal sealed class DumlFrame
    {
        public int Sender, Receiver, Sequence, Type, Set, Id;
        public byte[] Payload;
    }

    internal static class Duml
    {
        public const byte Magic = 0x55;
        /// <summary>11 bytes of header and 2 of checksum</summary>
        public const int MinLength = 13;
        private const int Computer = 0x0A, Controller = 0x06, Request = 0x40, StickSet = 0x06, StickId = 0x01;
        private static readonly int[] Offsets = { 1, 4, 7, 10, 13, 16 };
        // the range a stick value may have: 364..1684 and 40 either side (RC2_RANGE_MARGIN)
        private const int Lowest = 324, Highest = 1724;

        private static readonly ushort[] Table8 = Reflected(0x8C), Table16 = Reflected(0x8408);

        private static ushort[] Reflected(int poly)
        {
            var t = new ushort[256];
            for (int i = 0; i < 256; i++)
            {
                int c = i;
                for (int k = 0; k < 8; k++) c = (c & 1) != 0 ? (c >> 1) ^ poly : c >> 1;
                t[i] = (ushort)c;
            }
            return t;
        }

        public static int Crc8(byte[] b, int at, int n)
        {
            int c = 0x77;
            for (int i = 0; i < n; i++) c = Table8[(b[at + i] ^ c) & 0xFF];
            return c;
        }

        public static int Crc16(byte[] b, int at, int n)
        {
            int c = 0x3692;
            for (int i = 0; i < n; i++) c = (c >> 8) ^ Table16[(b[at + i] ^ c) & 0xFF];
            return c & 0xFFFF;
        }

        /// <summary>The stick request, the only frame this program sends.</summary>
        public static byte[] StickRequest(int sequence)
        {
            var b = new byte[MinLength];
            b[0] = Magic;
            int head = MinLength | (1 << 10);
            b[1] = (byte)head;
            b[2] = (byte)(head >> 8);
            b[3] = (byte)Crc8(b, 0, 3);
            b[4] = Computer;
            b[5] = Controller;
            b[6] = (byte)sequence;
            b[7] = (byte)(sequence >> 8);
            b[8] = Request;
            b[9] = StickSet;
            b[10] = StickId;
            int crc = Crc16(b, 0, MinLength - 2);
            b[11] = (byte)crc;
            b[12] = (byte)(crc >> 8);
            return b;
        }

        /// <summary>
        /// Takes every whole frame with right checksums out of what was read so far and leaves the unfinished rest in the buffer.
        /// Bytes that belong to no frame are dropped one at a time.
        /// </summary>
        public static List<DumlFrame> TakeFrames(List<byte> buffer)
        {
            var found = new List<DumlFrame>();
            byte[] b = buffer.ToArray();
            int at = 0;
            while (at < b.Length)
            {
                if (b[at] != Magic) { at++; continue; }
                if (b.Length - at < 4) break;
                if (Crc8(b, at, 3) != b[at + 3]) { at++; continue; }
                int len = (b[at + 1] | (b[at + 2] << 8)) & 0x3FF;
                if (len < MinLength) { at++; continue; }
                if (b.Length - at < len) break;
                if (Crc16(b, at, len - 2) != (b[at + len - 2] | (b[at + len - 1] << 8))) { at++; continue; }
                var payload = new byte[len - MinLength];
                System.Array.Copy(b, at + 11, payload, 0, payload.Length);
                found.Add(new DumlFrame
                {
                    Sender = b[at + 4],
                    Receiver = b[at + 5],
                    Sequence = b[at + 6] | (b[at + 7] << 8),
                    Type = b[at + 8],
                    Set = b[at + 9],
                    Id = b[at + 10],
                    Payload = payload
                });
                at += len;
            }
            buffer.RemoveRange(0, at);
            return found;
        }

        /// <summary>The answer to a stick request sent to us; the frames the controller sends unasked are not.</summary>
        public static bool IsStickReply(DumlFrame f)
        {
            return (f.Type & 0x80) != 0 && f.Set == StickSet && f.Id == StickId && f.Receiver == Computer;
        }

        /// <summary>The six values in the recorded layout (roll, pitch, throttle, yaw, left dial, right dial), or null.</summary>
        public static int[] StickValues(DumlFrame f)
        {
            byte[] p = f.Payload;
            if (p.Length < 19 || p[0] != 0) return null;
            var v = new int[6];
            for (int i = 0; i < 6; i++)
            {
                int o = Offsets[i];
                if (p[o + 2] != i + 1) return null;
                v[i] = p[o] | (p[o + 1] << 8);
                if (v[i] < Lowest || v[i] > Highest) return null;
            }
            return v;
        }
    }
}
