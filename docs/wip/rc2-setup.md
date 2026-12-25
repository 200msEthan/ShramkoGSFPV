# RC 2: one-time setup, then the page finds it by itself (lane rc2-page, 2026-12-24)

Owner: "so that my RC controller works at once ... for all users ... everything needed got installed, connected, opened"
(lead's contract `E:/dev/rc2-work/contract.md`). His report R-20261224-0001: Chrome refused the stick channel, he pressed
"Fly with this controller" nine times. The Windows program is another lane (`tools/rc-setup`); this file is the page.

## Status
- [x] 1 known controller, stick directions proven on his record: `known-devices.ts` `dji-rc-2`, `rc2-known.test.ts`
- [x] 2 source: several FF.43.01 channels, "differs", return after a replug: `dji-rc2-source.ts`
- [x] 3 page: DJI button, watch, setup screen, quiet old helper, texts in 4 languages, dead code removed
- [x] 4 tests with negative controls (below)
- [x] 5 probes on GitHub, screenshots looked at; the page with the real program and real Chrome on Windows (below)
- [x] 5a the independent review's findings (`E:/dev/rc2-work/review-page.md`), see "After the review"
- [x] 6 `bytes` and `sha256` of 1.0.0 in `apps/fly/src/devices/rc-setup.ts` (live since 2026-12-24)
- [x] 7 version 1.1.0, the page's side: DJI's own programs keep working, see "Version 1.1.0"
- [ ] 8 lead: `bytes` and `sha256` of 1.1.0 in `rc-setup.ts` (0 and '' until its release is out; the live check `rc-setup-file` is red until then)

## The flow
1. Controls, no controller in use: two equal green buttons. "Connect my controller" (HID chooser, then the DJI chooser, as
   before) and "DJI RC 2 or another DJI controller with a screen" (DJI's USB chooser with the first press).
2. `ui/radio.ts` `openDji` starts `DjiWatch` (`devices/dji-connect.ts`): `getDevices()`, open, claim, first sticks. Again
   after 1 s, and at once on `navigator.usb` 'connect' and the window's focus. The device is asked for anew each time: the
   old USBDevice may be stale after the driver change, or still right.
3. Sticks: the check screen ("Recognised: DJI RC 2"), Fly. No wizard.
4. Not yet: `ui/rc-setup-panel.ts` in place of the choice, by what is wrong: `setup` (Windows, refused), `taken` (the same in a
   browser it has flown in), `rights` (Linux,
   the udev line), `busy` (other systems), `silent` (channel ours, no sticks: switch it on), `differs` (another layout: send
   the list). The watch goes on under it and opens the check screen by itself. The press on the download (or 2 min of `setup`) brings one line about Windows' blue window for a new program.
5. Later visits: a saved setup flies on load (`app/input.ts` resumeInput, as before). Nothing saved but granted: the
   Controls screen opens the check screen with no press (`autoFind`), also when the controller is plugged in later.
6. In flight: unplugged or lost, the source looks for the same vendor and product once a second and goes on with the same
   reader, as a gamepad does. The motors are off by the stale rule and stay off with the sticks in the centre: the return
   resets the pilot that would start them by itself (below); the pilot starts them with the stick.

## Decisions
- A claim that says nothing for 1.5 s counts as refused and is kept. On a Windows computer without DJI Assistant 2 the channel
  has no driver at all, and Chrome 159 then neither takes nor refuses the claim until a driver comes; then it takes it. A
  page that awaits the claim would show nothing.
- Answers that come later than the page's 100 ms limit (a scan still loading, a slow computer) are not "switch it on": the
  screen stays on "opening" and the watch looks again.
- On the page 2CA3:1021 is called "DJI RC 2", whatever name USB gives it; the report keeps the USB name, serial number cut.
- One choice screen, one setup screen, no button that can only fail again. The setup is a view of its own, so that it fits
  the first screen; "Fly another way" leads back.
- The download is a plain link to one version by its release tag, never "latest", in a new tab: a failed download leaves
  the page and the picked controller as they are. The page cannot check the file's SHA-256 itself (a browser download); it
  shows size and hash (tooltip) once the lead fills them.
- RC 2 matched by the name the page's own source gives ('DJI RC 2'), six axes, no buttons: the RC 3 has the same USB id.
  Other products (2CA3:1020 "C5") are tried the same way and get the wizard: their layout was never measured by us.
- Saved RC 2 setups stay as they are and get no "use the known setup" question (`keepSaved`): it would stop a flight that
  starts by itself today, and the wizard measured the same channels.
- 2CA3:0020 (drones and goggles) is never opened, even if it shows such a channel.
- The old helper program has no button of its own. It is tried quietly when a saved RC 2 setup exists, and only when Chrome will not
  ask anything; where Chrome would ask, the setup screen offers it ("Version 1.1.0").
- Serial numbers: `maskSerial` on every USB name (`_SN:...`, `Goggles3-...`); an unknown answer goes into the report as hex
  with runs of 6 or more letters and digits cut out, and frames nobody asked for only by their header (they carry names).
- The report says how far it got: `Steps: picked 0.0 s, claim refused (NetworkError) 0.1 s x14, channel open ...`; the same
  steps are in the page's trail (`dji: ...`).

## After the review
- No motors by themselves after a return, whatever the source. The centred pilot and a lesson's pilot ask for the motors again
  when the model drops out (meant for a short stall and a hidden tab), so a controller that was gone started them with the
  sticks untouched. One place stops it, `InputHost.stopMotors()` (now also for a running lesson), with two triggers:
  `Controls.onReturn` (a radio or gamepad silent for `GONE_MS` 500 ms, an estimate, added up from the page's own
  frames, so its standstill is none of it: gamepad unplugged and back, a HID radio out of range, the old helper, the RC 2) and the RC 2's own "back" for the controller in use, which also
  holds where frames are slower than 80 ms and silence cannot be told from the page's stall. Not counted: paused time that began
  while the source was heard (Controls and Switches borrow the frames), a hidden tab, a page that stood still.
- The fault was older than the RC 2 work for gamepads: a pad that left the browser's list and came back did the same.
- `findSavedRc2` gives a claim 1.5 s (`CLAIM_MS`), then gives it back when it comes and lets the next source be looked for.
- The setup screen on Windows cannot tell "never set up" from "another tab has it". The line about other tabs comes at once when
  this browser has a saved RC 2 setup, else with the help line. "Write to us" is on every kind but `differs` (its own button).
- The flight's own controller picked again goes to its check screen over the same source; lost at that moment, its source gets
  3 s to take it back (the pick gave Chrome's permission), else it is ended while the
  pick is tried, and looks again when the pick is given up.
- An `open()` that was let go no longer closes the device: it may have another owner.
- `differs` looks again every 5 s: an answer of another kind may be a controller that still starts up.
- Names: also runs of 10 or more letters and digits with 4 or more digits are cut (estimate of a serial number's form).
- The setup program speaks the language of Windows, the page its own: step 2 names the green button without its label, the line
  about DJI's programs names "Undo" by the page's word with the English one in brackets.
- Chrome missed a plug-in once in the rehearsal: the DJI button's hint and the "not connected" line say to take the cable out and
  put it in again.

## Version 1.1.0: DJI's own programs keep working
Owner, 2026-12-24: the setup must not cost anybody DJI's own programs, and nobody should have to think of it. Only one program can
have the stick channel. The setup program's service (`tools/rc-setup`) changes the driver over while a DJI program is open; Windows
refuses that while a browser holds the channel, so the page lets go by itself (`devices/dji-away.ts`).
- When: the page is not in front (tab hidden, or the window without the keyboard) for `AWAY_MS` 1 s with the motors off; for
  `AWAY_PAUSED_MS` 10 s (estimate) when the flight was paused with the motors on. Never while the motors run and the flight goes on.
- In view but not in front there is one condition more: no stick or dial has moved for `STILL_MS` 3 s. A pilot in goggles, or one who
  streams, flies there with another program in front and cannot click; whoever starts DJI Assistant 2 moves no stick. Moved means
  further than `RC2_STILL` 53 of 660 from where it stood, the pilots' own deadband (0.08); the owner's RC 2 at rest says exactly 1024 (685
  answers, no noise). In a look a stick within 53 of the centre has not moved, wherever it was let go: seen on its way through the centre, a
  slow push would seem to rest there, and its way on would start the motors.
- Let go in view, the page looks every `PEEK_EVERY_MS` 3 s after the end of the last look (`DjiRc2Device.peek`): open, five answers
  (at most `RC2_PEEK_MS` 0.5 s), closed when nothing moved. The gap leaves the setup program's service, which looks once a second, room to
  hand the channel over. A stick moved: read on with no click. Refused, unplugged, switched off: quiet, the same pace. A hidden tab
  is not looked at.
- A look sends nothing but the stick request, a question the controller only answers; there is no command that switches anything on. The
  requests' numbers go on from look to look, so an answer left over in the controller is not taken for a new one.
- The push that brings it back starts no motors, wherever on its way it is first read: after `InputHost.stopMotors()` (a return, a
  replug, the course editor) nothing starts before the sticks have rested in the centre for `REST_MS` 0.2 s (`RestFirst` in
  `play/lesson-pilot.ts`, one for the centred pilot and a lesson's). In the from-zero style a throttle anywhere from the bottom to the
  middle is at rest: it has no spring; the same when its pilot chose the centred style by hand (`Profile.throttleRest`). Easy play and the
  touch sticks never go through `stopMotors()`, and another input ends the wait (`InputHost.use`).
- A worn stick does not rest at 0. Up to 0.15 off the centre (`TUNING.CENTRE_TOL`) it is at rest once it has stood still for 0.5 s, but a push
  slow enough looks like that too: with this alone, single pushes of 4 s and longer started the motors (a model of the rule, 90 pushes for
  each length). So out of such a rest only a quick move counts: two times 0.05 with less than 0.25 s between. A push at one speed is either never
  still or never quick; none of 1344 pushes of 0.2 to 60 s in four shapes starts them (`app-rest-first.test.ts`). What still does: a
  push that waits 0.5 s within 0.15 of the centre and goes on quickly, or takes 0.2 s through the centre; to the page those are two.
  While a stick rests further off than 0.15 nothing starts after a stop.
- Why 10 s: after a return the motors stay off, so a drone paused in the air falls when the flight goes on. A message read in another
  tab must not cost that. "The motors ran" is what was true when he turned away: a hidden tab stops them by itself.
- How: `DjiRc2Device.rest()` closes the channel and the device and looks for nothing; `lookAgain(0)` takes them back at once when the
  page is in front again, through the return that a replug uses, so the motors stay off by the same rule. It holds for the flight, the
  check screen and any other reader (`djiReading`). The watch of the setup screen goes on: the program's own window is in front then.
- Nobody hears an alarm: `onBack(quiet)` says nothing on the flight view when the motors were off; with them on it says that they stay
  off. While the page is in view but not in front, the start card (`Controls.view().away`) and the check screen say "Hold a stick
  out for about three seconds, or click here, and it goes on" instead of how to start. A flick between two looks is not seen (out and back in
  1 s: 20 of 62 moments, the review's count), so the words ask for a stick held. Not on the bus: no such words, a stick would not help.
- It starts before the page looks for the controller of last time (`resumeInput`), so a controller opened while a heavy scan loads is let go
  too; until the flight is there nobody flies (`letGoWhenAway`).
- A page that still looks for the return of a controller (refused, or lost) and is in view behind another window rests and looks every 3 s as
  well: `stillMs` is Infinity while nothing is read.
- Two controllers of a kind: the same USBDevice object, after a replug the one with the same serial number, else the first.
- Back, and the same for `RC2_TAKEN_MS` 2.5 s without a change (Windows may be handing the channel over meanwhile): refused, or a claim
  without an answer: "A DJI program or another tab may be using the controller ...", in the same places, with Controls for the
  rest; not on the bus or silent, also after that word: lost like after an unplug.
- The setup screen in a browser that has a saved RC 2 setup is `taken`. "Saved" does not say how it flew there, so the words hold in every
  case, and the setup is a button on the same screen: a DJI program or another tab has it (with 1.0.0 set up it can only be a tab: DJI's
  programs cannot have the channel there); or Undo was pressed; or it flew with the old helper program and DJI's own driver has always been
  there. The first two sentences lead the one, the button the others. A claim without an answer means no driver at all: `setup` at once.
- DJI Assistant 2 leaves DJIService.exe running when its window is closed, and that can keep the controller; the setup program's service does
  not take it by force (a firmware update may be running) and gives it back when that part ends, or 30 s after the window was closed if it lets
  go (the lead, 2026-12-24). So both places say: still nothing after a minute, and no update is running: restart the computer
  (`usb.rc2.hidden`; a restart in the middle of an update can harm the controller). Not on the
  `busy` screen: that part is a Windows program.
- The link "I want to keep DJI Assistant 2 working" is gone: 1.1.0 keeps it working. But a pilot of the old helper can be back at Chrome's
  question (Chrome takes back permissions not used for long, and a newer Chrome asks where an older one did not; from memory, not
  measured), and then the page never tried and said nothing. So `HelperWatch` reports it (`mayAsk`) and the setup screen offers "I use the
  older helper program: connect to it"; only that press may make Chrome ask. Without a saved setup there is no such offer.
- `rc-setup-release.test.ts` is red until `bytes` and `sha256` of the published program stand in `devices/rc-setup.ts`: the train's `vitest`
  gate stops a page whose download leads to nothing.
- Playwright keeps every page "in front" (focus emulation), so a probe has to play the window's focus: see `later` in `rc2-probe.mjs`.

## Checks
Fake controller: `tools/bench/test/helpers/fake-dji.ts`. Unit tests: `app-rc2-setup.test.ts` (46), `app-source-return.test.ts` (39: every source gone and back, three modes, another window in front),
`app-dji-away.test.ts` (22: when the page lets go, and how), `app-rc2-return.test.ts` (27: the push that brings it back, who holds the
channel, under a faked clock), `app-rest-first.test.ts` (36: sticks that do not rest at 0, every kind of pilot after a stop),
`app-rc2-hud-words.test.ts`, `rc2-known.test.ts` (6),
and the changed `app-connect`, `app-usb-look`, `app-dji-rc2-bridge`, `app-dji-rc2-lna`, `app-usb-look-goggles`,
`app-usb-look-goggles-review`. Negative controls against aa5f5453: known-devices.ts 9 tests fail, dji-rc2-source.ts 7,
usb-look.ts 5, radio.ts with usb-look-block.ts and usb-look.ts 9. Later tests: against 53f3bcf5 3 fail, against ea0312fe 5. After the review, against e26bc23a:
controls.ts with input.ts 17, controls.ts alone 11, the other sources and texts 12.
Probes on GitHub's Linux machines (`cloud_pages.py`), run 51605773954 on b0b795ce: `rc2-probe.mjs usb,refused,later` 19 of 19,
`shots` 41 of 41 (1920x1080, 1366x768, 844x390; en, ru), `bridge,bridge-lna` 15 of 15, `connect-probe.mjs` 15 of 15. The
machines have no graphics card: `RC2_NO_GPU=1` makes the flight draw less, else the stick answers come too late.
After the review: run 51613490765 on 1f526e95: `usb,refused,later` 23 of 23 (`later` flies first: armed before the unplug, 0 of
57 looks armed in the 3 s after the return, the stick starts the motors again), helper 15 of 15, connect 15 of 15, shots 41 of
41; run 51614839172 on 1c5591ef: shots 43 of 43 (also the screen after the press on the download). Negative control of the
probe, run 51613561602, the same page with controls.ts and input.ts of e26bc23a: 15 of 16, red only at
`later.motorsStayOffAfterReturn` (armed in 55 of 57 looks).
Before the review, real Chrome 159 on Windows Server 2025, a virtual RC 2 and the real setup program (the other lane's `rc2-rehearsal.yml` with
`site_ref` = b0b795ce), run 51605683008, job `simulator`: one press, the controller picked in Chrome's list, the setup screen,
the program run with `--setup --quiet`, the check screen on the same page by itself, and on a later visit with no press.

Version 1.1.0, on 54882f4a: run 51634881938: `usb,refused,later` 31 of 31 (the window behind another: given back after 1.24 s, frames
again 4 ms after the return; the same with a real tab in front and the browser's own focus; 11 s in flight: kept), `usb,shots` 54 of
54. Today's page (3d962cd9) under the same probe, run 51634954698: 28 of 31, red at `later.awayLetsGo`, `later.realTabInFrontLetsGo`,
`later.takenSaysSo`. Helper and connect probes on 9612a9dc, run 51633886398: 15 of 15 and 13 of 13.

In view behind another window, on 2c6cc397: run 51638551118: `usb,refused,later` 33 of 33 (let go after 1.24 s, two looks of 40 and 36 ms
with 3.21 s between them on the probe's own USB device, back 2.98 s after the stick was moved, armed in 0 looks of 1.5 s with the stick
held out); shots 54 of 54, run 51639418440. The page of c67182db under the same probe, run 51639335045: 28 of 33, red at
`later.awayLetsGo` (the words), `later.awayShortLooks`, `later.awayStickBringsBack` and the two checks that fly after it.

After the second review, on 600cf013: run 51645935758: `usb,refused,later` 34 of 34 (new: `later.undoneFindsTheSetup`; the stick that brings
it back is read on its way, 0 looks armed), `usb,shots` 54 of 54. The reviewed page c3dec8ac under the same probe, run 51647638187: 30 of 34, red at
`later.awayStickBringsBack` (24 looks with the motors armed by that push), `later.armedBeforeUnplug`, `later.awayLetsGo` and `later.takenSaysSo` (the
words). Helper 15 of 15 and connect probes on 1ca7354e, run 51647581801; that run's flow was 33 of 34: `usb.sticksMoveOnCheck` read the roll once
after 500 ms on a machine whose frames take over a second; the probe now waits for the value.

After the second look at it, on c89d2eeb: run 51656566211: `usb,refused,later` 34 of 34, `usb,shots` 54 of 54.

## Not verified
- Version 1.1.0 with the real program, a real DJI program or a real controller: that is the joined rehearsal.
- No real controller. In the rehearsal the page's own claim was waiting when the program ran, and the same USBDevice object
  went on; the way from a refused claim (DJI Assistant 2's driver there, the owner's case) was played with this page only
  against fake USB.
- On a page whose frames take longer than 80 ms a radio or gamepad that is gone is never taken for stale (`Controls.tick`, as
  before this lane), so its motors run on until it is back or the pilot stops them. Seen in the code and in the slow-page test.
- Whether a real RC 2 ever answers in another layout while it starts.
- Whether the RC 2 has a USB serial number. Without one Chrome forgets the permission when the controller is unplugged
  (Chromium's rule for WebUSB); then "no press on later visits" is not possible, and the setup screen offers "Pick the
  controller again" after 5 s.
- "C5" and "USB Composite Device": both channels are tried, the layout is unknown.

## Cost notes
- Most turns went into reading before the first edit (the brief names 20 files) and into the fake page for the check
  screen (no parentElement, firstElementChild, HTMLElement). Cheaper: these three in `fake-dom.ts` from the start.
- Then the cloud: five runs, three of them because the machines have no graphics card. Cheaper: `RC2_NO_GPU=1` from the first
  run. The rehearsal on Windows found what no fake had (the claim without an answer): run it before the last tests, not after.
- After the review: most turns went into one fake that hung a test run (the keyboard's 2 ms timer under a faked clock). Cheaper:
  the reviewer's own rig had the stub for it; take a proof's stubs over whole.

## 1.1.0 is live (car 26, `main` 5cc3bf18, 2026-12-24)

- Release `controller-setup-v1.1.0`: the exe of run 51666856760 on `main` (222720 bytes, SHA-256 317f3ca4...), downloaded again, same bytes. The notes of 1.0.0 point to it.
- Held for the next car: a gamepad that rests 0.12 to 0.14 off centre and dropped out in flight sometimes starts only by the second or a later push (of 20 tries each: at 0.12 five, at 0.14 ten, and three not in six
  pushes). `play/lesson-pilot.ts` looks at the place where the stick last moved, not at where it came to rest. The repair is 6 lines, tried on 204 tests of the lane: remember that the sticks stood still for 0.5 s inside the zone, and
  ask that. With it: the worn-stick test in `app-rc2-return.test.ts` needs steps of 20 ms, its 16 moments do not go red without the change they are for.
- That repair was looked at twice more and held back from car 27: it takes the start from pads that rest at 0.16 to 0.18. Numbers: docs/wip/c27-cancel.md; a third version is live since car 28: docs/wip/c28-worn-stick.md.
- Not yet tried: a real RC 2, DJI Assistant 2 itself, a real firmware update, Windows 10 and 11 at home.
