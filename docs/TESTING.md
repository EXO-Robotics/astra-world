# Testing and packaging

Use the repository root for every command. The reproducible build uses Node 24.22.3, npm 11.19.1 and the root lockfile. Playwright and a browser are optional. Opening a release requires neither Node nor the build toolchain.

## Build 29 acceptance checks

The [touch route](../tools/qa-touch.cjs) uses Chromium touch events for the entire voyage. It checks idle, mouse and touch input, verifies the joystick appears under the thumb and disappears on release or cancellation, rotates between landscape and portrait, drives with boost, completes four different console operations, returns to the boat and restarts. It measures the Web Audio output after skipping, muting, unmuting and suspending the context. Speaker routing still needs a device check.

The touch route checks native fullscreen entry and exit, a rejected request, the reduced display and access to View, Survey and Tune through Pause. On iPhone Safari, toggle the four-corner button at the helm and check that Guide still responds under the thumb. Test a Home Screen launch separately for a view without browser controls.

The walkthrough test runs at 4, 24 and 60 updates per second. It checks that the escape continues through the extended title and finishes at 99 seconds. The browser test plays a second pass through the end, including a frame that rounds up to the final simulation tick. It then tests Escape during a third play. Inspect the rendered `transmission` frame at 98 seconds and check all four instruments at reduced size. See [performance measurements](PERFORMANCE.md) for the separate real-time runs.

The default suite includes [all station orders](../tests/voyage-27.test.mjs), automatic and manual operation, capture failures, overpressure recovery, a single impact, relay timing, tidal volume, beam-table sanity, display-rate independence and adaptive hysteresis. The permutation test starts at each pier and moves the pilot directly to each summit. The browser route covers the intervening navigation, climb, descent and reboarding.

With the optional browser harness installed, run these from the repository root.

```sh
npm run qa:tide
npm run qa:route -- --restore --small ready helm
npm run qa:route -- --pad --logic
npm run qa:route -- --touch helm portrait stick menu station0 station2
npm run qa:route -- ready helm alignment valve ignition palace answer infall escape restart
npm run qa:route -- --assist --logic
npm run qa:walkthrough -- globe wildlife crank alignment lensing cooling sync answer collapse title transmission
npm run qa:walkthrough -- --gpu alignment cooling crater sync answer title
```

The tide probe uses WebGL 2 transform feedback to compare the shipped tidal and landfall functions with the CPU versions at 3,072 inputs. The 5 cm bound applies to these two terms. The recovery probe intentionally loses and restores the context at the helm, checks rendering and compares renderer resource counts after three restarts. Use a browser with `WEBGL_lose_context`. The `--pad` run operates each summit using a simulated standard Xbox button through the browser gamepad API. Movement still uses the route harness’s keyboard input. Use `--clip` on the walkthrough harness to capture quarter-second checkpoints around the Haven activation.

## Standard checks

```sh
npm ci
npm run verify
```

`verify` checks Prettier, runs ESLint with zero warnings allowed, executes all `tests/*.test.mjs` files in isolated processes, checks strict TypeScript including unused symbols, builds both editions and verifies the exact standalone bytes. The [workflow](../.github/workflows/verify.yml) runs those steps for pushes and pull requests with read-only repository access. It has no deploy or upload step.

| Command | Scope |
| --- | --- |
| `npm run format` | Reformat TypeScript, tests, JS tools and development configuration. Embedded GLSL strings retain their authored layout. |
| `npm run lint` | Recommended JS and TS rules, browser test harnesses and type-aware exhaustiveness checks on switches. |
| `npm run typecheck` | TypeScript, including the cover entry and Vite configuration. |
| `npm test` | Behavioral, geometry, simulation, animation and regression checks. Two test files can run at once. |
| `node --test tests/transitions.test.mjs` | Binding aliases, phase data lifetime, both cranking modes, cue order across large time steps and replay. |
| `node --test tests/efficiency.test.mjs` | Cooling states, 16 switch combinations at five ages, unchanged readouts. |
| `npm run standalone` | Type check, build the playable edition and package one offline page. Run this before the walkthrough because Vite cleans `dist/`. |
| `npm run walkthrough` | Build the directed edition into `dist/reel/` and package a second offline page. |
| `npm run verify:standalone` | Check the Pages destination, both offline pages, hashes, embedded media and exact release bytes. |

## Coverage

The original 20 test files remain, with their import locations updated. The efficiency, impact, preference and fluid suites add named cases. Node's runner reports scripts and named cases separately.

| Area | Examples |
| --- | --- |
| Movement and access | 160 camera-relative stick directions, 36 guided approaches, assisted starts, 690 stair and gallery samples, lever release and intentional shutdown |
| Thermal and progression | Boat, landing and cable safety, a five-minute stop, both respawns, arbitrary activation order, final boarding and reset |
| Dynamic surfaces | Seven hull samples, wave response at multiple update rates, wake retention, 320 braking impacts, overflow, remelting and gyre exits |
| Spectral waves | Modal frequency and damping, angular slope, antipodal focus, area mean, 4 KiB upload budget, FFT translation, fixed-step cadence and moving-window resets |
| Spray and rendering | Pressure pairs, three-dimensional separation, curved re-entry, pause and seek, projected bounds, disjoint tiles, settings bounds, AA sample limits and wake sources |
| Atmosphere and wildlife | Drop trajectories and steam handoff, underwater animals, shark clearance and independent motion, lunar orbit and planetary infall |
| Story | Captain hand and boot contact, free flight, joint motion on seek, jaw attachment, captions, camera poses, rescue interval, ending gate and director replay |

