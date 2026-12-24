// The one-time setup of a DJI controller with a screen on Windows (docs/wip/rc2-setup.md): Windows gives the controller's
// stick channel no driver Chrome can use, or DJI Assistant 2's own. ShramkoControllerSetup.exe (tools/rc-setup/) puts
// Windows' own driver on it once; from then on the page opens the channel by itself. A small part of it stays on the computer and
// hands the channel to DJI's own programs while one is open (version 1.1.0). The page only links to this one
// version of the program, by its release tag, never to "latest".
//
// `bytes` and `sha256` name the one published file (tools/rc-setup/README.md, Making a release); while they are empty the
// page shows the program's name and version without them.
export interface RcSetup { readonly version: string; readonly file: string; readonly url: string; readonly bytes: number; readonly sha256: string }

const VERSION = '1.1.0';
const FILE = 'ShramkoControllerSetup.exe';

export const RC_SETUP: RcSetup = {
    version: VERSION,
    file: FILE,
    url: `https://github.com/AndriiShramko/ShramkoGSFPV/releases/download/controller-setup-v${VERSION}/${FILE}`,
    bytes: 222720,
    sha256: '317f3ca484b4790ac4436425973280e1c77f20c295fb7616511f19e4340c6e33'
};

/** "1.1.0, 1.2 MB": the version and, once the release is out, the size. */
export function setupFacts(s: RcSetup = RC_SETUP): string {
    return s.bytes > 0 ? `${s.version}, ${(s.bytes / 1e6).toFixed(1)} MB` : s.version;
}

export type SystemName = 'windows' | 'linux' | 'other';

interface NavLike { userAgentData?: { platform?: string }; platform?: string; userAgent?: string }

/** The computer's system as far as a refused USB channel needs it: Windows wants a driver, Linux access rights. */
export function systemOf(n: NavLike | undefined = globalThis.navigator as unknown as NavLike | undefined): SystemName {
    const hint = n?.userAgentData?.platform;
    const all = hint || `${n?.platform ?? ''} ${n?.userAgent ?? ''}`;
    if (/^Win|Windows/i.test(all)) return 'windows';
    if (/CrOS|Chrom(e|ium) OS|Android/i.test(all)) return 'other';
    return /Linux/i.test(all) ? 'linux' : 'other';
}

/**
 * Linux: the udev rule that lets the logged-in user open the controller (the rule of
 * github.com/rusty407/dji-rc2-linux-joystick, 70-rc2-joystick.rules; it sorts before 73-seat-late.rules, or uaccess does
 * nothing). One line to paste into a terminal; `product` is the controller's USB product id.
 */
export function udevLine(product: number): string {
    const id = product.toString(16).padStart(4, '0');
    return `echo 'SUBSYSTEM=="usb", ENV{DEVTYPE}=="usb_device", ATTR{idVendor}=="2ca3", ATTR{idProduct}=="${id}", TAG+="uaccess"' | sudo tee /etc/udev/rules.d/70-dji-controller.rules && sudo udevadm control --reload`;
}
