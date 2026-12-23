# Glossary for first-time FPV pilots

Words you will meet in the simulator, the [README](../README.md) and the [settings catalogue](settings.md), in alphabetical order. Each entry links to a place where the project uses the word.

**3D Gaussian Splatting**
A way to capture a real place as millions of small, soft, coloured blobs ("Gaussians" or "splats") instead of triangles. The scans you fly through are stored this way. [How it works](../README.md#how-it-works)

**Acro**
The flight mode where the sticks set how fast the drone rotates and it never levels itself. Most FPV pilots fly in Acro, but it takes practice. Also called rate mode. [Questions people ask](../README.md#questions-people-ask)

**Airmode**
A flight-controller feature that keeps the drone steerable when the throttle is at zero, for example in the middle of a flip. The flight model includes it. [How it works](../README.md#how-it-works)

**Angle**
The self-levelling flight mode: let go of the sticks and the drone returns to level. It is the default here and the easiest way to start. [Flight settings](settings.md#flight)

**Arm / disarm**
Arming starts the motors and lets the drone fly; disarming stops them. With the default keyboard controls there is nothing to arm: the first flying key starts the motors. In the Pilot key layout, `Space` arms and disarms. On a radio it is usually a switch. [Keyboard shortcuts](settings.md#keyboard-shortcuts)

**Betaflight**
The open-source flight-controller firmware that most small FPV drones run. The simulator's rate curves and PID follow Betaflight's published formulas, and you can paste your own Betaflight settings. [How it works](../README.md#how-it-works)

**Blackbox log**
A recording of what a real drone's flight controller saw and did during a flight. Sending one through **Help tune it** helps fit a simulator drone to the real one. [Questions people ask](../README.md#questions-people-ask)

**Calibration wizard**
The screens that teach the simulator your radio: which stick is which, which way each one moves and which switch arms. [Radios and devices](../README.md#radios-and-devices)

**Cinelifter**
A large, heavy drone built to carry a cinema camera. It reacts slowly because of its weight and big propellers. The Taurus X8 class preset is one. [Features and roadmap](../README.md#features-and-roadmap)

**Cinewhoop**
A small drone with guards (ducts) around its propellers, made for smooth filming close to people and indoors. The default drone is one. [Why this exists](../README.md#why-this-exists)

**Crash threshold**
How fast the drone may hit a wall before it counts as a crash. Slower touches slide along the wall. [Crashes & respawn settings](settings.md#crashes--respawn)

**`diff` / `diff all`**
Text that Betaflight's command line (CLI) prints with your drone's settings. Paste it into the simulator to copy your rates, PID and throttle curve. [Questions people ask](../README.md#questions-people-ask)

**EdgeTX**
Open-source firmware for radio transmitters such as RadioMaster and Jumper. An EdgeTX radio plugged in over USB can fly the simulator (tested with a simulated radio so far). [Radios and devices](../README.md#radios-and-devices)

**Expo**
Short for exponential. It makes the stick softer around the centre, for fine control, while keeping full response at the ends. The throttle curve has an expo setting. [Tune settings](settings.md#tune)

**Field of view (FOV)**
How wide the FPV camera sees, in degrees. A wider view shows more around you but makes things look farther away. [Camera settings](settings.md#camera)

**Floaters (phantom walls)**
Loose specks in a noisy scan that become invisible walls you can crash into. The simulator can drop them. [Features and roadmap](../README.md#features-and-roadmap)

**FPV**
First-person view: you fly by watching a live picture from a camera on the drone, as if you were sitting in it. [Why this exists](../README.md#why-this-exists)

**Horizon**
A flight mode between Angle and Acro: the drone levels itself near the centre of the sticks but lets you flip at full stick. [Questions people ask](../README.md#questions-people-ask)

**HUD**
Head-up display: the information drawn over the picture while you fly, such as the flight mode and throttle. `H` shows or hides it. [Display settings](settings.md#display)

**mAh**
Milliamp-hours, the capacity of a drone battery. A bigger number usually means a longer flight but a heavier drone. The drone presets list each battery. [Drone presets](settings.md#drone-presets)

**OSD**
On-screen display: flight data shown in a real pilot's goggles. The simulator shows similar flight stats when you disarm. [Features and roadmap](../README.md#features-and-roadmap)

**PID**
The controller that turns "rotate this fast" into motor commands. P, I, D and F are its gains for each axis, and you can change them. [Tune settings](settings.md#tune)

**Prop wash**
Shaking and lost thrust when a drone drops into the disturbed air from its own propellers. The simulator models it on the open-prop drones. [Questions people ask](../README.md#questions-people-ask)

**Rates**
How fast the drone rotates for a given stick position. Betaflight, Actual, KISS and Raceflight are different ways to describe that curve. [Questions people ask](../README.md#questions-people-ask)

**Respawn**
Putting the drone back in the air after a crash, at the start or a few seconds back along your path. [Crashes & respawn settings](settings.md#crashes--respawn)

**S (1S, 3S, 6S)**
The number of battery cells in series. More cells mean a higher voltage and more power. The drone presets name it, as in "3S". [Drone presets](settings.md#drone-presets)

**SuperSplat**
PlayCanvas's website and editor for Gaussian Splatting scans. Any public scene there can be opened in the simulator by its link or id. [How it works](../README.md#how-it-works)

**Throttle**
The stick that sets how hard the motors push, so it controls climbing and descending. [Controls settings](settings.md#controls)

**Thrust-to-weight**
How much the motors can push compared with the drone's weight. A higher ratio means faster climbs and sharper moves. [Drone & physics settings](settings.md#drone--physics)

**Uptilt**
How far the FPV camera is tilted up. Fast pilots tilt it more, because the drone leans forward when it flies fast. [Camera settings](settings.md#camera)

**USB Joystick mode**
A setting on an EdgeTX radio that makes it show up on a computer as a game controller, so the simulator can read its sticks. [Questions people ask](../README.md#questions-people-ask)

**Voxel**
A small cube of space. The simulator uses a grid of voxels as the walls of a scan; `V` shows them. [Walls and voxel grid settings](settings.md#walls-and-voxel-grid)

**WebGPU**
A modern way for web pages to use the graphics card. The simulator needs it to draw the scans, so desktop Chrome or Edge works best. [Questions people ask](../README.md#questions-people-ask)

**WebHID**
A browser feature that lets a web page talk to USB devices such as a radio. Chrome and Edge have it; Firefox does not. [Radios and devices](../README.md#radios-and-devices)
