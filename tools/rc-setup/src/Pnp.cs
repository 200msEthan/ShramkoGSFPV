// Reading the device tree. Nothing here changes anything, opens a device or needs rights.

using System;
using System.Collections.Generic;
using System.Text;
using Microsoft.Win32;

namespace Shramko.ControllerSetup
{
    /// <summary>One stick channel (an interface FF.43.01 of an allowed controller) as Windows has it now.</summary>
    internal sealed class StickChannel
    {
        public string InstanceId;
        public string ParentId;
        public int Product;
        public int Number;
        public string Service = "";
        public string Inf = "";
        public string Provider = "";
        public int Problem;
        public bool Started;
        public List<string> Guids = new List<string>();

        public bool Ready { get { return Verdict.IsReady(Service, Problem, Started, Guids); } }
        public bool Ours { get { return Verdict.IsOurs(Service, Inf, Guids, Pnp.InterfaceGuid); } }
        /// <summary>a driver that is not Windows' WinUSB sits on the channel (DJI Assistant 2 leaves one)</summary>
        public bool OtherDriver { get { return Service.Length > 0 && !string.Equals(Service, "WinUSB", StringComparison.OrdinalIgnoreCase); } }

        public Json ToJson()
        {
            bool ours = Guids.Exists(g => string.Equals(g, Pnp.InterfaceGuid, StringComparison.OrdinalIgnoreCase));
            return new Json()
                .Add("number", Number)
                .Add("class", "FF.43.01")
                .Add("instance", Mask.Text(InstanceId))
                .Add("service", Service)
                .Add("inf", Inf)
                .Add("provider", Provider)
                .Add("problem", Problem)
                .Add("started", Started)
                .Add("guid", ours)
                .Add("otherGuids", Guids.Count - (ours ? 1 : 0))
                .Add("verdict", Ready ? Verdict.Ready : Verdict.NeedsSetup);
        }
    }

    /// <summary>One connected controller with its stick channels.</summary>
    internal sealed class Controller
    {
        public string InstanceId;
        public int Product;
        public string BusName = "";
        public List<StickChannel> Channels = new List<StickChannel>();

        public bool Ready { get { return Channels.TrueForAll(c => c.Ready); } }
        /// <summary>"DJI RC 2", or null when this program has no name for it</summary>
        public string Name { get { return AllowList.ControllerName(Product, Channels.Count); } }

        public Json ToJson()
        {
            return new Json()
                .Add("name", Name)
                .Add("vendor", AllowList.Vendor.ToString("X4"))
                .Add("product", Product.ToString("X4"))
                .Add("instance", Mask.Text(InstanceId))
                .Add("busName", Mask.Text(BusName))
                .Add("verdict", Ready ? Verdict.Ready : Verdict.NeedsSetup)
                .Add("interfaces", Channels.ConvertAll(c => c.ToJson()));
        }
    }

    /// <summary>What is connected now.</summary>
    internal sealed class Snapshot
    {
        public List<Controller> Controllers = new List<Controller>();
        /// <summary>a DJI device is there that this program must not touch or cannot set up</summary>
        public bool OtherDji;
        /// <summary>the part that stays on the computer, and DJI's programs (Pnp.Now; Pnp.Read leaves them empty)</summary>
        public StayState Part = new StayState();
        public DjiNow Dji = new DjiNow();

        public string State
        {
            get
            {
                if (Controllers.Count == 0) return Verdict.NoController;
                bool ready = Controllers.TrueForAll(c => c.Ready);
                if (!Part.Good) return ready ? Verdict.OneMoreStep : Verdict.NeedsSetup;
                if (Dji.Work == AtWork.Yes) return Verdict.WithDji;
                if (ready) return Verdict.Ready;
                // the service puts the driver on every channel it may take; one with another program's driver waits for the green button
                if (!Controllers.TrueForAll(c => c.Channels.TrueForAll(s => s.Ready || Turns.Takeable(s)))) return Verdict.NeedsSetup;
                return Dji.Work == AtWork.Background ? Verdict.WithHiddenPart : Verdict.ChangingOver;
            }
        }
    }

    internal static class Pnp
    {
        /// <summary>The interface id this program registers on the stick channel (the page's lane uses the same).</summary>
        public const string InterfaceGuid = "{7D3B0E52-6C1E-4B0B-9B8A-2F1D6E4C9A10}";