Pure simulation tests import TypeScript directly with Node 24. Scene tests use the shared [Vite module helper](../tests/modules.mjs) in middleware mode with no listener. They exercise scene data and transforms. Shader compilation and display output require browser testing.

## Optional offline browser checks

The optional [QA manifest](../tools/package.json) declares Playwright separately to keep it out of normal installs. If already available to Node, use it directly. Otherwise, on a development machine where installation is authorized, `npm install --prefix tools --ignore-scripts` adds the optional package. Supply an existing Chromium executable through `CHROMIUM` if it is outside `/usr/bin/chromium`. The root build already includes esbuild.

```sh
npm run qa:target
npm run qa:wake
npm run qa:splash
npm run qa:views
npm run qa:route -- --logic
npm run qa:route -- --assist --logic
npm run qa:compare
npm run qa:walkthrough -- --logic
npm run qa:walkthrough -- --gpu crater answer
node tools/qa-launch.cjs --logic
npm run qa:audio
```

`npm run qa:target` renders a known red surface, copies the opaque pass, reads it through a second shader and checks for an exact green pixel. Resizing and switching MSAA off and on must preserve that sample and report zero WebGL errors. A second run hides both floating-point color extensions and checks that the eight-bit fallback retains the original red pixel with MSAA off. Check the sample counts in the output because an unsupported browser can stay single-sampled.

The camera harness uses an offline test entry at 736 × 460. `npm run qa:views -- site0 site1 site2 site3` renders all four approaches. `npm run qa:views -- settle entryBase entry tearBase tear impactBase impact glass` includes fixed-camera control frames with the encounter off. The first frame initializes the shadow map. The screenshots and counters are for review, with reflections disabled.

The wake and splash probes use a real WebGL 2 context and read back test targets. They check a travelling impulse, moving origin, pressure corrections, re-entry, exact reset or seek, and GL errors. They require floating-point framebuffer support. The CPU fallback and unsupported-target cases also have isolated tests.

Run `npm run qa:views -- crater craterGPU crest crestGPU` to compare the two strike solvers. Run `npm run qa:route -- --short ready helm` and repeat with `--before` for the previous player. The sampled skip checks the Three.js program count at the title and helm. It does not measure the driver’s asynchronous compilation time. The harness suppresses rendering between samples.

For the liquid comparison run `npm run qa:views -- warm stormBase storm stormAA craterBase crater crest crestAA focus jet impact`. The first frame pays for shadow initialization. The Base shots here switch off reconstructed spray. The AA shots request multisampling. Inspect the silhouettes, compare the color through the water and check the far pole at 5.31 seconds. A shader compilation or WebGL error fails the harness.

Use `npm run qa:views -- havenWind gyreWind flareWind riftWind` to inspect contact at 1.75 seconds. The camera test projects each pressure patch at 4, 24 and 60 updates per second and checks the return angle and the motion-off path.

The route uses real keyboard events and a deterministic clock. It challenges the protected shot with extra taps, movement, view changes, a pause and a simulated controller pressing the sixth stroke with both sticks deflected. It boards, connects, climbs, activates, descends and repeats at every port. It toggles the asteroid tracking view at the third port and checks the final signal, 42-second ending and restart. `--assist` exercises sustained cranking and steady decks. `--logic` skips expensive WebGL draws. For a controller pass with simulated standard input, use `node tools/qa-game.cjs pad`. A physical controller still needs a hands-on check.

`qa:compare` runs the current [route harness](../tools/qa-polish.cjs) against the frozen 21 game and the stored 21.1 game. It renders six checkpoints at 1024 × 576 with identical inputs, seed and clock. The PNGs go under `.qa/21.1/before/` and `.qa/21.1/after/`. The comparator fails on different bytes. Use `npm run qa:compare -- --existing` to recheck an existing pair of captures. Compare renders on the same browser and machine. The harness suppresses draws between checkpoints, so this cannot measure gameplay speed.

For a focused launch check, run `node tools/qa-launch.cjs jolt snag tumble release breach pitch catch snap`. Check the planted boot, the two legs separating, the helmet passing below the hips and the transfer into the open jaw.

For optional stills with audio, run `node tools/qa-launch.cjs` without flags, then `node tools/story-review.mjs --launch` and `node tools/qa-scenes.cjs --launch`. The review uses the checked-in launch mix. The audio suite renders offline stereo passes for the cabin, vents, rain, boost, lever, finale, pause and mute. See the [cue sheet](BRIEFING.md).

## Refreshing a release

The two reference HTML files are separate from generated output. Changes to the game may intentionally make the comparison fail. Build both editions, inspect the output, play the updated route and review the differences before accepting a new reference. For a new version, adjust the release and baseline identifiers in [paths.cjs](../tools/paths.cjs), rebuild and copy the two reviewed files from `dist/standalone/` into the matching `releases/<version>/` directory. Point the refresh tag in the root `index.html` and the README links at the new release. Vite removes the redirect in development and from both packaged editions. Update the documentation and rerun verification. Retain the previous baseline unchanged.

The packager rejects multiple entry scripts, dynamic imports and bundles that need a separate module loader. The verifier checks the inline script's SHA-256 against the CSP, offline resource policy, exact JPEG and MP3 payloads, license, game versus walkthrough identity, a 3,000,000-byte ceiling per complete page and equality with the approved release. It never refreshes the reference files.
