# Bay 07 · Captain take 3

Keep the game, source recordings and exports private. The original seven audio files under `assets/launch-audio/` come from EXO-Robotics/astra-world-sounds. The relative GitHub paths and Git blob IDs are recorded in [sources.json](../assets/launch-audio/sources.json).

## Cue sheet

All times use the launch clock in seconds. Zero begins with the player’s start gesture. The captain speaks the complete take. The captions in `launch.ts` follow his wording.

| Time | Action | Recording |
| ---: | --- | --- |
| 0.00 | Sealed hatch. The captain enters from port. | Procedural cabin and suit steps |
| 1.18 | “This is what you’ve been training for, soldier.” | captain_scene_take_3.mp3 |
| 3.74 | “The Sun’s surface is ten thousand degrees Fahrenheit.” | |
| 7.02 | “Don’t worry, though.” | |
| 8.01 | “The Space Force dropped cooling stations at the gravity beacons for us.” | |
| 11.74 | He turns. “Whatever happens out there, we have to stop that water planet from extinguishing the Sun.” | |
| 16.79 | He looks back. “The whole Earth is counting on you.” | |
| 18.86 | The glove depresses the button. The lock changes to cyan and the doors part. | ship_doors.wav |
| 19.04 | Heat enters the bay. | lava_crackle.wav |
| 20.08 | The crest reaches the deployment pod. The deck pitches and rolls. | lava_eruption.wav |
| 20.34 | The shark rises from starboard. The captain slides over the lip at 20.85. | shark_breach.wav |
| 21.32 | The shark catches him. The jaws close at 21.49. | shark_bite.wav |
| 22.09 | The shark falls to port. | shark_reentry.wav |
| 22.65 | The boat lands. Ambient sound returns to cruising level. | Procedural splash and fire |
| 24.00 | The pilot takes control. | |

## Editing and testing

The included `briefing.mp3` is ready for Vite. Only remixing requires Python with NumPy and FFmpeg with libmp3lame. Run `python3 tools/make-briefing.py` to regenerate it, followed by `npm run standalone` in a project with its existing dependencies. The game embeds the mix in one offline file. It does not need access to GitHub. The private source recordings stay out of the production output.

`launch.ts` controls the door and impact envelope. The captain’s pose in `flight-lead.ts` follows the switch in `hatch-switch.ts`. The skiff, camera, deck, molten ridge and jaw socket use the same clock. The fall is staged with explicit motion curves. The passenger does not run a rigid-body simulation. If replacing a recording, update its offsets in the mix and the corresponding caption and motion times together.

`node tests/launch.test.mjs` checks synchronized poses, switch contact, trajectory, deck and jaw attachment, framing, skip and replay. `node tools/qa-launch.cjs` exercises the standalone in offline Chromium and captures stills. `node tools/qa-briefing.cjs` renders a stereo reference through the in-game Web Audio graph. See [Testing](TESTING.md) for the optional stills review with sound.
