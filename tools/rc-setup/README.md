# Shramko controller setup

`ShramkoControllerSetup.exe`: one window, one green button. It lets the browser read the sticks of a DJI RC 2 on Windows,
so the controller flies in ShramkoGSFPV, and DJI's own programs keep working beside it. Run it once. One small part stays on
the computer: it hands the controller to a DJI program when one is opened, and back when it is closed.

## Why it is needed

The DJI RC 2 tells its sticks on a USB channel of its own (interface class FF.43.01). Chrome can open such a channel by
itself, but on Windows only when the channel uses Windows' own USB driver (WinUSB). Windows does not put it there: the
channel has no driver, or DJI's when DJI Assistant 2 is installed. With DJI's driver Chrome refuses the page
(`NetworkError ... Unable to claim interface`). Without a driver it says nothing at all: `claimInterface` stays open until a
driver comes, so a page needs a time limit of its own there.

## What it does

1. Connect the controller with its USB cable and switch it on. The window says "DJI RC 2 found".
2. Press "Set up my controller". Windows asks once for permission: "Yes".
3. The program installs its small part, puts Windows' own driver on the stick channel, asks the controller once for its
   sticks, and says "Done. Go back to the browser: the simulator connects by itself."

After that there is nothing to do any more:

- A DJI program is opened (DJI Assistant 2, for example): the controller is its own, exactly as without this program.
- It is closed: the simulator gets the controller back, and an open page goes on by itself.
- DJI Assistant 2 is installed only later: the same holds from its first start.

A computer that was set up with version 1.0.0 needs one more press of the same button; the window says "One more step".

## What it changes

- The driver of the controller's stick channel: `winusb.sys` through `C:\Windows\INF\winusb.inf`, part of Windows and signed
  by Microsoft. The program brings no driver along and downloads nothing.
- One value beside it, `DeviceInterfaceGUIDs` = `{7D3B0E52-6C1E-4B0B-9B8A-2F1D6E4C9A10}`, the name under which a browser finds
  the channel.
- Nothing in the controller. The only thing sent to it is the question "where are your sticks" (DUML set 06, id 01, no
  content).
- The part that stays (below): a Windows service, its folder, and an entry in Windows' list of apps.
- A log without serial numbers, written by the window: `%LOCALAPPDATA%\ShramkoControllerSetup\log.txt`. It is the only thing
  that "Undo" leaves. The step with rights writes no file outside the folder of the part that stays.

It touches only the USB devices 2CA3:1021 (DJI RC 2) and 2CA3:1020, and of those only interfaces of class FF.43.01. Drones and
goggles (2CA3:0020) and every other device are refused, also when named on the command line. No network, no telemetry. The
window runs without rights; only the step itself asks for them.

## The part that stays

The stick channel can have one driver at a time: DJI's, or the one the browser needs. The service "Shramko controller setup"
changes it over, so nobody has to think of it.

| | |
|---|---|
| Service | `ShramkoControllerSetup`, starts with Windows, the same exe with `--service`, account LocalSystem with two privileges (`SeLoadDriverPrivilege`, `SeChangeNotifyPrivilege`) |
| Folder | `%ProgramFiles%\Shramko Controller Setup`: the exe and its log (`log.txt`, `log-old.txt`, no serial numbers, 256 KB each at most). Only Windows and administrators can change it; the installer and the service check that and stop when it is not so |
| List of apps | "Shramko controller setup"; its "Uninstall" is the program's "Undo" |

**What it goes by.** It takes no input: no network, no pipe, no settings file, no command. It looks at the connected
controllers and at the running programs. With no controller connected it sleeps until Windows tells of a new USB device.

**When DJI is at work.** Any program from a folder `DJI Product` (where DJI Assistant 2 lives) counts while it runs. A program
from another folder counts when its file names DJI as the maker and it has a USB library loaded (`libusb...dll`): DJI Studio, a
video editor that stays in the background for days, has none and does not count. The name of a file never counts. Services do
not count, and neither do `DJIService.exe` and `DJIServiceCore.exe` of DJI Assistant 2, which have no window and can stay behind:
with only them left, the service takes the controller back when they do not have it open.

**What it never does.** It never ends or closes a program and never takes a channel that a program has open: a firmware update
may be running. Then it waits and looks again. While a DJI program runs, a controller that restarts stays DJI's. After a restart
of the controller with only a background part left it waits half a minute. After six turns within a minute it rests with DJI, and
after an error too: the driver does not go back and forth.