        private const string Device = "a45c254e-df1c-4efd-8020-67d146a850e0", Driver = "a8b865dd-2e3d-4094-ad97-e593a70c75d6";
        private static readonly Native.DEVPROPKEY
            CompatibleIds = new Native.DEVPROPKEY(Device, 4),
            Service = new Native.DEVPROPKEY(Device, 6),
            DriverInf = new Native.DEVPROPKEY(Driver, 5),
            DriverProvider = new Native.DEVPROPKEY(Driver, 9),
            BusName = new Native.DEVPROPKEY("540b947e-8b40-45bc-a8a2-6a0b894cbda2", 4);

        /// <summary>Everything the window and --status tell: the controllers, the part that stays, DJI's programs.</summary>
        public static Snapshot Now()
        {
            Snapshot s = Read();
            s.Part = Work.Part.Read();
            s.Dji = Work.Windows.Dji();
            return s;
        }

        public static Snapshot Read()
        {
            var snap = new Snapshot();
            var byParent = new Dictionary<string, Controller>(StringComparer.OrdinalIgnoreCase);
            foreach (string id in UsbIds(Native.CM_GETIDLIST_FILTER_ENUMERATOR | Native.CM_GETIDLIST_FILTER_PRESENT))
            {
                UsbId usb = UsbId.Parse(id);
                if (usb == null || usb.Vendor != AllowList.Vendor) continue;
                if (usb.Interface == null) { snap.OtherDji = true; continue; }
                StickChannel c = ReadChannel(id);
                if (c == null) continue;
                Controller owner;
                if (!byParent.TryGetValue(c.ParentId, out owner))
                {
                    owner = new Controller { InstanceId = c.ParentId, Product = c.Product };
                    uint inst;
                    if (Native.CM_Locate_DevNodeW(out inst, c.ParentId, Native.CM_LOCATE_DEVNODE_NORMAL) == Native.CR_SUCCESS) owner.BusName = Text(inst, BusName);
                    byParent.Add(c.ParentId, owner);
                    snap.Controllers.Add(owner);
                }
                owner.Channels.Add(c);
            }
            foreach (Controller c in snap.Controllers) c.Channels.Sort((a, b) => a.Number.CompareTo(b.Number));
            if (snap.Controllers.Count > 0) snap.OtherDji = false;
            return snap;
        }

        /// <summary>
        /// The stick channel with this instance id, or null when it is not connected or is not one. Every step that changes
        /// something asks this first, so the allow-list is checked against what Windows says now and not against an earlier list.
        /// </summary>
        public static StickChannel ReadChannel(string id)
        {
            uint inst;
            if (Native.CM_Locate_DevNodeW(out inst, id, Native.CM_LOCATE_DEVNODE_NORMAL) != Native.CR_SUCCESS) return null;
            if (!AllowList.IsStickChannel(id, TextList(inst, CompatibleIds))) return null;
            uint parent, status, problem;
            if (Native.CM_Get_Parent(out parent, inst, 0) != Native.CR_SUCCESS) return null;
            string parentId = IdOf(parent);
            UsbId parentUsb = UsbId.Parse(parentId), usb = UsbId.Parse(id);
            if (!AllowList.IsController(parentUsb) || parentUsb.Interface != null || parentUsb.Product != usb.Product) return null;
            if (Native.CM_Get_DevNode_Status(out status, out problem, inst, 0) != Native.CR_SUCCESS) return null;
            return new StickChannel
            {
                InstanceId = id,
                ParentId = parentId,
                Product = usb.Product,
                Number = usb.Interface.Value,
                Service = Text(inst, Service),
                Inf = Text(inst, DriverInf),
                Provider = Text(inst, DriverProvider),
                Problem = (status & Native.DN_HAS_PROBLEM) != 0 ? (int)problem : 0,
                Started = (status & Native.DN_STARTED) != 0,
                Guids = RegisteredGuids(id)
            };
        }

