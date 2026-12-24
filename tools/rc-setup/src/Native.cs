// The Windows calls this program makes. Their libraries come from System32 only: the program is usually started from the
// Downloads folder, and a file with a Windows library's name lying there is not loaded into it. This holds for these
// libraries and no further: .NET Framework itself reads "<name of the exe>.config" from the exe's folder before Main, and
// such a file can name a .NET library to run. Nothing in the program can prevent that (README.md, "Known limits").

using System;
using System.Runtime.InteropServices;

[assembly: DefaultDllImportSearchPaths(DllImportSearchPath.System32)]

namespace Shramko.ControllerSetup
{
    internal static class Native
    {
        public static readonly IntPtr Invalid = new IntPtr(-1);

        // ---- cfgmgr32: the device tree -------------------------------------------------------------------------------

        public const uint CR_SUCCESS = 0, CR_NO_SUCH_DEVNODE = 0x0D, CR_REMOVE_VETOED = 0x17, CR_BUFFER_SMALL = 0x1A, CR_NO_SUCH_VALUE = 0x25;
        public const uint CM_GETIDLIST_FILTER_ENUMERATOR = 0x1, CM_GETIDLIST_FILTER_PRESENT = 0x100;
        public const uint CM_LOCATE_DEVNODE_NORMAL = 0, CM_LOCATE_DEVNODE_PHANTOM = 1;
        public const uint CM_REMOVE_UI_NOT_OK = 1, CM_REMOVE_NO_RESTART = 2;
        public const uint CM_DISABLE_UI_NOT_OK = 4;
        public const uint CM_REENUMERATE_SYNCHRONOUS = 1;
        public const uint DN_STARTED = 0x8, DN_HAS_PROBLEM = 0x400;
        public const uint CM_PROB_FAILED_INSTALL = 28;

        [StructLayout(LayoutKind.Sequential)]
        public struct DEVPROPKEY
        {
            public Guid Format;
            public uint Id;
            public DEVPROPKEY(string format, uint id) { Format = new Guid(format); Id = id; }
        }

