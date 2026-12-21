# Build history

## 29 · Touch controls and sound

- Added a floating analog stick that appears under the left thumb and disappears on release. Swipe on the right to look around or use the action buttons while moving. The camera follows the spiral during touch movement and faces the console on arrival.
- Kept Boost and Guide at the helm and moved secondary views and tuning into Pause. The steering hint clears on movement. Warnings, port actions and projector instructions appear when needed.
- Added fullscreen with a reduced instrument display on touchscreens. Browsers that limit fullscreen can still hide the routine gauges. On iPhone, the scene fills the available width while controls stay clear of the camera cutout.
- Enabled sound when skipping directly to the helm. Both launch paths respect mute. An interrupted audio context can be resumed with a tap.

## 28 · Last transmission

- Gave the escaping ocean and the message from Atlantis five seconds on screen. The walkthrough now lasts 99 seconds. The playable ending still lasts 42 seconds.
- Enlarged projector controls and captions. Live readings accompany each projector in the walkthrough and in its local recordings.
- Fixed replay after the full walkthrough. The director can restart the voyage and clear the final frame when watching or recording again.
- Added direct browser play and an offline hardware benchmark that records frame intervals, startup time and browser memory.

## 27 · The escape corridor

- Connected the falling ocean, diverted asteroid and final collapse through one anomaly. A last transmission and a live view of the escaping world close both editions.
- Added a servo at Gyre, a coolant valve at Flare and phase lock at Rift. Haven keeps its starter. The last projector synchronizes the array in any order. Hold assistance works at each console.
- Added district power loss, returning traffic and relayed light across Atlantis. Integrated underwater attenuation, caustic focusing, impact response, new highlight grading, multiscale bloom and a shared black hole ray table.
- Added fixed-step live play, opt-in adaptive scaling, display recovery checks and coverage of all 24 station orders in both input modes. The 97-second walkthrough operates each console.

## 26 · The captain’s fall

- Added a missed recovery step on the moving runner. The right toe sticks briefly as the other boot lifts and the torso pitches forward.
- Gave the limbs and helmet independent spring motion through the fall and catch. Kept the recorded briefing, the bite cue and the 24-second handoff to the player.
- Added contact, flight, pose and seek checks for the launch sequence.

## 25 · Projector camera and rescue signal

- Follow the gravity strands to the moving pressure patch on each spire. Ease back from three seconds and restore control at 3.7 seconds. Steady decks preserves manual control throughout.
- Suppress extra input and hold pilot heat during the shot. Keep pause and restart available.
- Use “You saved Nautilus from a solar disaster.” in both the game and the walkthrough.
- Offer GPU fluids on the walkthrough title screen. Both editions start with CPU fluids by default.
- Share launch timing across sound, animation and HUD. Represent inactive clocks explicitly in the simulation.

## 24 · Voyage transitions and GPU fluids

- Gave briefing, helm, ashore, finale and finished states their own data. The starter and asteroid use separate tagged states.
- Routed the keyboard, mouse, controller and walkthrough through semantic inputs and ordered cues. Added typed exhaustive switch checks.
- Prepared the helm before either briefing path, including immediate skip.
- Added an opt-in 256² WebGL 2 wake and 32,768-particle impact with CPU fallbacks. Added offline shader, readback and replay checks. Both editions still open as single files.

## 23 · Dispersive wakes and an ocean impact

- Closed the cleanup pass by sharing the release identifiers and finale clock across review tools. Verified the archived six-frame comparison before changing visuals.
- Replaced the separately triggered far-side spout with a 96-mode response to the original crater. The globe and gravity ribbons use the same wave profile.
- Added a 768-particle pressure solve at the crown and a tiled depth and thickness renderer for that spray and detached storm droplets.
- Coupled the local Fourier wake to the hull, sharks, vents, coolant, boiling water, projectors and the incoming impact wave. Flow and crest curvature now affect the appearance of lava crust.
- Added optional HDR scene MSAA, a refraction readback test, independent graphics controls and lower-cost fallback paths. No new runtime dependencies.

## 22 · Four silhouettes and an ocean strike

- Kept the shared Nautilus stairs and starter. Added a porcelain cradle, oxidized tide wheel, scorched radiator bank and fractured crown, with site-specific wear.
- Armed a single strike on the third active projector in any order. Boarding starts the encounter. The pilot can track it or stay at the helm.
- Linked the ocean dent, converging front, wildlife response, breakaway water, steam, glass and hull loads. Extended the private walkthrough to 97 seconds.
- Added idle shader preparation where supported and browser-local display, sound and accessibility settings.
- Added checks for the trigger, reset, heave, gallery clearance and storage failures, plus an offline camera harness.

## 21.1 · Engineering revision

- Organized gameplay source, tests, tools, audio, documentation and offline exports. Moved the existing 20 and 21 release files unchanged.
- Reduced the browser entry to composition. Separated input, settings, instruments, sound, the stage, character rig and shaders.
- Reused projector age calculations, avoided filtered arrays during substeps and skipped unchanged dial and text writes.
- Added a single verification command, lint, formatting, unused-symbol checks, private CI configuration and byte comparisons for both releases.
- Added repeatable six-frame comparisons against 21 and coverage for thermal state, projector combinations and HUD writes.

## 21 · Nautilus · The Falling Sea

Haven, Gyre, Flare and Rift received distinct approaches and deck behavior. The voyage gained hold-to-crank and steady-deck options, a calmer lava palette, a visible rescue interval in Atlantis and an 85-second walkthrough edition.

## 20 · The briefing

The launch opens with a voiced captain, timed captions, a physical door control, pod impact and shark interception. The standalone player embeds the audio mix.

## Earlier iterations

The project grew from a one-projector route into four floating stations with a cable, controller input, boost, a dynamic sea and a staged final passage. Later iterations added overflow, quenched glass, a reef octopus, tuna and barracuda. Historical playtest instructions are superseded by the [flight manual](PLAYING.md).
