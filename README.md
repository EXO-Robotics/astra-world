# Nautilus · The Falling Sea

[![Play Nautilus](docs/play-nautilus.svg)](https://exo-robotics.github.io/astra-world/)

**Astra World · Build 29** · Touch, keyboard or controller · WebGL 2 · [Watch the 1:39 walkthrough](https://exo-robotics.github.io/astra-world/releases/29/Astra-World-29-Walkthrough.html)

Pilot a water-filled skiff across the Sun. Above the lava, an ocean carrying the city of Atlantis is falling. Reach four floating projectors, connect your cooling line and send the ocean back into space.

![Nautilus and the four gravity projectors above the Sun](docs/nautilus.jpg)

## Play on a phone

Open **Play Nautilus** in landscape. Tap **Play briefing with sound** or **Skip to helm**. Use the speaker icon to mute or resume audio. Pause to find **View ocean**, **Survey** and **Tune**.

Tap the four corners at the top right for fullscreen. On iPhone Safari this hides the routine gauges while you pilot. To play without Safari’s toolbar, choose **Share → Add to Home Screen**, enable **Open as Web App** and launch Nautilus from its icon.

Touch the left half of the screen to bring up the joystick. Drag to drive or walk and lift your thumb to hide it. Swipe on the right to look around. Tap **Guide** and push forward to reach the next port. Tap **Land**, then **Attach**. Push forward to follow the spiral. Hold **Use** at the console and follow the instrument prompts. Tap **Turn** to face downhill, then walk back and tap **Board**.

## Play offline

Download [the game](https://github.com/EXO-Robotics/astra-world/raw/refs/heads/main/releases/29/Astra-World-29.html) or [the walkthrough](https://github.com/EXO-Robotics/astra-world/raw/refs/heads/main/releases/29/Astra-World-29-Walkthrough.html) and open the saved HTML file. Each file includes the entire scene and soundtrack. The walkthrough uses a directed camera and can save a local video without uploading it.

On a Mac, if the game is in Downloads, open it from Terminal with

```sh
open -a Safari ~/Downloads/Astra-World-29.html
```

Choose **Play briefing with sound** or press **Space** to skip. Click the game once to allow browser audio. The skiff and landing keep your suit cool. **Connect the cable before climbing.**

| Action | Keyboard and mouse | Xbox / PlayStation |
| --- | --- | --- |
| Guide to the next port, then throttle | G, then hold W | Y / △, then RT / R2 |
| Walk, steer and look | WASD, drag or arrows | Left and right sticks |
| Boost forward | Shift | Hold L3 |
| Step ashore or board | F | A / ✕ |
| Attach the coolant line | Tap E | Tap X / □ |
| Prime a projector | Hold E for 1.2 s | Hold X / □ for 1.2 s |
| Face back down the stairs | Q | B / ○ |
| View the ocean or pressure field | V | RB / R1 |
| Pause and adjust accessibility | P | Menu / Options |

### At the console

Use the same button after priming. You can visit the towers in any order. **P → Hold to crank** assists all four if you prefer a single continuous hold.

| Projector | What to do after priming |
| --- | --- |
| **Haven** | Release, then tap six times to crank the turbine. |
| **Gyre** | Keep holding to sweep. Release in the blue band within 4° of zero. Let the servo settle. |
| **Flare** | Release, then tap to pump coolant. Stop at 65–85% pressure and let the heat drop. Four quick strokes usually work. |
| **Rift** | Keep holding until the phases stay above 97% coherence for a second. |

The final station locks the array. Return to the skiff to hold the escape corridor open for Atlantis.

The **third active projector** brings an asteroid into the encounter. After reboarding, press **V** or **RB / R1** to track the ocean strike, the jet on the opposite side and the wave that reaches your skiff. Press again for the helm. You can also keep driving throughout.

**P** offers Hold to crank and Steady decks. **T** opens rendering, sound and heat settings. **M** mutes, **H** hides the HUD and **R** restarts. See the [flight manual](docs/PLAYING.md) for the full controls and the recording workflow.

## A message from Atlantis

The city is evacuating as the ocean falls. Watch the sky above Earth after the second ignition. The same disturbance that bends the stars knocks an asteroid off course. Follow the signals from the city to find out who makes it out.

![Projector ignition and the pressure front on the suspended ocean](docs/field.gif)

Ignition follows the gravity strands to the pressure front. After three seconds the camera eases back to your original heading. Release the sticks and wait for the stair prompt before moving. Steady decks skips this shot.

For a denser impact and wake, enable **GPU fluids** in **T** or on the walkthrough title screen. **Detail** requests both GPU simulations and scene antialiasing. The default keeps the lower-cost CPU simulations. **Balanced** automatically reduces reflection frequency and resolution under sustained load, and **Eco** uses the simplest surfaces.

## Try the fluid systems

Press **Space** at the title and **T** at the helm. Change one setting at a time. Return to **Restore defaults** when you’re done.

| View | A/B comparison |
| --- | --- |
| Look over the side while accelerating | Switch **Spectral wake** off and on. Look for the short ripples trailing the larger waves. |
| Boost toward Haven and release the throttle | Change **Coolant splash** from 0 to 1. Watch the escaping coolant leave black glass on the lava. |
| Press **V** to look at Nautilus | Compare **Liquid spray** off and on. Try **Steam** at 0 and 1 to isolate the water feeding the cyclones. |
| Stay at the helm | Raise **Sea preview** to 4 to see the roughest water without changing the mission. Return it to **Auto**. |

## Develop and verify

Use Node 24 and npm 11. The lockfile fixes the build dependencies. From the repository root run

```sh
npm ci
npm run verify
npm run dev
```

The local server binds to loopback. Verification checks formatting, lint, behavioral tests, strict TypeScript, both production builds, offline packaging and byte equality against the checked-in releases. Fresh pages go to `dist/standalone/`. The optional browser tests are separate.

## Technical notes

- [Architecture and frame order](docs/ARCHITECTURE.md)
- [Physics and approximations](docs/PHYSICS.md)
- [Reproducible tests and release process](docs/TESTING.md)
- [Performance measurements and profiling](docs/PERFORMANCE.md)
- [Captain recording and cue sheet](docs/BRIEFING.md)
- [Build history](docs/CHANGELOG.md) · [AI-assisted development](docs/AI_DEVELOPMENT.md) · [Assets and attribution](docs/ATTRIBUTION.md)
