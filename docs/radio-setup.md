# Fly with an EdgeTX radio (RadioMaster, Jumper and others)

This page walks you through flying the simulator with an EdgeTX radio connected over USB. First set up the radio, then calibrate it in the simulator.

> The simulator has been tested in Chrome with a **simulated** EdgeTX radio; a real radio has not been tested yet, and Edge has not been run yet ([Radios and devices](../README.md#radios-and-devices)). If you try these steps with your own radio, please open an issue and say what worked.

## On the radio

1. **Turn off the RF modules for the model you will use.** EdgeTX recommends switching off both the internal and the external RF module when the radio is used as a USB joystick. [EdgeTX: USB Joystick](https://manual.edgetx.org/color-radios/model-settings/model-setup/usb-joystick), [EdgeTX: Internal / External RF](https://manual.edgetx.org/color-radios/model-settings/model-setup/internal-external-rf)
2. **Keep the USB Joystick mode on Classic.** In Classic mode the radio sends its channels in order as joystick axes and buttons. EdgeTX suggests trying Classic before the Advanced mode. [EdgeTX: USB Joystick](https://manual.edgetx.org/color-radios/model-settings/model-setup/usb-joystick), [EdgeTX: Configure Advanced Joystick](https://manual.edgetx.org/edgetx-how-to/configure-advanced-joystick-with-edgetx)
3. **Put your arm switch on a channel**, if the model does not have one yet. On the radio open the model settings, go to the MIXES page, select CH5, edit it, choose Source and flip the switch you want. [EdgeTX: Mixes (colour screen radios)](https://manual.edgetx.org/color-radios/model-settings/inputs-mixes-and-outputs/mixes), [EdgeTX: Mixes (monochrome screen radios)](https://manual.edgetx.org/bw-radios/model-select/inputs-mixes-and-outputs/mixes)
4. **Plug the radio into the computer with a USB data cable and choose Joystick.** When the radio asks what to do with the USB connection, pick Joystick, not Storage or Serial. In the radio settings, **USB Mode** can make Joystick the default instead of Ask. [EdgeTX: Radio Settings](https://manual.edgetx.org/color-radios/radio-settings/radio-settings)

## In the simulator

The calibration wizard shows a drawn radio and tells you which stick to move. The step names and quoted sentences below are the wizard's own words. **Start again** goes back to the first step.

1. **Open the simulator in Chrome or Edge and pick a scan.** Radios need WebHID, which Firefox does not have ([Radios and devices](../README.md#radios-and-devices)).
2. **Connect my controller.** When the scan is ready, the **Controls** screen asks how you will fly (the **Controls** button at the top opens it too). Press **Connect my controller** and pick the radio in the browser's list. The wizard "Set up your radio" then starts by itself.
3. **Connect.** The wizard says "Waiting for the radio" until data arrives. If it stays there: "On the radio choose USB Joystick (not USB Storage), then wait a second."
4. **Stir** ([screenshot](screenshots/wizard-stir.webp), from an older version that asked about two modes only). First answer "Which stick mode do you fly?": Mode 1, 2, 3 or 4. "You can change it later: Settings, Controls, Stick mode." Then move both sticks "round and round, all the way to the edges, until all four bars are green. Then let go: the next step starts by itself."
5. **Let go.** "Thumbs off, throttle all the way down. It is measured as soon as the sticks are still."
6. **Throttle, Yaw, Pitch, Roll** ([screenshot](screenshots/wizard-throttle.webp)). Move the stick the drawing shows, for example "Left stick up, all the way. Hold it there.", until the wizard says "Got it". Then take your thumb off it. The throttle does not come back by itself: bring it all the way down. The wizard waits until you really move the stick.
7. **Arm switch** ([screenshot](screenshots/wizard-arm.webp)). "The switch you arm with: ON, hold it a moment, then OFF. A button works too: press it once." Then: "Try it: ON lights up Arm, OFF puts it out. Leave it OFF to go on." No switch at all? You can skip this step and arm with the Space key or the ARM button on the screen.
8. **Check** ([screenshot](screenshots/wizard-check.webp)). "Move the sticks: the knobs and bars must follow. Then press Fly." If the throttle shows a value while the stick rests at the bottom, press **Reverse** on Throttle.

**Download profile** saves the calibration to a file and **Load profile** reads it back. A known radio reconnects by itself, and the **Recalibrate** button in Controls runs the wizard again ([Features and roadmap](../README.md#features-and-roadmap)).

## If something does not work

- **Only some channels move**, or a stick moves but no new bar turns green: the radio is probably not in USB Joystick mode. Unplug it and choose Joystick again.
- **No switch moves on the Arm step:** the model has no switch on a channel yet. Do step 3 of "On the radio".
- **The device sends reports the simulator cannot read:** try the "Gamepad or radio as gamepad" button.
- **You changed the joystick settings on the radio:** unplug the USB cable and plug it in again, so the computer reads the new layout. [EdgeTX: Configure Advanced Joystick](https://manual.edgetx.org/edgetx-how-to/configure-advanced-joystick-with-edgetx)
