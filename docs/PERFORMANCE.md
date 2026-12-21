# Performance and rendering

## Build 28 on Apple M3 Ultra

Mac Studio with a 60-core M3 Ultra GPU and 96 GB of unified memory, macOS 27.2.1. Headless Chromium 151.0.7922.34 reported the Apple M3 Ultra through ANGLE Metal. Each run used a fresh browser, a 1280 × 720 viewport and drawing buffer at device pixel ratio 1, default settings and an offline release file.

| Build and run | Average FPS | P95 (ms) | P99 (ms) | Startup (s) | Peak browser RSS (MiB) |
| --- | ---: | ---: | ---: | ---: | ---: |
| 28 · Helm 1 | 68.1 | 28.5 | 32.2 | 0.99 | 1,228 |
| 28 · Helm 2 | 68.1 | 28.3 | 29.8 | 1.00 | 1,220 |
| 28 · Helm 3 | 64.7 | 27.7 | 30.0 | 1.00 | 1,224 |
| 28 · Walkthrough (99 s) | 67.4 | 27.8 | 30.9 | 0.92 | 1,384 |
| 28 · Walkthrough before replay fix (100d364) | 67.5 | 28.0 | 31.8 | 0.93 | 1,386 |
| 27 · Helm, first launch | 60.2 | 19.9 | 28.2 | 11.18 | 1,226 |
| 27 · Helm, repeat | 68.8 | 27.6 | 30.2 | 1.07 | 1,224 |
| 27 · Walkthrough (97 s) | 59.3 | 26.2 | 29.9 | 0.95 | 1,375 |

Build 27 ran first. The cause of its slow initial startup is unknown. System and driver caches were left in place. Treat these figures as observations on one machine. They cannot establish a speedup between versions or predict results on M1, M2, Intel integrated graphics, RTX 3060 or RTX 4070 hardware.

The final Build 28 walkthrough had one frame interval over 50 ms, lasting 102.5 ms about eight seconds into the run. The earlier run had nine such intervals, with a maximum of 108.4 ms. No measured helm interval exceeded 50 ms. The averages include these delays.

### Repeat on another GPU

With Playwright and Chromium available, run the following separately. Set `CHROMIUM` to an installed browser executable if needed. Append `--before` after the npm argument separator to measure Build 27.

```sh
npm run qa:hardware
npm run qa:hardware -- --walkthrough
```

[The benchmark](../tools/qa-hardware.cjs) checks the WebGL 2 renderer, rejects known software renderers and leaves the game clock and rendering intact. It measures 20 seconds at the stationary helm after a three-second warmup or follows the full walkthrough to menu return. Reports in `.qa/28/hardware-*.json` include the release SHA-256, browser, renderer and raw frame timestamps.

- Average FPS counts browser animation intervals per second. P95 and P99 are nearest-rank intervals between callbacks. These include browser scheduling and can differ from physical display refresh and GPU execution time.
- Startup runs from file navigation through load and two animation callbacks. It excludes browser launch and network transfer.
- Peak memory sums the Chromium test processes’ resident sizes about every 500 ms, including startup. Shared pages may count more than once, and short spikes may fall between samples. This measures browser memory, including its GPU process, without isolating VRAM.

## Reproduce a gameplay measurement

1. Open the same standalone release on the target computer. Record browser version, GPU, power mode, device pixel ratio, viewport and quality preset. Keep the tab visible and avoid resizing.
2. Press **Space** at the launch screen. Leave the skiff still, looking toward Haven. Wait for shaders to warm up. Open **T** and choose **Measure 60 frames**.
3. Record the buffer dimensions, HDR or fallback path, median frame interval, CPU submission time, GPU query count and time, and draw count. Repeat three times at each quality level. Record a separate run on the stairs and while observing the ocean with **V**.
4. Compare like-for-like repetitions. At 60 Hz the frame budget is 16.7 ms, at 30 Hz it is 33.3 ms. CPU submission can overlap GPU work. The frame interval includes scheduling. A GPU time of “unavailable” means the timer extension or valid samples were missing.