**What it leaves alone.** A driver that another program put on the channel (Zadig, for example), and a channel that somebody
switched off in Device Manager.

## Good to know

Seen in the rehearsal (below) on Windows Server 2025 and 2022 with Chrome 159 and a virtual controller:

- After the setup nothing has to be unplugged and the page need not be loaded again. A page that is still trying gets the
  channel by itself.
- The setup stays: after the cable was out and in, the channel opens with no program run. The same in another USB socket, also
  for a controller without a USB serial number and for a second controller: the service sets them up by itself.
- A browser tab that has the channel open keeps it. "Undo" then says that the controller is in use, and changes nothing. A DJI
  program that is opened meanwhile waits until the page lets go; the simulator's page does so by itself when its tab is not in
  front, or when another window is in front of it and the sticks are still.
- Now and then Chrome misses a controller at the moment it is plugged in and does not list it. Cable out and in helps.
- A controller with two stick channels (2CA3:1020) is done channel by channel. When the second one is in use, fails, is
  unplugged or needs a restart, the window says how many channels are done and what to do. The service finishes the rest by
  itself when it can, "Try again" does it at once, "Undo" takes back what was done. One channel is enough to fly, because the
  page tries both; the window says so when the controller answered on it.

## Undo

The small "Undo" in the window, or "Uninstall" beside "Shramko controller setup" in Windows' list of apps. Both do the same:

- The channel's entry is removed and Windows chooses again: DJI's driver when DJI Assistant 2 is installed, otherwise none, as
  on a new computer. This also goes for controllers that are not connected: Windows keeps an entry for each, and for a controller
  without a serial number one for every USB socket.
