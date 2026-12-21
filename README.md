# Nautilus · The Falling Sea

**Astra World · Private build 23**

Pilot a water-filled skiff across the Sun. Above the lava, an ocean carrying the city of Atlantis is falling. Reach four floating projectors, connect your cooling line and send the ocean back into space.

## Play offline

Save [the game](releases/23/Astra-World-23.html) and open the HTML file in a desktop browser with WebGL 2. Everything needed for playback is inside the file. The separate [97-second walkthrough](releases/23/Astra-World-23-Walkthrough.html) renders the same world with a directed camera. Both files stay private.

On a Mac, if the game is in Downloads, open it from Terminal with

```sh
open -a Safari ~/Downloads/Astra-World-23.html
```

Choose **Play briefing with sound** or press **Space** to skip. Click the game once to allow browser audio. The skiff and landing keep your suit cool. **Connect the cable before climbing.**

| Action | Keyboard and mouse | Xbox / PlayStation |
| --- | --- | --- |
| Guide to the next port, then throttle | G, then hold W | Y / △, then RT / R2 |
| Walk, steer and look | WASD, drag or arrows | Left and right sticks |
| Boost forward | Shift | Hold L3 |
| Step ashore or board | F | A / ✕ |
| Attach the coolant line | Tap E | Tap X / □ |
| Start a projector | Hold E 1.2 s, release, tap six times | Same sequence on X / □ |
| Face back down the stairs | Q | B / ○ |
| View the ocean or pressure field | V | RB / R1 |
| Pause and adjust accessibility | P | Menu / Options |

Start at **Haven**. Keep throttle through the current at **Gyre**, wait for a gap in the jets at **Flare**, then pause your stride to brace at **Rift**. Return to the skiff with all four fields active to begin the last passage.

The **third active projector** brings an asteroid into the encounter. After reboarding, press **V** or **RB / R1** to track the ocean strike, the jet on the opposite side and the wave that reaches your skiff. Press again for the helm. You can also keep driving throughout.

**P** offers Hold to crank and Steady decks. **T** opens rendering, sound and heat settings. **M** mutes, **H** hides the HUD and **R** restarts. See the [flight manual](docs/PLAYING.md) for the full controls and the recording workflow.

**New in 23** · The strike now ripples around the globe, lifts a jet on the far side and sends a breaker past both rails. The default uses a dispersive wake and, on HDR hardware, a reconstructed liquid spray. Use **T → Detail** to request scene antialiasing, **Balanced** to keep the wake at reduced cost or **Eco** for the simpler surfaces.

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