[The frame meter](../src/ui/meter.ts) collects 60 submissions and up to 59 inter-frame intervals. It limits outstanding asynchronous GPU queries to five and rejects disjoint samples. Capture one frame with the browser's graphics tools if pass attribution is needed. Count the planar reflection, shadow updates, transparent draws, bloom and final resolve separately.

## Build 27 · escape and recovery

The Cloud test machine runs Chromium 156.0.8078.79 on Linux with SwiftShader. The browser harness advances a controlled clock with seed 42 and suppresses intervening renders. Draw counts include postprocessing and the mirror when due. They measure the selected checkpoints only. This run cannot establish physical GPU timings, thermal behavior or sustained FPS on a Mac.

The direct skip test (`npm run qa:route -- --restore --small ready helm`) measured these submissions at a 512 × 288 CSS viewport. The harness counts triangle primitives including instances and increments the target count when Three switches render targets. It excludes framebuffer binds internal to a resolve.

| View | Draw calls | Triangles | Linked programs | Target changes |
| --- | ---: | ---: | ---: | ---: |
| Ready | 245 | 941,298 | 89 | 12 |
| Helm after skip | 224 | 1,174,153 | 89 | 13 |

The forced context loss at the helm retained the mission phase. The first frame back issued 249 draws as the shadow was rebuilt. Three successive bay-to-helm restarts each reported 140 geometries, 40 textures and 88 linked programs. The initial startup included a separate warm-up pass. Its program count was one higher. These are Three.js renderer counters, so browser memory use still needs longer device testing.

- **Measure 60 frames** reports P95 and P99 frame intervals and P95 GPU time alongside the medians. A 59-interval P99 is effectively the worst observed interval. Repeat before drawing conclusions. The test freezes automatic scaling while it collects samples.
- **Balanced** enables [Auto scale](../src/rendering/budget.ts). At roughly 2.5 seconds of sustained intervals slower than 28 Hz it first reduces the mirror update limit from 24 Hz to 15 Hz. Further pressure reduces that to 10 Hz and applies factors of 0.86, 0.72 and 0.60 to the selected resolution. The floor is 45%. Roughly nine seconds faster than 53 Hz restores one level. Mixed intervals decay the evidence. This deliberately uses display timing across browsers. A driver stall and a slow CPU can both trigger it. The walkthrough stays at 1280 × 720.
- The black hole shares a 513 × 193 half-float RGBA table between the sky and final resolve, about 774 KiB. The ocean keeps its existing 4 KiB profile. The ferry fleet adds one instanced submission per visible pass. City geometry and the pod updates drop out during the reverse angle. The departure camera draws only sky and ocean layers.
- The display transform combines a soft shoulder with a hue-preserving highlight scale and authored exposure offsets. A quarter-resolution blur feeds eighth and sixteenth resolution scattering targets. Those two passes add about 316 KiB of color storage at 1080p in HDR. Steam integrates extinction per puff. This implementation has no full frustum volume, clustered light list or temporal history buffers.
- The offline transform feedback probe measured maximum differences of 0.00000546 m on the tide and 0.00000289 m on the impact breaker across 3,072 samples. These compare the two analytical terms only. Timing queries and the probe use separate paths.

## Builds 24 and 25 measurements and budgets

### Immediate skip

The offline route harness rendered the ready screen and first sampled helm view at 1024 × 576 in Chromium using SwiftShader. All three runs used seed 42, the default settings and a Space skip. Program counts come from the Three.js program cache. The harness suppresses intermediate draws.

| Player | Programs at ready | Programs at helm | Additional at helm | Helm draw calls |
| --- | ---: | ---: | ---: | ---: |
| 23 | 56 | 85 | 29 | 220 |
| 24 | 86 | 86 | 0 | 220 |
| 25 | 86 | 86 | 0 | 220 |

The ready images were byte-identical. The helm images for 23 and 24 had normalized image RMSE 0.00111, including moving spray and other procedural elements. Both the ready and helm screenshots for 25 matched their 24 counterparts byte for byte. These samples check rendering consistency and program counts. Measuring hardware performance requires a separate run on the target device.

