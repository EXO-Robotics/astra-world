# Architecture

[The entry point](../src/main.ts) creates one in-memory voyage, a browser session, the mixer and the scene. It binds settings, controls and instruments before scheduling the first frame. Both the playable edition and the walkthrough use that composition. The walkthrough director is selected at build time.

```mermaid
flowchart LR
  Inputs[Keyboard, gamepad and 99 s edit] --> Voyage[60 Hz voyage]
  Voyage --> Pilot[Suit and commissioning]
  Pilot -->|Field on| Array[Four projectors]
  Array --> Anomaly[Peak field count and tide]
  Array -->|Third field and boarding| Strike[One impact]
  Anomaly --> Sky[Stars, ocean, ejecta and suit radio]
  Strike --> Wave[Spherical wave profile]
  Wave --> Residents[City lighting and marine life]
  Strike --> Hull[Skiff and surface front]
  Array -->|All four and boarding| Rescue[Escape and reply]
  Rescue --> Residents
  Rescue --> Lens[Collapse and departure camera]
```

## Module ownership

| Directory | Owns | Useful entry points |
| --- | --- | --- |
| [core](../src/core/) | Voyage state, tuning, browser session and frame order | `state.ts`, `commands.ts`, `simulation.ts`, `feedback.ts`, `frame.ts` |
| [simulation](../src/simulation/) | Surface sampling, hull response, deck transforms, overflow and boiling | `sea.ts`, `hydrodynamics.ts`, `buoyancy.ts`, `liquid.ts`, `spill.ts`, `meteor.ts` |
| [gameplay](../src/gameplay/) | Routes, ports, starter cues, moving decks and cable | `route.ts`, `deck-challenge.ts`, `projector.ts`, `coolant.ts` |
| [input](../src/input/) | Browser events, analog input and action dispatch | `commands.ts`, `controls.ts`, `controller.ts` |
| [ui](../src/ui/) | Readouts, contextual instructions, controls and profiling | `hud.ts`, `prompts.ts`, `suit.ts`, `dom.ts`, `settings.ts`, `meter.ts` |
| [rendering](../src/rendering/) | Scene construction, lights, shaders, reflections and postprocessing | `stage.ts`, `lighting.ts`, `surfaces.ts`, `reflections.ts`, `finishing.ts` |
| [world](../src/world/) | Ocean ecosystem, visible weather, plasma and astronomy | `cosmos.ts`, `weather.ts`, `falls.ts`, `cyclone.ts`, `lunar.ts`, `meteor.ts` |
| [entities](../src/entities/) | Mesh construction and character animation | `model-kit.ts`, `skiff.ts`, `nautilus.ts`, `spires.ts`, `carrier.ts`, `captain-rig.ts`, `flight-lead.ts` |
| [cinematics](../src/cinematics/) | Camera, timed sequences and walkthrough | `voyage.ts`, `launch.ts`, `rescue.ts`, `reel.ts`, `screening.ts` |
| [audio](../src/audio/) | Web Audio graph, spatial effects and voice synchronization | `mixer.ts`, `sound.ts`, `comms.ts`, `fire.ts` |

## A frame in order

1. Read the controller even when the pause dialog or replay screen has stopped the simulation. Keyboard and pointer events map to semantic controls in [input/commands.ts](../src/input/commands.ts). Multiple physical bindings can hold one control. Clear held controls on transitions between the skiff and the stairs.
2. Advance the voyage in fixed steps with [the 60 Hz accumulator](../src/core/timing.ts). The 99-second director samples its own recorded input sequence at 60 Hz. The game uses the player's current inputs. Both `action` and `step` call [transition](../src/core/simulation.ts). It applies one semantic action or a bounded time step and returns ordered events.
3. Consume events after each substep using one reusable array. This lets an assisted activation take effect before the next substep of the same frame. [Feedback](../src/core/feedback.ts) handles cues and camera recoil. A switch emits the same activation for a manual stroke and an assisted crank. Briefing cues, strike contact and the city response are emitted as their respective clocks advance.
4. Pose the four decks. Update ocean displacement, camera and boat, then the water in the boat, local wake, glass and atmosphere. Position the detailed staircase at the active site. Distant decks keep independent lenses, signals and fields.
5. Update the HUD for live play. Render a planar reflection when due, prepare visible liquid tiles, then draw the scene, optional bloom and final resolve. The walkthrough composites its own title and captions after the scene render.

## State and clocks

`State` owns the physical run, including the four switch flags and their ages. Restart resets it in place, preserving references held by the scene. `Session` owns focus, controller layout, held keys, dialog and presentation clocks. The tune panel mutates one shared settings object. [Preferences](../src/ui/preferences.ts) restore a validated subset of graphics, sound and comfort values in the interactive edition only.