        [DllImport("cfgmgr32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
        public static extern uint CM_Get_Device_ID_List_SizeW(out uint length, string filter, uint flags);
        [DllImport("cfgmgr32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
        public static extern uint CM_Get_Device_ID_ListW(string filter, [Out] char[] buffer, uint length, uint flags);
        [DllImport("cfgmgr32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
        public static extern uint CM_Locate_DevNodeW(out uint devInst, string deviceId, uint flags);
        [DllImport("cfgmgr32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
        public static extern uint CM_Get_DevNode_PropertyW(uint devInst, ref DEVPROPKEY key, out uint type, [Out] byte[] buffer, ref uint size, uint flags);
        [DllImport("cfgmgr32.dll", ExactSpelling = true)]
        public static extern uint CM_Get_DevNode_Status(out uint status, out uint problem, uint devInst, uint flags);
        [DllImport("cfgmgr32.dll", ExactSpelling = true)]
        public static extern uint CM_Get_Parent(out uint parent, uint devInst, uint flags);
        [DllImport("cfgmgr32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
        public static extern uint CM_Query_And_Remove_SubTreeW(uint devInst, out uint vetoType, [Out] char[] vetoName, uint nameLength, uint flags);
        [DllImport("cfgmgr32.dll", ExactSpelling = true)]
        public static extern uint CM_Setup_DevNode(uint devInst, uint flags);
        [DllImport("cfgmgr32.dll", ExactSpelling = true)]
        public static extern uint CM_Reenumerate_DevNode(uint devInst, uint flags);
        [DllImport("cfgmgr32.dll", ExactSpelling = true)]
        public static extern uint CM_Disable_DevNode(uint devInst, uint flags);
        [DllImport("cfgmgr32.dll", ExactSpelling = true)]
        public static extern uint CM_Enable_DevNode(uint devInst, uint flags);
        [DllImport("cfgmgr32.dll", ExactSpelling = true)]
        public static extern uint CMP_WaitNoPendingInstallEvents(uint timeoutMs);
        [DllImport("cfgmgr32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
        public static extern uint CM_Get_Device_Interface_List_SizeW(out uint length, ref Guid interfaceClass, string deviceId, uint flags);
        [DllImport("cfgmgr32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
        public static extern uint CM_Get_Device_Interface_ListW(ref Guid interfaceClass, string deviceId, [Out] char[] buffer, uint length, uint flags);

        // ---- setupapi and newdev: choosing and installing a driver -----------------------------------------------------

        public const uint SPDRP_CLASSGUID = 8;
        public const uint SPDIT_CLASSDRIVER = 1;
        public const uint DI_ENUMSINGLEINF = 0x00010000, DI_FLAGSEX_ALLOWEXCLUDEDDRVS = 0x00000800;
        public const uint DICS_FLAG_GLOBAL = 1, DIREG_DEV = 1;
        public const uint KEY_QUERY_VALUE = 1, KEY_SET_VALUE = 2;
        public const int ERROR_NO_MORE_ITEMS = 259;

        [StructLayout(LayoutKind.Sequential)]
        public struct SP_DEVINFO_DATA
        {
            public uint Size;
            public Guid ClassGuid;
            public uint DevInst;
            public IntPtr Reserved;
        }

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        public struct SP_DEVINSTALL_PARAMS
        {
            public uint Size;
            public uint Flags;
            public uint FlagsEx;
            public IntPtr Parent;
            public IntPtr MsgHandler;
            public IntPtr MsgHandlerContext;
            public IntPtr FileQueue;
            public IntPtr ClassInstallReserved;
            public uint Reserved;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string DriverPath;
        }

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        public struct SP_DRVINFO_DATA
        {
            public uint Size;
            public uint DriverType;
            public IntPtr Reserved;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)] public string Description;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)] public string Manufacturer;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)] public string Provider;
            public System.Runtime.InteropServices.ComTypes.FILETIME Date;
            public ulong Version;
        }

        // SP_DRVINFO_DETAIL_DATA_W on x64, read by offset because its last member runs past the structure
        public const int DetailSize = 1584, DetailSection = 32, DetailHardwareId = 1576;

        [DllImport("setupapi.dll", SetLastError = true, ExactSpelling = true)]
        public static extern IntPtr SetupDiCreateDeviceInfoList(ref Guid classGuid, IntPtr parent);
        [DllImport("setupapi.dll", SetLastError = true, ExactSpelling = true)]
        public static extern IntPtr SetupDiCreateDeviceInfoList(IntPtr classGuid, IntPtr parent);
        [DllImport("setupapi.dll", SetLastError = true, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool SetupDiDestroyDeviceInfoList(IntPtr set);
        [DllImport("setupapi.dll", SetLastError = true, CharSet = CharSet.Unicode, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool SetupDiOpenDeviceInfoW(IntPtr set, string instanceId, IntPtr parent, uint flags, ref SP_DEVINFO_DATA data);
        [DllImport("setupapi.dll", SetLastError = true, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool SetupDiEnumDeviceInfo(IntPtr set, uint index, ref SP_DEVINFO_DATA data);
        [DllImport("setupapi.dll", SetLastError = true, CharSet = CharSet.Unicode, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool SetupDiSetDeviceRegistryPropertyW(IntPtr set, ref SP_DEVINFO_DATA data, uint property, byte[] buffer, uint size);
        // data is null (IntPtr.Zero) for the whole set
        [DllImport("setupapi.dll", SetLastError = true, CharSet = CharSet.Unicode, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool SetupDiGetDeviceInstallParamsW(IntPtr set, IntPtr data, ref SP_DEVINSTALL_PARAMS p);
        [DllImport("setupapi.dll", SetLastError = true, CharSet = CharSet.Unicode, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool SetupDiSetDeviceInstallParamsW(IntPtr set, IntPtr data, ref SP_DEVINSTALL_PARAMS p);
        [DllImport("setupapi.dll", SetLastError = true, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool SetupDiBuildDriverInfoList(IntPtr set, IntPtr data, uint type);
        [DllImport("setupapi.dll", SetLastError = true, CharSet = CharSet.Unicode, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool SetupDiEnumDriverInfoW(IntPtr set, IntPtr data, uint type, uint index, ref SP_DRVINFO_DATA driver);
        [DllImport("setupapi.dll", SetLastError = true, CharSet = CharSet.Unicode, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool SetupDiGetDriverInfoDetailW(IntPtr set, IntPtr data, ref SP_DRVINFO_DATA driver, IntPtr detail, uint size, out uint needed);
        [DllImport("setupapi.dll", SetLastError = true, CharSet = CharSet.Unicode, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool SetupDiSetSelectedDriverW(IntPtr set, IntPtr data, ref SP_DRVINFO_DATA driver);
        [DllImport("setupapi.dll", SetLastError = true, ExactSpelling = true)]
        public static extern IntPtr SetupDiOpenDevRegKey(IntPtr set, IntPtr data, uint scope, uint profile, uint keyType, uint access);
        [DllImport("newdev.dll", SetLastError = true, CharSet = CharSet.Unicode, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool DiInstallDevice(IntPtr parent, IntPtr set, IntPtr data, ref SP_DRVINFO_DATA driver, uint flags, [MarshalAs(UnmanagedType.Bool)] out bool reboot);
        [DllImport("newdev.dll", SetLastError = true, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool DiUninstallDevice(IntPtr parent, IntPtr set, IntPtr data, uint flags, [MarshalAs(UnmanagedType.Bool)] out bool reboot);

        // ---- winusb: asking the controller once ------------------------------------------------------------------------

        public const uint GENERIC_READ = 0x80000000, GENERIC_WRITE = 0x40000000;
        public const uint FILE_SHARE_READ = 1, FILE_SHARE_WRITE = 2, OPEN_EXISTING = 3, FILE_FLAG_OVERLAPPED = 0x40000000;
        public const int ERROR_FILE_NOT_FOUND = 2, ERROR_PATH_NOT_FOUND = 3, ERROR_ACCESS_DENIED = 5, ERROR_GEN_FAILURE = 31, ERROR_SHARING_VIOLATION = 32;
        public const int ERROR_SEM_TIMEOUT = 121, ERROR_BUSY = 170;
        public const uint PIPE_TRANSFER_TIMEOUT = 3;
        public const int UsbdPipeTypeBulk = 2;

        [StructLayout(LayoutKind.Sequential, Pack = 1)]
        public struct USB_INTERFACE_DESCRIPTOR
        {
            public byte Length, DescriptorType, InterfaceNumber, AlternateSetting, NumEndpoints, InterfaceClass, InterfaceSubClass, InterfaceProtocol, Name;
        }

        [StructLayout(LayoutKind.Sequential)]
        public struct WINUSB_PIPE_INFORMATION
        {
            public int PipeType;
            public byte PipeId;
            public ushort MaximumPacketSize;
            public byte Interval;
        }

        [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode, ExactSpelling = true)]
        public static extern IntPtr CreateFileW(string name, uint access, uint share, IntPtr security, uint disposition, uint flags, IntPtr template);
        [DllImport("kernel32.dll", SetLastError = true, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool CloseHandle(IntPtr h);
        [DllImport("winusb.dll", SetLastError = true, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool WinUsb_Initialize(IntPtr file, out IntPtr usb);
        [DllImport("winusb.dll", SetLastError = true, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool WinUsb_Free(IntPtr usb);
        [DllImport("winusb.dll", SetLastError = true, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool WinUsb_QueryInterfaceSettings(IntPtr usb, byte alternate, out USB_INTERFACE_DESCRIPTOR descriptor);
        [DllImport("winusb.dll", SetLastError = true, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool WinUsb_QueryPipe(IntPtr usb, byte alternate, byte index, out WINUSB_PIPE_INFORMATION pipe);
        [DllImport("winusb.dll", SetLastError = true, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool WinUsb_SetPipePolicy(IntPtr usb, byte pipe, uint policy, uint length, ref uint value);
        [DllImport("winusb.dll", SetLastError = true, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool WinUsb_WritePipe(IntPtr usb, byte pipe, byte[] buffer, uint length, out uint done, IntPtr overlapped);
        [DllImport("winusb.dll", SetLastError = true, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool WinUsb_ReadPipe(IntPtr usb, byte pipe, [Out] byte[] buffer, uint length, out uint done, IntPtr overlapped);

        // ---- the running programs: is one of DJI's at work ----------------------------------------------------------------

        public const uint PROCESS_VM_READ = 0x10, PROCESS_QUERY_INFORMATION = 0x400, PROCESS_QUERY_LIMITED_INFORMATION = 0x1000, SYNCHRONIZE = 0x100000;
        public const uint LIST_MODULES_ALL = 3;

        [DllImport("kernel32.dll", SetLastError = true, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool K32EnumProcesses([Out] uint[] ids, uint size, out uint used);
        [DllImport("kernel32.dll", SetLastError = true, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool K32EnumProcessModulesEx(IntPtr process, [Out] IntPtr[] modules, uint size, out uint needed, uint which);
        [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode, ExactSpelling = true)]
        public static extern uint K32GetModuleBaseNameW(IntPtr process, IntPtr module, System.Text.StringBuilder name, uint size);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true, ExactSpelling = true)]
        public static extern uint K32GetModuleFileNameExW(IntPtr process, IntPtr module, System.Text.StringBuilder name, uint size);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool MoveFileExW(string from, string to, uint how);
        public const uint MOVEFILE_REPLACE_EXISTING = 1, MOVEFILE_WRITE_THROUGH = 8;
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true, ExactSpelling = true)]
        public static extern IntPtr CreateBoundaryDescriptorW(string name, uint flags);
        [DllImport("kernel32.dll", ExactSpelling = true)]
        public static extern void DeleteBoundaryDescriptor(IntPtr boundary);
        [DllImport("kernel32.dll", SetLastError = true, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool AddSIDToBoundaryDescriptor(ref IntPtr boundary, byte[] sid);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true, ExactSpelling = true)]
        public static extern IntPtr CreatePrivateNamespaceW(ref SECURITY_ATTRIBUTES rights, IntPtr boundary, string prefix);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true, ExactSpelling = true)]
        public static extern IntPtr OpenPrivateNamespaceW(IntPtr boundary, string prefix);
        [DllImport("kernel32.dll", SetLastError = true, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool ClosePrivateNamespace(IntPtr handle, uint flags);
        [StructLayout(LayoutKind.Sequential)]
        public struct SECURITY_ATTRIBUTES { public int Size; public IntPtr Descriptor; public int Inherit; }
        [DllImport("kernel32.dll", SetLastError = true, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool ProcessIdToSessionId(uint id, out uint session);
        [DllImport("kernel32.dll", SetLastError = true, ExactSpelling = true)]
        public static extern IntPtr OpenProcess(uint access, [MarshalAs(UnmanagedType.Bool)] bool inherit, uint id);
        [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool QueryFullProcessImageNameW(IntPtr process, uint flags, System.Text.StringBuilder name, ref uint length);
        [DllImport("kernel32.dll", SetLastError = true, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool ReadProcessMemory(IntPtr process, IntPtr address, [Out] byte[] buffer, IntPtr size, out IntPtr read);

        // ---- Windows tells the service of a USB device that comes or goes --------------------------------------------------

        public delegate uint CM_NOTIFY_CALLBACK(IntPtr handle, IntPtr context, uint action, IntPtr data, uint size);

        // the last member is a union, its longest part 200 characters
        [StructLayout(LayoutKind.Sequential, Size = 416)]
        public struct CM_NOTIFY_FILTER
        {
            public uint Size, Flags, Type, Reserved;
            public Guid ClassGuid;
            public static CM_NOTIFY_FILTER Interfaces(Guid interfaceClass) { return new CM_NOTIFY_FILTER { Size = 416, ClassGuid = interfaceClass }; }
        }

        [DllImport("cfgmgr32.dll", ExactSpelling = true)]
        public static extern uint CM_Register_Notification(ref CM_NOTIFY_FILTER filter, IntPtr context, CM_NOTIFY_CALLBACK callback, out IntPtr handle);
        [DllImport("cfgmgr32.dll", ExactSpelling = true)]
        public static extern uint CM_Unregister_Notification(IntPtr handle);

        // ---- advapi32: the service's place in Windows ----------------------------------------------------------------------

        public const uint SC_MANAGER_CONNECT = 1, SC_MANAGER_CREATE_SERVICE = 2, SERVICE_QUERY_CONFIG = 1, SERVICE_QUERY_STATUS = 4, SERVICE_ALL_ACCESS = 0xF01FF;
        public const uint SERVICE_WIN32_OWN_PROCESS = 0x10, SERVICE_AUTO_START = 2, SERVICE_ERROR_NORMAL = 1;
        public const uint SERVICE_STOPPED = 1, SERVICE_START_PENDING = 2, SERVICE_RUNNING = 4;
        public const int ERROR_SERVICE_ALREADY_RUNNING = 1056, ERROR_SERVICE_DOES_NOT_EXIST = 1060, ERROR_SERVICE_CANNOT_ACCEPT_CTRL = 1061;
        public const int ERROR_SERVICE_NOT_ACTIVE = 1062, ERROR_SERVICE_MARKED_FOR_DELETE = 1072;

        [StructLayout(LayoutKind.Sequential)]
        public struct SERVICE_STATUS { public uint Type, State, Accepted, ExitCode, OwnExitCode, CheckPoint, WaitHint; }

        [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode, ExactSpelling = true)]
        public static extern IntPtr OpenSCManagerW(string machine, string database, uint access);
        [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode, ExactSpelling = true)]
        public static extern IntPtr OpenServiceW(IntPtr manager, string name, uint access);
        [DllImport("advapi32.dll", SetLastError = true, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool CloseServiceHandle(IntPtr h);
        [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode, ExactSpelling = true)]
        public static extern IntPtr CreateServiceW(IntPtr manager, string name, string shown, uint access, uint type, uint start, uint error, string command, string group, IntPtr tag, string needs, string account, string password);
        [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool ChangeServiceConfigW(IntPtr service, uint type, uint start, uint error, string command, string group, IntPtr tag, string needs, string account, string password, string shown);
        [DllImport("advapi32.dll", SetLastError = true, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool ChangeServiceConfig2W(IntPtr service, uint level, IntPtr info);
        [DllImport("advapi32.dll", SetLastError = true, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool QueryServiceConfigW(IntPtr service, IntPtr config, uint size, out uint needed);
        [DllImport("advapi32.dll", SetLastError = true, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool QueryServiceStatus(IntPtr service, out SERVICE_STATUS status);
        [DllImport("advapi32.dll", SetLastError = true, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool StartServiceW(IntPtr service, uint count, IntPtr arguments);
        [DllImport("advapi32.dll", SetLastError = true, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool ControlService(IntPtr service, uint control, out SERVICE_STATUS status);
        [DllImport("advapi32.dll", SetLastError = true, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool DeleteService(IntPtr service);

        // ---- starting the one step with rights, the window, the console --------------------------------------------------

        public const uint SEE_MASK_NOCLOSEPROCESS = 0x40, SEE_MASK_NOASYNC = 0x100;
        public const int ERROR_CANCELLED = 1223, ERROR_TIMEOUT = 1460;
        public const uint WAIT_OBJECT_0 = 0;

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        public struct SHELLEXECUTEINFO
        {
            public uint Size;
            public uint Mask;
            public IntPtr Window;
            public string Verb;
            public string File;
            public string Parameters;
            public string Directory;
            public int Show;
            public IntPtr Instance;
            public IntPtr IdList;
            public string Class;
            public IntPtr ClassKey;
            public uint HotKey;
            public IntPtr Icon;
            public IntPtr Process;
        }

        [DllImport("shell32.dll", SetLastError = true, CharSet = CharSet.Unicode, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool ShellExecuteExW(ref SHELLEXECUTEINFO info);
        [DllImport("kernel32.dll", SetLastError = true, ExactSpelling = true)]
        public static extern uint WaitForSingleObject(IntPtr h, uint ms);
        [DllImport("kernel32.dll", SetLastError = true, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool GetExitCodeProcess(IntPtr h, out uint code);
        [DllImport("kernel32.dll", SetLastError = true, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool SetDefaultDllDirectories(uint flags);
        [DllImport("kernel32.dll", SetLastError = true, ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool AttachConsole(uint processId);
        [DllImport("kernel32.dll", SetLastError = true, ExactSpelling = true)]
        public static extern IntPtr GetStdHandle(int which);
        [DllImport("kernel32.dll", SetLastError = true, ExactSpelling = true)]
        public static extern uint GetFileType(IntPtr h);
        [DllImport("dwmapi.dll", ExactSpelling = true)]
        public static extern int DwmSetWindowAttribute(IntPtr window, uint attribute, ref int value, int size);
        [DllImport("user32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
        public static extern IntPtr FindWindowW(string className, string title);
        [DllImport("user32.dll", ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool SetForegroundWindow(IntPtr window);
        [DllImport("user32.dll", ExactSpelling = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool ShowWindow(IntPtr window, int show);
    }
}