- The service, its folder and the entry in the list of apps are removed. A second "Undo" finds nothing.
- When a program has the controller open, nothing is changed and the window says so.
- It takes back Windows' own driver whoever put it on the stick channel: the program cannot tell its own setup from the same
  choice made by hand in Device Manager. Any other driver (DJI's, or one made with Zadig) it leaves alone.

Use a version 1.1 or later for it. The "Undo" of version 1.0.0 does not know the service, which then sets the controller up again.

## Command line (for tests)

| Command | What | Exit code |
|---|---|---|
| `--status` | what is connected, as JSON; changes nothing, needs no rights | 0, or 2 when no controller is connected |
| `--setup --quiet` | the setup without a window, JSON | 0 done, 2 no controller, 3 not started as administrator, 4 not done (`outcome`, `why`) |
| `--undo --quiet` | the Undo without a window, JSON | the same |
| `--uninstall` | the window, with "Undo" pressed at once (the list of apps calls this) | |
| `--device <instance id>` | with one of the first three: only this stick channel; the part that stays is left as it is | 4 when it is not one |
| `--lang en\|es\|pl\|ru` | the window in this language | |

`outcome` is one of `done`, `already`, `silent` (set up, no answer from the controller yet), `in-use-by-browser` (set up, the
browser took the channel first), `with-dji` (set up, a DJI program has the controller now), `undone`, `nothing-to-undo`,
`no-controller`, `not-elevated`, `not-allowed`, `busy`, `unplugged`, `restart`, `no-winusb-inf`, `failed` (the driver from before is back), `failed-driver-not-back`, `partly`,
`part-not-installed` (nothing was changed), `part-not-removed`, `bad-arguments`. `changed` says whether this run changed anything, also when it did not finish.

`partly` (exit code 4): some stick channels are done and the job stopped at the next one. `part` then has `done` and `of` (the
count), `stoppedBy` (`busy`, `failed`, `failed-driver-not-back`, `unplugged` or `restart`) and `usable` (every connected
controller gives its sticks already).

`verdict` of `--status` is one of `no-controller`, `needs-setup`, `one-more-step` (set up by version 1.0.0), `ready`, `with-dji`,
`changing-over`. `service` tells of the part that stays, `dji` of DJI's programs.

From PowerShell pipe the output (`... --status | Out-String`), or it does not wait for a program with a window.

## Build

Needs the .NET SDK (9 or later) on any Windows; runs on Windows 10 1903 or later and Windows 11, x64, with nothing to install
(.NET Framework 4.8 is part of them).

```
dotnet build tools/rc-setup/ShramkoControllerSetup.csproj -c Release
dotnet run --project tools/rc-setup/test
```

The result is one file, `tools/rc-setup/bin/Release/net48/ShramkoControllerSetup.exe`. The compiler and the reference
assemblies are pinned (`packages.lock.json`), so the same sources give the same bytes on another computer; the workflow
`rc2-rehearsal` builds it on two Windows versions and compares.

## Check a download

```
certutil -hashfile ShramkoControllerSetup.exe SHA256
```

The number must be the one in the release notes and in `apps/fly/src/devices/rc-setup.ts`.

## Known limits

- **A file planted beside the program.** .NET Framework reads `ShramkoControllerSetup.exe.config` from the folder of the exe
  before the first line of the program runs, and such a file can name a .NET library in the same folder to run inside it, also
  in the part that has rights after "Yes". Nothing in the program can prevent that. It takes two extra files with fitting
  names in the folder of the exe, usually Downloads: from a web page that got the person to save both, or from a program that
  already runs as this person. Windows' own libraries are not taken from there. For the careful: move the exe into a new, empty
  folder and start it there. The thorough repair, a part with rights that does not use .NET Framework, is open.
- **The part that stays** runs from its own folder, which only administrators can write, so the point above is not true for it:
  nobody without rights can put a file beside it. What an ordinary person's program can do to it: pretend to be a DJI program
  (a folder named `DJI Product`), and the channel goes to DJI's side while it runs. That stops the simulator, nothing more.
- **Which programs count as DJI's** is a rule, not a list. A DJI program outside `DJI Product` that has its USB code built in,
  without a `libusb` file, would not be noticed, and it would not see the controller until Undo. We know of none; nobody has
  looked at every DJI program.
- **DJI Assistant 2 itself** has not been tried, only a stand-in that uses libusb-win32, the driver kind that DJI Assistant 2
  brings. The same is true for a real controller.
- **Not signed.** The exe has no publisher's signature, so Windows may warn about an unknown publisher; the SHA-256 above is
  the only proof that the file is ours.

## Making a release

1. Take the file only from a green run of `rc2-rehearsal` on `main`: artifact `ShramkoControllerSetup`, with its SHA-256.
   Never from a branch or a pull request, never a file that somebody sends.
2. Build the same commit on another computer (see Build) and compare: `certutil -hashfile` must give the same number. If it
   does not, nothing is published.
3. The same number stands in `apps/fly/src/devices/rc-setup.ts` on `main`, so the page and the release name one file.
4. Tag that commit of `main` with `controller-setup-v<version>`. The release has the exe alone, unpacked; its notes give the
   SHA-256, the commit and the run, link `LICENSE`, and say that the exe is not signed and how to check it.
5. Download the file from the published release and check its SHA-256 once more. A published file is never replaced: a repair
   gets a new version, a new tag and a new number in the page.

## The rehearsal

`rehearsal/` proves the program on GitHub's Windows machines (`.github/workflows/rc2-rehearsal.yml`), never on a person's
computer: `virtual-controller.mjs` plays a DJI RC 2 over USB/IP, Windows sees a real USB device, the machine's own Google
Chrome opens it, and `run.mjs` goes through the story step by step (refused, set up, the same page opens the channel, cable out
and in, Undo, another program's driver on the channel, the cable pulled in the middle, other DJI devices, two controllers, a
controller with one of its two channels in use, the window in four languages). A second run without the program must go red.

`turns-steps.mjs` has the steps of the part that stays: a stand-in for a DJI program (`stand-in/StandIn.cs`, nothing of DJI's is
in it) opens the channel through libusb-win32 and asks for the sticks, while the page wants them too; the controller restarts
meanwhile, a background part stays behind, the driver is installed only later, the service is stopped and started; what is
installed and removed is compared with the computer before; version 1.0.0 is downloaded and upgraded. With the service stopped
the stand-in must get nothing, so that run must go red.

`site-step.mjs` opens a release build of the simulator with the same controller, picks it in Chrome's own list with the mouse, runs the program beside the open page and looks whether
the page goes on by itself: once with no driver on the stick channel (Chrome leaves the page without an answer) and once with
another program's driver on it, as DJI Assistant 2 leaves it (Chrome refuses with `NetworkError`). There the stand-in is then
opened in front of the page and closed again, twice. By hand: Actions, rc2-rehearsal, `site_ref` = the branch; on a push of the lane: `[site]` or
`[site:<branch>]` in the commit message.

Limits: DJI Assistant 2 itself was never run there, only the stand-in; the machines are Windows Server, not Windows 10 or 11 at home; the controller is virtual; they run as administrator, so
Windows' question for permission is never asked there; the driver of the step "another program's driver" is libusb-win32's own
`libusb0.sys`, not the file DJI Assistant 2 brings.

All texts of the window are in `src/Texts.cs`, one place for each text with its four languages.