        /// <summary>
        /// Channels with this program's change whose controller is not connected. Windows keeps an entry for every controller, and
        /// for one without a serial number for every USB socket it was in.
        /// </summary>
        public static List<StickChannel> Away()
        {
            var list = new List<StickChannel>();
            foreach (string id in UsbIds(Native.CM_GETIDLIST_FILTER_ENUMERATOR))
            {
                UsbId usb = UsbId.Parse(id);
                uint inst;
                if (!AllowList.IsController(usb) || usb.Interface == null || IsPresent(id)) continue;
                if (Native.CM_Locate_DevNodeW(out inst, id, Native.CM_LOCATE_DEVNODE_PHANTOM) != Native.CR_SUCCESS) continue;
                if (!AllowList.IsStickChannel(id, TextList(inst, CompatibleIds))) continue;
                var c = new StickChannel { InstanceId = id, ParentId = "", Product = usb.Product, Number = usb.Interface.Value, Service = Text(inst, Service), Inf = Text(inst, DriverInf), Provider = Text(inst, DriverProvider), Guids = RegisteredGuids(id) };
                if (c.Ours) list.Add(c);
            }
            return list;
        }

        public static bool IsPresent(string id)
        {
            uint inst;
            return Native.CM_Locate_DevNodeW(out inst, id, Native.CM_LOCATE_DEVNODE_NORMAL) == Native.CR_SUCCESS;
        }

        /// <summary>The paths under which programs can open this channel now (one for each registered interface id).</summary>
        public static List<string> InterfacePaths(StickChannel c)
        {
            var found = new List<string>();
            foreach (string g in c.Guids)
            {
                Guid guid = new Guid(g);
                uint length;
                if (Native.CM_Get_Device_Interface_List_SizeW(out length, ref guid, c.InstanceId, 0) != Native.CR_SUCCESS || length < 2) continue;
                var buffer = new char[length];
                if (Native.CM_Get_Device_Interface_ListW(ref guid, c.InstanceId, buffer, length, 0) != Native.CR_SUCCESS) continue;
                found.AddRange(Split(buffer));
            }
            return found;
        }

        private static List<string> UsbIds(uint flags)
        {
            for (int tries = 0; tries < 5; tries++)
            {
                uint length;
                if (Native.CM_Get_Device_ID_List_SizeW(out length, "USB", flags) != Native.CR_SUCCESS) break;
                var buffer = new char[length + 1024]; // a device may arrive between the two calls
                uint rc = Native.CM_Get_Device_ID_ListW("USB", buffer, (uint)buffer.Length, flags);
                if (rc == Native.CR_SUCCESS) return Split(buffer);
                if (rc != Native.CR_BUFFER_SMALL) break;
            }
            return new List<string>();
        }

        /// <summary>DeviceInterfaceGUIDs of the device: the list winusb.sys publishes and browsers read.</summary>
        private static List<string> RegisteredGuids(string id)
        {
            var list = new List<string>();
            try
            {
                using (RegistryKey k = Registry.LocalMachine.OpenSubKey(@"SYSTEM\CurrentControlSet\Enum\" + id + @"\Device Parameters", false))
                {
                    object v = k == null ? null : k.GetValue("DeviceInterfaceGUIDs");
                    string[] all = v as string[] ?? (v is string ? new[] { (string)v } : new string[0]);
                    foreach (string g in all)
                    {
                        Guid ok;
                        if (Guid.TryParse(g, out ok)) list.Add(g);
                    }
                }
            }
            catch (System.Security.SecurityException) { }
            catch (UnauthorizedAccessException) { }
            catch (System.IO.IOException) { }
            return list;
        }

        public static string IdOf(uint inst)
        {
            // DEVPKEY_Device_InstanceId
            return Text(inst, new Native.DEVPROPKEY("78c34fc8-104a-4aca-9ea4-524d52996e57", 256));
        }

        private static byte[] Raw(uint inst, Native.DEVPROPKEY key)
        {
            uint type, size = 0;
            uint rc = Native.CM_Get_DevNode_PropertyW(inst, ref key, out type, null, ref size, 0);
            if (rc != Native.CR_BUFFER_SMALL || size == 0) return new byte[0];
            var b = new byte[size];
            return Native.CM_Get_DevNode_PropertyW(inst, ref key, out type, b, ref size, 0) == Native.CR_SUCCESS ? b : new byte[0];
        }

        private static string Text(uint inst, Native.DEVPROPKEY key)
        {
            return Encoding.Unicode.GetString(Raw(inst, key)).TrimEnd('\0');
        }

        private static List<string> TextList(uint inst, Native.DEVPROPKEY key)
        {
            return Split(Encoding.Unicode.GetString(Raw(inst, key)).ToCharArray());
        }

        private static List<string> Split(char[] many)
        {
            return new List<string>(new string(many).Split(new[] { '\0' }, StringSplitOptions.RemoveEmptyEntries));
        }
    }
}