After restoring settings, [the stage](../src/rendering/stage.ts) submits a 128-pixel-wide exterior frame with a separate voyage state. It initializes the mirror, shadow and postprocessing paths and prepares liquid materials before input. The renderer restores full drawing dimensions and the launch pose. This trades extra startup work for fewer first-use links. It cannot guarantee a stall-free frame. Driver compilation, scene uploads, larger targets, different views and effects first seen later can still cost time. The strike and landing samples added five and one cached programs respectively.

### GPU fluids

The default and the walkthrough use the CPU solvers. **Detail** opts into the GPU path. For a controlled comparison, change **GPU fluids** alone. Leave both liquid spray and spectral wake enabled, and keep the resolution, reflections and AA unchanged.

- Two 256² RGBA16F textures take about 1 MiB. Each active wake update costs 18 full-patch draws plus at most one instanced impulse draw. There are no solver draws while settled. The CPU contact field still runs, so this option increases total work.
- Five 512 × 64 RGBA32F attachments take 2.5 MiB. The first twelve 30 Hz steps use pressure and motion passes. After breakup a single draw advances all elapsed flight steps. An immediate seek into the burst can require all earlier pressure steps at once. The direct camera seek can therefore overstate the work of an ordinary playback frame.
- In the fixed 736 × 460 no-mirror crest view at 2.84 s after boarding, CPU spray submitted 65 draws and 507,041 triangles. GPU spray submitted 68 draws and 635,979 triangles. Both were sampled after a 2.25 s crater view. The extra particle quads feed the shared depth and thickness layers. Offscreen impact bounds skip the particle work.
- SwiftShader readback found pressure corrections over 1 mm on 32,763 of 32,768 particles at the first step. At 1.2 s, 14,812 parcels were still visible with a sampled maximum radial height near 122.3 m. All had re-entered by the 70th step. Rewinding to the 12th step reproduced its texture exactly on this device.

A separate offline check exercised the packaged player at 480 × 300. Skip the briefing, open Tune, choose Detail, then hold throttle while switching to Eco. Counting submissions into 256² render targets gave 19 on the Detail acceleration frame and zero on Eco. Both frames returned no GL errors. In the isolated wake probe the initial impulse measured 0.0650 m at its center. After one second and a 1.75 m shift of the moving window, the height 4.375 m from the original impulse was −0.00759 m. With floating-point color attachments hidden the probe selected the 64² fallback.

A physical GPU measurement is still needed. Benchmark a fresh launch, immediate skip, straight boosted turn and the third strike on the same device. Compare the option off and on, then try MSAA separately. Record the first frame separately from repeated frames. Report GPU times only when valid disjoint timer samples are available.

## Fixed-view regression

Cloud Chromium 156 on Linux with SwiftShader, 1024 × 576, seed 42. Build 21 and the refactored player matched at the six checkpoints below. Each comparison uses the same camera inputs and clock. These counts include additional passes when due.

| Checkpoint | Draw calls |
| --- | ---: |
| Sealed carrier | 261 |
| Helm | 208 |
| Haven landing | 157 |
| Spiral stairs | 80 |
| Fourth ignition | 97 |
| Atlantis reply | 48 |

This is an image and draw-count comparison. Software rendering and suppressed intermediate draws make the run unsuitable for estimating Mac frame rate. A complete on-device CPU/GPU profile remains open.

## Isolated CPU probes

```sh
node tests/liquid.test.mjs --profile
node tests/spill.test.mjs --profile
```

A Cloud run on Node 24.22.3 gave these wall times. Shared CPU scheduling affects the tail of each distribution.

| Work measured | Median | 95th percentile |
| --- | ---: | ---: |
| Wake integration and byte packing at 60 Hz, 26 m/s | 0.258 ms | 2.478 ms |
| Same probe at 30 Hz | 0.399 ms | 2.187 ms |
| Overflow, cooling map and geometry updates, 798 active frames | 0.478 ms | 6.783 ms |