[State](../src/core/state.ts) carries one voyage phase at a time.

| Phase | Data specific to this phase | Exit |
| --- | --- | --- |
| Briefing | Launch time | Skip or reach launch time |
| Helm | Navigation path | Land at a nearby pier or enter the finale |
| Ashore | Stair position, aim, gait, tether, coolant, starter | Return aboard or respawn |
| Finale | Time and starting ocean displacement | Reach the final frame |
| Finished | None | Restart |

Only the ashore phase owns the starter. After priming, the selected mechanism is a ratchet, alignment servo, pressure valve or phase synchronizer. [Commissioning](../src/gameplay/commission.ts) owns these instruments and projects each one to a common dial and target band. An array lock follows the final local operation if required. Releasing after activation clears the latch. The meteor has an independent lifetime, from dormant to armed with a site, then active with a clock on boarding. Inactive strike and finale clocks return `null`. The render pipeline maps inactivity to negative time where shaders require it. Gameplay transitions use the discriminants. Scripted walkthrough cuts install explicit phase snapshots, then resume the same transition logic.

The launch clock drives the captain, voice and hatch. The surface clock integrates roughness to avoid phase jumps. Finale time runs for 42 seconds. `finaleClock` pauses the destructive part of the sequence from seconds 6 to 12 while the underwater city responds. For camera and render changes, check both game and walkthrough editions.

The [activation shot](../src/cinematics/field-shot.ts) belongs to the current pilot and runs on the activated field’s clock. During live play the sea and pressure front advance while the pilot’s movement, starter and heat wait. The camera and the strands use the same [field axis](../src/gameplay/field-axis.ts). The shot blends toward the moving contact patch in deck coordinates and unwinds to the saved walking direction without writing to the pilot’s heading. Pausing suspends the shot. Steady decks bypasses it.

## Rendering boundaries

The surface module re-exports materials built from shared uniforms and shader code. Separate files implement the lava, ocean pressure response, skiff tank, sky and droplets. The projector and ocean use a shared displacement function so the stream tips meet a moving surface. Avoid adding a second simulation clock in a shader.

Model construction is split between reusable geometry and materials, ship, pilot, glove, switch, staircase and skiff. The captain's mesh and skeleton are built separately from pose sampling and hand placement. Weather creates six fall paths once, then uses their shared phase and stream positions for current water, historical vapor and sound.

## Liquid rendering

[The wake controller](../src/rendering/wake.ts) owns the currently selected CPU solver and its RG8 map. It disposes the previous texture on a tier change and hands the same field to coolant contact probes. With GPU fluids enabled, a 256² visual patch receives the same pressure sources. The CPU field keeps contact tests synchronous. The main sea and skiff use the same analytic long swell and landfall clock across all settings.

[The liquid layer](../src/rendering/liquid-layer.ts) combines position-based impact particles with samples along the axes of detached weather beads. Large water bodies retain their continuous mesh and fluid neck. When HDR is unavailable or the option is off, the original instanced spray and impact billboards draw instead. The CPU impact solver first allocates on visible contact. With GPU fluids enabled, the controller tests framebuffer support and warms the texture-backed solver. Only the test harnesses read back particles and wave heights. The GPU path draws both weather beads and impact spray into the same depth and thickness targets.

[Fluid tiles](../src/rendering/fluid-tiles.ts) project sphere bounds and consolidate a 32 × 24 occupancy mask into disjoint rows. [The screen pass](../src/rendering/fluid-screen.ts) draws nearest linear depth and adds optical path lengths. Two narrow-range filters preserve discontinuities. Depth uses a whole and fractional channel to retain gradients at long range. The composite reconstructs eye-space normals, tests scene depth, and shades reflection, refraction and absorption. Overlapping splats can overestimate thickness. The nearest visible layer is the only reconstructed surface.

[The scene target](../src/rendering/scene-target.ts) checks HDR framebuffer completeness and the intersection of supported color and depth sample counts. It caches framebuffer handles until a resize, sample change or context restore. Just before the first refractor, a same-size color blit resolves the opaque scene to a single-sample backdrop. Later transparent water uses that same backdrop. The mirror and bloom remain single-sampled.

## Build boundaries

`assets/` contains the source recordings and the two media inputs. Vite inlines the MP3 mix and JPEG cover. The photographer in `tools/cover.ts` has its own build entry and never replaces application source text. Packaging writes a classic script and hashes its exact inline text for the content security policy. Release verification reads the stored pages as immutable references. See [Testing](TESTING.md).
