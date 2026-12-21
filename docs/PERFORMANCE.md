# Performance and rendering

## Reproduce a gameplay measurement

1. Open the same standalone release on the target computer. Record browser version, GPU, power mode, device pixel ratio, viewport and quality preset. Keep the tab visible and avoid resizing.
2. Press **Space** at the launch screen. Leave the skiff still, looking toward Haven. Wait for shaders to warm up. Open **T** and choose **Measure 60 frames**.
3. Record the buffer dimensions, HDR or fallback path, median frame interval, CPU submission time, GPU query count and time, and draw count. Repeat three times at each quality level. Record a separate run on the stairs and while observing the ocean with **V**.
4. Compare like-for-like repetitions. At 60 Hz the frame budget is 16.7 ms, at 30 Hz it is 33.3 ms. CPU submission can overlap GPU work. The frame interval includes scheduling. A GPU time of “unavailable” means the timer extension or valid samples were missing.

[The frame meter](../src/ui/meter.ts) collects 60 submissions and up to 59 inter-frame intervals. It limits outstanding asynchronous GPU queries to five and rejects disjoint samples. Capture one frame with the browser's graphics tools if pass attribution is needed. Count the planar reflection, shadow updates, transparent draws, bloom and final resolve separately.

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

- The main buffer is capped at 2.25 million pixels and a pixel ratio of 1.5 before scaling. Balanced uses 75% scale, Eco 55%. Eco disables reflection, refraction and bloom. Tuning leaves movement and thermal time unchanged.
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

After the first game frame, browsers with idle callbacks and parallel shader compilation can prepare the lava, ocean and vapor groups in sequence against the linear scene target. Preparation stops scheduling work at hatch release. Immediate skips, unsupported browsers and other material variants still use on-demand compilation. To assess hitching on target hardware, record a fresh launch with the full briefing and a second fresh launch skipping immediately. Compare the longest frames across the hatch and first second at the helm. The offline camera checks bypass this path.