The wake probe discards one second of warm-up. The overflow probe alternates boost and throttle cuts. It recorded at most 369 spray beads and three draws for the sheet, instanced spray and contact vapor. Black glass is shaded in the existing lava pass. Both probes exclude shader execution, GPU transfer and the full frame. These figures establish a reference for later changes and do not establish a speedup.

## Cost controls

- The main buffer is capped at 2.25 million pixels and a pixel ratio of 1.5 before scaling. Balanced starts at 75% scale with automatic adjustment. Eco uses 55%. Eco disables reflection, refraction and bloom. Tuning leaves movement and thermal time unchanged.
- The main scene stays linear until resolve. A framebuffer test chooses half-float HDR or the eight-bit fallback. HDR supports a single opaque-scene capture for refractors. Transparent layers cannot recursively refract one another.
- One planar mirror follows the skiff waterline or sea level. Its long edge is 480 pixels or 288 at lower settings and inside the bay. It normally refreshes at most 24 times per simulation second outside launch. Small creatures, vapor, the pool and the lava are omitted. Distorted projections approximate waves. A static probe would miss moving landmarks and a screen-space pass would lose offscreen sources.
- Only the nearest detailed deck casts the cached stair shadow. Its transform follows the moving deck. Quarter-resolution bloom uses separable blur. The sealed launch screen keeps polling input but can skip GPU submissions until invalidated.
- The code reuses the field count and youngest activation age, caches static instrument elements and avoids writing unchanged readouts. The regression test observes two writes for 60 identical readouts followed by a changed value.
- One script per edition permits local file playback. The standalone size gate includes the cover and stereo mix. Splitting the JavaScript would require another loader or multiple files. If the limit is approached, measure embedded media and generated geometry before increasing it.

## Build 22 encounter

The private camera harness ran in offline Chromium with SwiftShader, seed 42, 736 × 460 and reflections disabled. The paired shots use identical camera transforms and the same three active fields. The control frames disable the encounter. Run the command in [Testing](TESTING.md) starting with `settle` to initialize the shadow map. Counts include the scene and postprocessing.

| Encounter clock | Draws off → on | Triangles off → on |
| --- | ---: | ---: |
| Entry, 1.20 s | 45 → 67 | 548,123 → 549,569 |
| Separation, 6.35 s | 66 → 68 | 680,235 → 687,899 |
| Landfall, 9.62 s | 106 → 107 | 772,147 → 773,043 |

The isolated entry shot includes first-use work. In a separate run that drew the station models before the asteroid, the entry frame used 48 draws and 549,341 triangles. Avoid attributing the entire cold difference to the visible meteor. The rock, flare and instanced tail account for three scene draws. The water lobe reuses the droplet shader. The 448 billboards share one draw, and the pressure front and cooling patch reuse the sea mesh. Transparent overdraw, texture bandwidth and shader instructions still cost time. These samples do not predict frame time on a physical GPU.

The new station details use one opaque batch per visible tower. The four batches contain 2,376, 5,928, 4,720 and 4,700 triangles respectively. They share a material and use no new shadow maps. The close staircase reuses the roughness texture to place deposits.

In Build 22 and Build 23, after the first game frame, browsers with idle callbacks and parallel shader compilation can prepare the lava, ocean and vapor groups in sequence against the linear scene target. Preparation stops scheduling work at hatch release. Immediate skips, unsupported browsers and other material variants still use on-demand compilation. To assess hitching on target hardware, record a fresh launch with the full briefing and a second fresh launch skipping immediately. Compare the longest frames across the hatch and first second at the helm. The offline camera checks bypass this path.

## Build 23 liquid budget

The standard setting uses the spectral wake and reconstructed spray when HDR is available. MSAA is opt-in. **Balanced** keeps the spectral wake but disables the new spray passes. **Eco** uses the previous grid and mesh spray. **Detail** requests both fluid effects and MSAA. The interactive settings panel persists each switch separately. The walkthrough ignores saved preferences.

### Fixed-camera comparison

Offline Chromium with SwiftShader, seed 42, 736 × 460, no planar mirror. The Haven pair follows a warm-up draw at the same location. At the crater, the first shot incurs additional first-use work. Counts include all passes. The comparison switches between the two spray paths in the same build. Both have the spectral globe.

| View | Spray path | Scene samples | Draws | Triangles |
| --- | --- | ---: | ---: | ---: |
| Haven at 9.25 s | Mesh | 1 | 100 | 723,682 |
| Haven at 9.25 s | Reconstructed | 1 | 104 | 672,154 |
| Haven at 9.25 s | Reconstructed | 4 | 104 | 672,154 |
| Crater at 2.25 s | Reconstructed | 1 | 58 | 491,793 |
| Ejecta at 2.84 s | Reconstructed | 1 or 4 | 67 | 508,303 |

At Haven, four more draws removed 51,528 triangles. Each occupied frame has a depth pass, additive thickness pass, two filters and one composite. The composite replaces the mesh spray draw. Those passes consume bandwidth and shader time. Equal draw counts with and without multisampling do not imply equal cost. The test machine exposes software rendering only. Mac GPU frame time, memory pressure and Safari behavior remain unmeasured.

A separate offline keyboard run loaded the actual Build 23 player at 1024 × 576 with its normal reflection settings. The selected frames submitted 246 draws at the helm, 114 at breakaway and 208 at the steam wall. The harness suppresses rendering between these samples, including the ready screen. The first helm shot includes initialization. These counts are unsuitable for comparing steady-state frame times with the fixed-camera table.

### CPU probes

Run from the project root with Node 24. The probes do not include browser scheduling, upload time or GPU execution.

```sh
node tests/ocean-modes.test.mjs --profile
node tests/impact-particles.test.mjs --profile
node tests/spectral-wake.test.mjs --profile
```

One shared Cloud run on Node 24.22.3 gave the following elapsed times. The wake case drives at 26 m/s. At 60 Hz every other spectral frame can skip the FFT and upload. The 30 Hz case better represents the cost of a single active step.

| Work | Median | 95th percentile |
| --- | ---: | ---: |
| Globe synthesis and packing, 895 frames | 0.101 ms | 1.636 ms |
| Pressure phase, 168 samples | 0.319 ms | 5.446 ms |
| Entire active splash, including free flight | 0.019 ms | 2.085 ms |
| Spectral wake and packing at 30 Hz | 0.706 ms | 8.195 ms |
| Previous wake and packing at 30 Hz | 0.915 ms | 6.886 ms |
| Spectral wake and packing at 60 Hz | 0.372 ms | 9.282 ms |
| Previous wake and packing at 60 Hz | 0.370 ms | 6.847 ms |

The shared host had large timing spikes. The new wake used 30 packs per second at either cadence and the previous wake used one per display frame in this test. At 60 Hz that changes the raw RG8 upload payload from 1,505,280 to 245,760 bytes per second. The spectral solver's higher tail latency warrants a device comparison before raising the grid size.

### Limits and next measurements

- The 96-mode profile uses 24,576 basis evaluations per active frame and a 4 KiB upload. Identical clocks and inactive frames skip synthesis. The moving Fourier patch stays on the CPU so contact probes read it directly. At 64² this avoids a GPU readback and repeated transform passes.
- The splash uses 768 particles and twelve pressure steps. The renderer accepts 4,096 sphere samples including storm beads. Two single-sample half-float textures are limited to 400,000 pixels each, about 6.4 MB combined before depth. Invisible particles skip the passes. Filtering and compositing cover occupied tiles. A screen-space surface cannot recover geometry hidden behind another layer.
- MSAA applies only to the HDR scene target. Subject to format support it tries 4× and then 2× within six million total samples. At most about 72 MB of additional color and depth sample storage is budgeted before driver overhead. The separate backdrop remains single-sampled. At 1920 × 1080 a device offering only 4× will skip MSAA. Lowering render scale can fit that budget. A failed framebuffer check disables MSAA.
- Compare the real target browser with spray and MSAA independently enabled before increasing either budget. Measure first use, steady helm, the twelve seconds after reboarding and the final wave. A WebGPU particle sidecar would also require adapter availability, readback latency and device loss tests on the target, plus a WebGL fallback. This release stays on WebGL 2 and has no sidecar or second renderer.
