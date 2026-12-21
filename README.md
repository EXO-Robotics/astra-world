# Nautilus · The Falling Sea

Astra World · Private playtest 21

This is a private offline game for a desktop browser with WebGL 2. Play with a standard gamepad or a keyboard and mouse or trackpad. The four projector buildings are separate destinations. Each has a numbered landing, a coolant port, a spiral staircase and its own gravity control. Switch them all on and return to the skiff.

## Open on a Mac

Save **Astra-World-21.html** and open that file in Safari or Chrome. The game, graphics, sound and Three.js license are inside. There is no server or installation step for play. If the file is in Downloads, press Command–Space, open Terminal and run

```sh
open -a Safari ~/Downloads/Astra-World-21.html
```

## Four approaches

Every tower keeps the same helm, coolant cable and six-stroke starter. The approach changes what you need to watch. All four can be visited in any order.

| Port | What to watch | What to do |
| --- | --- | --- |
| 01 Haven | Sheltered stairs and gold arrows | Press G and hold W to approach. Press F ashore and E to connect the suit. Follow the arrows to the lever. |
| 02 Gyre | A whirlpool cuts across the route. The tower rolls to the side. | Hold throttle through the current or go around the rim. Guidance compensates for most of the drift. |
| 03 Flare | Paired vents hiss 1.9 seconds before the first jet. The rail flashes before a surge. | Coast before the vents, then power through when the instruments say “Jets clear.” |
| 04 Rift | Droplets boil faster on approach. Failing ballast tips the deck every 6.4 seconds. | When the arrows flash amber, ease off the stick or pause your stride to brace. The deck settles after activation. |

Use **WASD** to move and drag to look around the curve. Hold **E** for 1.2 seconds at the lever, release and tap six times. The arrows turn cyan and point back down. **Q** faces down the stairs, then **W** walks down and **F** boards. Holding E again at an active lever shuts it down.

**P** or **Menu / Options** opens the controller and comfort settings. Turn on **Hold to crank** to keep holding the same button through all six strokes. Release once before attempting to shut down the drive. **Steady decks** disables tower sway, slipping and activation recoil. Boat motion continues. While paused, **X / □** toggles the crank option and **Y / △** toggles steady decks.

## Private walkthrough

Open **Astra-World-21-Walkthrough.html** separately. Click **Watch walkthrough** to see an 85-second edit rendered in the browser. Space pauses or resumes and Escape returns to the menu. The opening frame in the game itself is a still from its own 3D scene. The walkthrough opens in motion.

On browsers with compatible canvas and audio recording, choose **Record a local copy**. Keep the tab visible. After the end card, select **Save MP4** or **Save WEBM**, depending on your browser. Recording uses the game canvas and its stereo mix. It never requests the microphone, camera or screen. No video leaves the device. This is real-time capture at 1280 × 720 with a target of 30 frames per second. The speed of the device and pauses during shader compilation affect the result. Play through once first, then review the saved movie for timing and smoothness.

| Time | Sequence |
| --- | --- |
| 0–8 s | Exterior pass over the Sun, then the animals and city inside the ocean |
| 8–20 s | The captain's final orders, the hatch and the shark |
| 20–34 s | Skiff launch, boost, spill and obsidian |
| 34–48 s | Coolant line, stair climb, lever and first pressure wave |
| 48–64 s | Gyre overhead, Flare, the failing deck at Rift and last ignition |
| 64–76.5 s | Four projectors, the receding ocean and a signal from Atlantis |
| 76.5–85 s | The flare, returning wave and title |

The edit uses normal game systems at 60 simulation steps per second. It cuts between sections of the route and includes dedicated exterior, whirlpool and wildlife cameras. It leaves the full ending for the player.

## Flight deck

Click **Play briefing with sound** or press **Enter** once to allow browser audio. The 24-second first-person scene starts in the sealed carrier. The captain walks in from the left, explains the cooling stations and turns to the door release. Watch the orange button change to cyan. A wave hits the pod and throws him off the runner into the path of the breaching shark. You get control after splashdown. Captions follow the recorded performance even when muted.

**Space** skips to the helm. **P** pauses and resumes. **R** resets the voyage to the briefing. **M** toggles sound. On a standard controller use **A / ✕** to start and **B / ○** to skip. Some browsers require a click or keypress to enable audio even after accepting controller input. For the first play use the on-screen button.

## Water world wildlife · build 19

Skip the briefing and stay at the starting position. Press **V** or **RB / R1** at the helm. For a clear view, hide the HUD with **H** or **LB / L1**. After the lava shark crosses the bow, look around the city.

* **Copper reef octopus** floats over the left coral garden, drawing in water and pulsing upwards. Follow its eight arms to see the hooks curl and the paired suckers turn towards the light.
* **Yellowfin tuna** bank over the right reef. Watch for eight deep-bodied fish with bright yellow tails, finlets and silver sides that catch light as the school turns.
* **Great barracuda** patrol the lower channel in a staggered pair. Look for long straight jaws and dark bars. Their tails beat harder as they accelerate and slow during the glide.

Press **V** or **RB / R1** again to face forward. The new animals are ambient. They travel with the ocean when you activate projectors. Their sizes are exaggerated to keep them recognizable from the boat. City, reef sharks, mantas, whales and the five small shoals remain.

## Over the rail · build 18

Skip the briefing with **Space** or **B / ○**. Look slightly down at the two bow lamps with a drag or the right stick. Boost straight ahead for about half a second with **W + Shift** or **RT / R2 + L3**. Release both and let the boat coast. On a turn, look over the outer rail.

* The liner shows as water piles up on the other side. A hard stop throws a sheet over the bow. The sheet tears into spray. Listen for a short hiss and follow the vapor down to the cooling lava.
* Look slightly left as you stop. The black glass rides the moving surface. Heat opens fine cracks, then the orange glow returns. The pump tops up the boat automatically. You stay safe aboard.
* Use **T → Coolant splash** to set overflow from 0 to 1.5. Zero disables spilling and clears the glass while keeping slosh. **Steam** also affects the small clouds from boiling coolant.
* Tap **V** or **RB / R1** from the helm to watch the lead manta bank over the city. The pass repeats roughly every 55 seconds. Press again to return.
* At 01, look for the blue port lantern. The suit catches the plug when you link up. Watch the same glove wrap around the starter at the top. You can still look and move freely. Watch the right side of the wave on the last ride for a familiar object.

## Other motion checks

The motion is easiest to see without the HUD. Press **H** to hide or restore it.

1. Skip the briefing and wait four seconds. The lava shark takes a committed arc across the bow. Turn your head partway through. Look to the right for splash and a spreading pressure ring when it meets the actual moving waterline.
2. Restart and skip. Aim down into the skiff, hold **W + Shift** for a second, steer right with **D**, release and brake with **S**. The coolant moves outboard on the turn, then climbs the forward wall. Watch the reflection and the exposed liner just below the lamps.
3. Look back at the transom. The cooling fan winds down after the throttle drops. A curved hot trail follows the previous course. Spray continues under gravity after leaving the bow. After several seconds stopped, the wake settles.
4. At launch, aim a little left and up. Watch for 20 seconds. Fine drops continue downward briefly as they boil. The updraft turns their vapor back up the column. The broad plume persists after the last visible water disappears.
5. Climb 01 and start the projector. Notice how the deck moves as the swell crosses its base. The wind reaches the overhead ocean after 0.86 seconds. The water dimples under the load, piles up around its rim and sends a wave along the curved surface.
6. In **T**, compare **Sea preview** at 0 and 4. Use **Deck motion** to reduce the platform response and the lever camera impulse. **Deck motion** does not disable skiff buoyancy.

## Headphone sound check

Listen in stereo with the volume low at first. The captain stands just left of the pilot. The door motor should start after “counting on you.” Listen for the lava hitting the pod, the shark breaching to the right, a sharp bite and a splash on the left. On approach to port 01, pass a few metres to one side of the first jet. Turn to hear its position move across the headphones. Climbing reduces the crackle near the surface. The large flare has a deeper rolling roar.

**T** opens Tune. **Fire %** adjusts the procedural fire effects independently of the launch track. **Briefing width %** blends the stereo launch mix down to mono. The simulated environment retains its stereo placement.

The private EXO recordings are embedded for offline playback. See [BRIEFING.md](BRIEFING.md) for the cue sheet, original source manifest and optional rebuild process.

## Crossing the Sun

The first approach runs through a gap between two basalt shoals. The dark columns are solid. Turn away or reverse if you hit one. The skiff protects you from heat. Watch for a flickering patch of sparks and **Lava jet** in the instruments. The crossing at Flare uses a 7.2-second cycle with a 0.24-second stagger. The other vents pulse every 5.8 seconds. Time your crossing or go around. A direct hit gives the hull a shove upward and takes speed off the boat. Jets get stronger and last longer as the projectors come online.

**G** or **Y / △** plots a course around the basalt and tower bases. Keep control of the throttle to time the jets. Steering manually cancels the course. In manual steering, a vortex can capture a coasting skiff and circle it around the throat. Throttle away to escape. The guide corrects most drift while leaving a sideways pull at Gyre.

After the final tap the pilot braces, then looks up along the field. Walk, drag, move either stick, turn with the arrow keys or press **Q** to interrupt. A second kick arrives when the field hits the ocean, 0.86 seconds after ignition. The animation ends after 3.15 seconds and never moves your feet. Set **Deck motion** to zero to disable it. At a lever, press **V** or **RB / R1** to watch the pressure point. The water dimples, raises a collar around the indentation, sends a wave out and rebounds. Each field has its own moving contact point. The whole ocean moves in response to the combined pushes. Repeat the view shortcut to face the lever.

## Last passage

Board after activating all four fields. The 42-second cinematic opens with the array pushing the ocean to safety. Evaporation stops before the camera moves into Atlantis. Light travels from the palace through the city and lanterns rise from the canals. After six seconds inside the ocean the view returns to the skiff. A flare arches up toward Earth. The surface falls nearly eight metres and sweeps the skiff 69 metres toward the eruption. The current reverses, the hull rises with the returning front and a black hole appears. The lip unravels before it breaks over the boat. Watch Earth, the Moon and the other planets stretch and disappear at different times. The final shot stages the sky for the skiff camera. Infall and tidal stretching are choreographed visual effects. Replay restores the original sky. The camera and boat follow a scripted path in this sequence. After the fade, choose **Restart voyage**, press **Enter** or **R**, or tap **A / ✕**. Restart clears the projectors and returns to the launch bay. **R** also restarts mid-sequence.

The Sun is locally flat under the playable route and rolls away beyond it. An animated outer layer of glowing gas hides the far edge. The ocean response and the breaking wave use procedural surfaces and timed forces. They approximate fluid motion without a numerical fluid solver.

## Solar survey and lunar orbit

After launch, release the throttle and press **L** on a keyboard, **X** on Xbox or **□** on PlayStation. The first press gives an overhead view of the nearest whirlpool and its surroundings. Look for cinders circling the dark centre, a raised edge and a neighbouring pair of sunspots linked by luminous gas. The second press frames Earth and the Moon. The third returns to the helm. Steering, moving or looking around also returns to the helm. These views are optional. The skiff stays in the world and can drift while you observe. **H** or **LB / L1** hides the instruments.

From the helm, aim slightly right of beacon 01 toward the closest whirlpool. A short right turn of about half a second followed by around 1.5 seconds of throttle should reach the current. Release the throttle to drift. Throttle through to leave. The current translates the boat without changing your heading. Guidance compensates for drift. The boat protects you from heat throughout. **T → Whirlpool pull** adjusts the current from zero to full strength. **Lava swell** adjusts surface displacement, and **Embers** adjusts the cinders. Projector activations temporarily lift the plasma arches. The sea and currents grow rougher with each active field.

Earth appears left of the first beacon. The small cratered Moon rotates once per orbit, keeping the same side toward Earth. The camera in lunar view sits closer than the boat, outside the local steam. Watch for 36 seconds for a complete orbit, including a partial crossing of Earth's lit outline and a trip behind Earth. Sizes, inclinations and speeds are exaggerated for play. Coastlines and lunar features are original schematic artwork.

### Astronomy references

The visual designs draw on OpenStax, *Astronomy 2e*, especially the following sections.

- [The Structure and Composition of the Sun](https://github.com/openstax/osbooks-astronomy/blob/main/modules/m59877/index.cnxml) describes convection cells and brief rising jets called spicules.
- [The Solar Cycle](https://github.com/openstax/osbooks-astronomy/blob/main/modules/m59878/index.cnxml) describes sunspot groups, darker umbrae and lighter penumbrae. The dark centres are cooler than their surroundings and still extremely hot.
- [Solar Activity above the Photosphere](https://github.com/openstax/osbooks-astronomy/blob/main/modules/m59879/index.cnxml) describes prominences, including loops of suspended plasma near active regions.
- [Phases and Motions of the Moon](https://github.com/openstax/osbooks-astronomy/blob/main/modules/m59788/index.cnxml) explains synchronous rotation.

The real Sun is plasma. Astra's lava sea, spiral currents that move a motorboat and the connection between the projectors and solar activity are fictional. No reference images, textures or external services are needed to play.

## Skiff and suit

If muted, press **M** for sound. Idle for five seconds just after launch. Look over the bow for the molten wake, a shark crossing from port to starboard and the landing spray. Three harmless lava sharks now have their own positions and headings. Two swimmers steer toward intermittent sightings of the skiff and can get swept into a whirlpool, bank through the turn, then break out. The breacher has a 15-second cycle and commits to its arc when it leaves the lava. Try turning the helm or accelerating mid-jump. You can now outrun a crossing or look away from it. The reef sharks in the overhead ocean are a separate population.

The two brass instruments change as you play. The left dial reads coolant pressure. The needle sits at 100% on the boat's water circuit and drops to zero when you step out. The separate bar shows suit heat. The right dial reads engine thrust afloat, deck tilt on the stairs and turbine load by the lever.

## Coolant and stairs

After docking, step off with **F / A / ✕**. Look for the brass and cyan **COOLANT** reel by the first steps. Tap **E / X / □** once or click the socket. The line cools you immediately. Its label changes to **LINKED** and the hose follows the inside rail to your suit. The needle rises to 100% over 1.65 seconds. No refill is needed while attached. You can stop to look around for as long as you want. The boat retracts the line when you board. Reconnect once per visit.

The stair deck is 3.2 m wide. You can move across the steps and slide along either rail. Forward moves in the direction you face. Backward reverses that direction. Follow the curve by turning your view or changing your movement direction as you go. The arrow below the projector count points toward the lever or the boat. Holding a fixed heading can take you into a railing.

- On a controller, walk and strafe with the **left stick** and turn with the **right stick**. On ascent bend right, on descent bend left. Press **B / ○** to face the other way along the stairs. Click **R3** for a one-time view toward your objective.
- On a keyboard, **W/S** move forward and back, **A/D** strafe. Drag to look or use the **arrow keys**. **Q** faces up or down. Double-click the scene away from a control to face your objective.
- At the top use the lever sequence below. Turn toward the boat and walk forward down the staircase. **F / A / ✕** boards when you reach the landing.

The boat and landing cool you automatically. If you leave the landing without a cable, heat rises by 1.6 percent per second at default settings. A cold suit lasts about 62 seconds unlinked. Return to the landing to attach the line. Overheating returns you to the boat and preserves projector progress.

## Start a gravity projector

1. Stand at the lever. Hold **E** on keyboard, **X** on Xbox or **□** on PlayStation for 1.2 seconds. With a mouse, point at the lever and hold the left button. The bar fills and the electrical whir rises.
2. When the display says **Release**, let go. Tap the same control **six times**. Watch the segments light up and the lever advance. A pause of more than 3.5 seconds lets the starter unwind. Walking away cancels an incomplete start.
3. Listen for the field engaging and watch the deck tip, then settle. The numbered projector turns cyan. **V / RB / R1** looks at the flow, and pressing it again returns to your view. A separate 1.2-second hold at the active lever shuts it down.
4. For a steadier climb, open **T** and reduce **Deck motion**. Zero fixes all four platforms in place and turns off the lever camera impulse without changing the sea. With motion enabled, eight sea samples set the roll, pitch and vertical movement of each floating foundation. The fourth ignition has 1.75 times the first impulse before the deck travel limit. The deck and camera tilt together. You retain control of your heading.

## Boost and rough seas

Hold **W + Shift** for NOS. On a standard controller, hold **RT / R2** or push the left stick forward, then hold **L3** by pressing that stick down. The segmented gauge beside the speedometer shows the remaining charge. Release the boost control after emptying the tank to arm it again.

Cruise speed starts at 13 m/s. The default boost reaches 26 m/s and lasts for three seconds from full. After 0.55 seconds without boost, the tank regains a full charge over six seconds, including on foot. NOS needs forward throttle. It cuts out while turning in place or when slowing down on the approach to a pier. The boat remains safe from suit heat. You can still steer or use guidance during boost.

Each active projector adds another level of faster, steeper lava swells. The sea takes a few seconds to settle after a switch changes. Watch the pressure front roll away from a newly activated tower. The boat rises, pitches and banks with the waves. The apron at each tower shelters its stairs and cooling port.

Press **T** to adjust **Speed m/s**, **NOS multiplier** or **Lava swell**. At the bottom, **Sea preview** overrides the active count for the waves only. Try 0 through 4 without leaving the boat. At the far left, **Auto** restores the live count. Preview leaves the levers, progress and ending unchanged. Running the optional sea review script creates **Astra-World-21-Waves.html**. It shows the same frame with all five levels. Use number keys or arrows there.

## Look up from the skiff

Use **V** or **RB / R1** from open lava. Look past the swimmers to the raised citadel, bridges, terrace edges and branching coral. Compare the silhouettes from two different landings. Atlantis and the near reefs use solid geometry with material-specific highlights and two static depth maps baked at startup. The distant seabed is still a shader on the back of the globe.

## Watch and hear the storm

If muted, press **M** or click **Sound off** in the game to enable audio. Keep the tab focused. After launch, leave the boat at idle, turn slightly left of 01 and look up at the ocean rim. Watch for 15–20 seconds. The nearest large drop has a 14-second cycle. A tall solar prominence appears to the left of the first beacon roughly seven seconds after launch and repeats every 53 seconds. **H** hides the HUD for a clear view. Double-click the sky or click the right stick to recenter.

Watch the left and right edges of the nearest blue drop. Steam curls off the sides while the neck is still stretching. The smaller drops leave thin wakes behind them. As the underside foams, look for the vapor pulling into the turning arms overhead. After the blue core vanishes, the last curls keep climbing.

The release points now track lobes on the deforming liquid surface. The trails use the earlier positions and sizes of the falling water. They widen as the hot layer strips water from the drop and curve onto the same rotating paths as the funnel. This is an animated approximation of boiling and airflow. It uses one additional draw for all six storms. The fine rain at the boat still flashes into short puffs near the sea.

Low resonances and a higher harmonic respond to current speed, vent kicks, groundings, the projector and the final retreat. Listen for the low pressure pulse, broad wash and trailing hiss. The burst moves across the stereo field with the direction of the falling water. Six falls run at different rates. Very close bursts share a sound to limit buildup.

Press **T** and scroll down in Tune. **Volume %** starts at 60 and **Rain %** at 12. Set Rain to zero to hear just the other layers. **Boil intensity** adjusts both the mist at the drop and its trailing vapor. **Steam** controls all vapor including the larger plumes and vortices. These settings last until reload. Press **M** to mute again.

Accelerate to hear the motor and wake change. Step off to hear the motor fade. Listen for the coupler latch and short pressure hiss when you attach the line. Climbing, activating the projector and releasing it each have their own sound. The pause guide and switching away from the game fade out the mix.

## Controller play

Pair your controller with the computer running the browser, focus the game and press a button. The gamepad icon lights up cyan when the browser exposes a standard controller. The HUD and lever switch to its layout when you use it. Press **P** or click the gamepad icon for the paused guide. Keyboard and mouse remain available.

| Action | Xbox | PlayStation |
| --- | --- | --- |
| Throttle and steer, walk and strafe | Left stick or D-pad | Left stick or D-pad |
| Forward and reverse | RT and LT | R2 and L2 |
| NOS while accelerating forward | Hold L3 | Hold L3 |
| Look and face objective | Right stick and R3 | Right stick and R3 |
| Guide to next inactive dock | Y | △ |
| Start briefing, skip during playback, step off or board | A | ✕ |
| Cycle survey, Moon and helm aboard | X | □ |
| Attach coolant cable | Tap X | Tap □ |
| Prime, release and start | Hold X then tap X × 6 | Hold □ then tap □ × 6 |
| Shut down an active drive | Hold X | Hold □ |
| Skip briefing or face down or up the stairs | B | ○ |
| Inspect the ocean or pressure field | RB | R1 |
| Hide or restore HUD | LB | L1 |
| Pause and see controls | Menu | Options |
| Restart voyage | Hold View 1.5 s | Hold Create 1.5 s |
| Replay from the end screen | A | ✕ |

For the first run tap **Y / △** and hold the right trigger to reach port 01. Release the trigger and tap **A / ✕** to go ashore. Follow the cable and walking instructions above. Repeat at the next port. Steering hard or reversing cancels guidance.

Disconnecting the active pad or switching away during controller play pauses the run. Center the sticks and release the buttons before resuming. Press **Menu / Options** or click Resume. Only the standard browser Gamepad layout is accepted. Some browser and controller combinations expose generic names and will show Xbox labels. If you see no connection indicator in the shared Cloud desktop, use its keyboard or on-screen buttons. To give the browser direct access to the Mac controller, open the standalone file locally.

## First voyage

1. Play the 24-second briefing or press **Space** to skip. From the starting position hold **W** through the gap to dock at 01. Ease off for the first jet or take the hit. To sail in any order, steer with **A/D** and reverse with **S**. Approach the cyan coupling on the staircase side of a building.
2. **G** sets a course to the lowest numbered inactive projector. Keep holding **W** for throttle as the boat turns and approaches the port. **G** cancels assistance. Manual steering or reversing also cancels it. Release W when **F Step ashore** appears.
3. Press **F** to step off and tap **E** at the port. Watch the left dial fill and look for **Cable linked**.
4. Walk and look around the 108 steps and along the gallery. Hold **E** at the lever until prompted to release. Then tap **E** six times. Check that the active count increases and the turbine reads 100%.
5. **V** at the summit frames the pressure field. Tap V again to return. **Q** faces downhill or back uphill. Walk forward down to the port and press **F** to board.
6. Press **G** and hold **W** to leave for the next port. Connect to the new tower. Overheating or testing lava contact with **X** respawns you aboard with your switches preserved.
7. At **4 / 4** return to the boat with **F** to begin the 42-second ending. If you respawn with all four active, press **Enter** from the boat instead. The fade ends at a restart screen. **R** starts a fresh voyage, including during the ending.

## Look, listen and tune

- Drag to look around and double-click away from the instrument to recenter. Walking, strafing and toggling the lever leave the view under your control.
- **V** aboard frames Atlantis, the reefs, sharks, whales, rays and schools. Press again for the helm. For a storm view, stay at the launch point and turn a little left and up. Watch for about 20 seconds to see a complete pull, drop, eruption and recoil. **H** hides or restores the HUD.
- **T** opens Tune. Try **Drop span m**, **Steam**, **Lava swell**, **Lava bounce**, **Lava glow** and **Exposure** separately. Set **Foot heat %/s** to zero for unlimited time during visual checks.
- **Detail** is the default. **Balanced** uses 75% render scale with reduced reflection, refraction and bloom. **Eco** uses 55% scale without those three effects. The starting resolution is capped at 2.25 million pixels and 1.5 times CSS size on each axis. Tiers leave heat and travel unchanged.
- For a local performance reading, stop at the launch point, open Tune and select **Measure 60 frames**. Keep the tab visible and avoid resizing. Read the median frame interval, CPU submission and draw count. GPU time requires browser timer queries. No telemetry is sent.

## Source and checks

The independent project lives at `/workspace/astra-world`. With its existing Node 24 toolchain and local dependencies, run

```sh
npm test
npm run standalone
npm run walkthrough
npm run dev -- --host 127.0.0.1
```

Run these commands in order. The game build refreshes dist, then the walkthrough build places its entry under dist/reel. The last command is optional. Open the loopback address Vite prints for local development. The standalone command checks TypeScript, builds dist and embeds the output with a content security policy that blocks network access. The source zip omits node_modules and includes the lockfile.

The tests exercise 160 camera-relative stick directions, both rails, a five-minute connected stop, boat safety, both respawns, arbitrary switch order, safe steering approaches at three speeds, ending gates and restart. Tests include early release, starter decay, six taps and deliberate shutdown. Geometry checks cover two lava shark jump cycles, floating deck motion and recoil, 690 stair and gallery samples, six drop paths, ocean motion, storm shutoff and shark framing. The shark size check does not measure occlusion. Additional checks compare patrols under opposing helm inputs, verify vortex escape at minimum speed, exercise all four camera impulses and interruption paths, and check planetary infall and replay.

Where Playwright and Chromium are already available, these optional scripts exercise the packaged HTML. Set the CHROMIUM environment variable if the executable is outside /usr/bin/chromium.

```sh
node qa-polish.cjs
node qa-polish.cjs --assist cleared answer
node qa-screening.cjs globe wildlife quench gyre answer title
node qa-screening.cjs --record globe title
node qa-six.cjs wildlife
node qa-six.cjs spill
node qa-six.cjs spill --controller
node qa-six.cjs hands
node qa-six.cjs physics
node spill-test.mjs --profile
node liquid-test.mjs --profile
node qa-launch.cjs
node qa-briefing.cjs
ffmpeg -y -v error -f s16le -ar 44100 -ac 2 -i .qa/21/launch.pcm -b:a 192k Astra-World-21-Launch.mp3
node story-review.mjs --launch
node qa-scenes.cjs --launch
node qa-fire.cjs
node qa-six.cjs solar
node qa-six.cjs stairs
node qa-six.cjs sea
node sea-review.mjs
node qa-six.cjs route
node qa-six.cjs story
node story-review.mjs
node qa-scenes.cjs
node qa-six.cjs weather
node qa-six.cjs steam
node qa-six.cjs vapor
node qa-six.cjs ldr
node qa-six.cjs pad --orbit
node qa-file.cjs
node qa-audio.cjs
node qa-audio.cjs --finale
node qa-six.cjs reel
node qa-six.cjs breach
```

**qa-polish** checks a four-port keyboard route in the packaged HTML. Pass **--assist** to play with both comfort controls enabled. With Build 20 present, **--before** captures the same initial positions as the previous game. **qa-screening** checks the separate edit, optional native recording, pause and replay. These tests skip drawing between samples. Any video assembled by the recording test is discarded. The optional **node qa-cover.mjs 0 --full** regenerates the 1920 × 1080 title photograph from the live scene in a development build.

The route, weather, ldr and pad runs use a seeded clock with WebGL draws at checkpoints. Output goes into `.qa/21`. These accelerated runs check correctness. Use the in-game meter for live performance.

- **spill** drives the boat through a boost, throttle cut, cooldown and turn. **hands** visits the water world, attaches the hose, operates the first projector and returns to the skiff. Add frame names to limit capture, for example `node qa-six.cjs spill spill steam glass`. Add `--helm` to the spill run to leave the driving camera level.
- **wildlife** captures the water world at six intervals in offline Chromium, including a low-preset frame, and checks returning to the helm and applying throttle. The browser tests load the standalone bytes directly. They do not measure performance on Safari or check physical gamepads.
- **marine-test.mjs** samples the moving animal meshes every quarter second for three minutes. It includes arm bends, mantle contraction and tail flicks. It checks heading, water-world radius and occupancy against conservative two-metre cells around coral and city triangles. These samples do not simulate collisions between individual animals or the deforming ocean shell.
- **physics** exercises the helm, stern, vapor and pressure sequence. Use **--before** with the previous standalone file present for build 20 captures.
- **solar** checks the two survey views, lunar conjunctions, steering exit, first port, lever and return.
- **stairs** tests the socket click, mouse hold and six lever clicks and steers both ways using W and arrow keys. It captures the landing, connected line, climb, switch, descent and return.
- **sea** captures the five wave settings at one camera and time, checks keyboard NOS, release, automatic refill and disembarkation. **sea-review.mjs** embeds these captures in a second offline HTML file.
- **story** takes the full route using keyboard input, captures the storms, Atlantis, approach, pressure waves and ending, checks the black frame and restarts with a simulated controller. **story-review.mjs** embeds the captured frames into a private, offline scene viewer.
- **route** uses keyboard and mouse input through four buildings, lever release and reactivation, the ending and the Restart voyage button.
- **weather** captures the stretching water and 14 frames of breakup and vapor with planar reflections disabled.
- **steam** captures the view from the helm and a closer approach through the same storm. Add `--before` with the previous standalone file present to repeat the camera path in playtest 16.
- **vapor** records seven seconds of the drop and its wake at eight samples per second, with the audio settings of **reel**.
- **ldr** masks floating-point target support and selects Eco.
- **pad** uses simulated Gamepad API snapshots to visit all four ports with L3 boost and sound on, attach the cable, prime and start each drive, steer forward both ways with a pause on the descent, reconnect the pad, pause, switch between input devices and restart after the ending. The optional `--orbit` flag records 72 telescope images at half-second intervals. Play them at 12 fps for a six-second silent time lapse.
- **qa-file** checks offline movement and samples 60 frames in real time.
- **qa-audio** renders a seeded stereo passage through the game mixer in Chromium using OfflineAudioContext. It writes raw 44.1 kHz signed 16-bit interleaved PCM and level statistics. The optional `--baseline` mode needs the old 6.1 sound.ts saved as `.qa/21/sound61.ts`.
- **reel** renders ten seconds at ten samples per second with the game's own sound events, HUD hidden and planar reflections disabled. The JPEG frames and PCM audio in `.qa/21` can be combined into a movie. The capture rate is fixed independently of live frame rate.
- **breach** records 3.6 seconds starting one second after skipping the intro, using the same capture method. The output files are breach000.jpg through breach035.jpg and breach.pcm. Pass `--keyboard` to test a keyboard startup and shutdown after capture.

## Motion model and limits

- **octopus.ts** combines the mantle, eyes and eight separate tapered arms in a single mesh. **pelagic.ts** submits one instanced school and one instanced pair. Their paths, orientation and animation use ocean-local coordinates and the simulation clock. Like the rest of the small marine life, they are omitted from the planar reflection pass.

- **hydrodynamics.ts** samples seven hull stations. Damped trim and roll follow differential buoyancy, steering and braking. Lift is limited by thrust and planing speed. A descending bow loads the hull as it crosses a rising wave. **buoyancy.ts** estimates the loads on each ballasted projector from eight points outside its sheltered landing. Stair coordinates, the lever and the pilot use the same deck transform.
- **liquid.ts** models four shallow-water slosh modes over the submerged exchanger. The odd modes redistribute water inside the liner. Nonlinear pressure and damping limit wall run-up. Small capillary waves, ember impacts and the meniscus are visual details. The overflow model lowers the free surface by up to 5.2 cm. The make-up pump recovers 1.4 cm per second after 0.38 seconds without spilling.
- **spill.ts** uses 50 Hz steps. Lateral load, braking, acceleration and hull slams choose the wet rail. Released parcels carry boat and rail velocity and follow gravity and drag. The model approximates volume from the integrated flow at the lip. It is a bounded visual simulation. It does not change hull mass, suit reserves or collision.
- **quench.ts** batches the sheet, spray and short-lived vapor. Contacts sample the displaced ocean, wake, projector rings, gyres and shark impacts. A 224 × 224 cooling map tracks a 56 m square around the skiff. Glass moves vertically with the surface. It stays at the horizontal impact site until heat wins or the site leaves the map. The thickest patches last about 9.4 seconds. The scripted final passage takes over from this simulation.
- **signal.ts** shares the port lantern mesh between the dock and the last wave. The last wave, spray and drifting lantern use the same rolling surface and suction target. The hand pose in **models.ts** follows the real lever and the plug in **coolant.ts**. It does not set the camera or the player's heading.
- A 112 × 112 moving grid keeps 56 m of surface history around the boat. The shoulders displace the volume pulled from the keel. A damped wave equation transports the disturbance at 4.4 m/s. A separate heat field fades as crust cools. The solver sleeps after five seconds without a drive or impact. History outside the grid is discarded. That wave field deforms the surface and affects shading. It does not drive a second boat or recalculate steering.
- **lava-life.ts** uses a 9.81 m/s² ballistic arc for the breacher and samples moving lava and vortices for contact. The local wake and projector ripples are omitted from its crossing test. **boiling.ts**, **evaporation.ts** and **cyclone.ts** model shed droplets with inherited velocity, drag, a squared-diameter evaporation law and two plume residence times. **surfaces.ts** and **effects.ts** use the same displaced water surface for the winds and ocean. The closed-form response combines a depression, a raised rim, a traveling pulse and damped rebound. These are visual approximations, without volumetric fluid simulation or physically scaled solar gravity.

## Playtest measurements

With all towers sampled against the same 75% swell for 45 seconds, the root-mean-square tilt was 1.80° at Haven, 3.35° at Gyre, 3.18° at Flare and 3.88° at Rift. After the drive came online Rift fell to 2.04°. In a guided two-jet crossing the skiff slowed to 4.34 m/s on a direct hit. Waiting for the indicated gap let it cross at 11.04 m/s. See `deck-test.mjs` and `crossing-test.mjs`.

At a fixed 1024 × 576 helm view half a second after skipping, mean display luma of the exposed lava to either side of the bow dropped 11.2% from Build 20. The measure uses sRGB weights 0.2126, 0.7152, 0.0722 for rows 325–426 and columns 0–261 and 763–1023. Draws at this checkpoint remained 208 including the reflected view. The result is specific to this frame. It is not a device frame rate.

The spill probe runs a repeating boost and throttle cut at 60 updates per second. It measures the CPU time to integrate the spray, move the cooling map, and update the draw buffers. It skips GPU submission, shading, audio and all other game systems. The maximum three extra draws are the connected sheet, instanced spray and contact vapor. Obsidian is part of the existing lava pass. The probe reports median and 95th percentile wall time during active frames. Run it on an otherwise idle machine to reduce scheduling noise.

The isolated straight-line boost test compares the hull response at 4, 15, 20, 30 and 60 updates per second. First-beacon RMS tilt in the 20-second samples goes from 0.93° in the calm setting to 1.86° in the roughest. Tower edge motion is limited to 0.86 m. The reservoir stress test reached a 131 mm displacement bound. The grid test checks propagation, decay and wake retention across turns at 15–120 Hz.

**node liquid-test.mjs --profile** times only the moving wake and byte packing in Node at 26 m/s, after a one-second warmup. One Cloud run at 60 Hz measured 0.24 ms median and 1.65 ms at the 95th percentile. This excludes all graphics, uploads and the rest of the game. Browser frame rates and controller feel on a Mac require local playtesting.

With the default straight-ahead start and 60 Hz simulation steps, the skiff entered the first boarding area after 5.35 s under normal throttle and 2.82 s with NOS. The test measures travel after launch. It also checks three cruise speeds crossed with three boost multipliers over all four ports, for 36 assisted approaches.

The sea test samples 10,000 positions and times in open water per setting. These are heights relative to mean sea level at default swell. The sampled high point is not a guaranteed maximum. The hull and dock attenuation, whirlpool depressions, pressure rings and spray are excluded. Separate tests cover all five currents, 40 exits at minimum cruise speed, buoyancy and one complete lunar orbit.

| Active fields | RMS surface height | Highest sample |
| --- | --- | --- |
| 0 | 0.38 m | 1.05 m |
| 1 | 0.69 m | 1.99 m |
| 2 | 1.02 m | 3.00 m |
| 3 | 1.34 m | 4.07 m |
| 4 | 1.68 m | 5.19 m |

The optional **qa-briefing.cjs** test prints the scripted launch through the mixer and checks voice level over cabin noise, door travel, wave, bite, reentry and peak headroom. **qa-fire.cjs** renders a 48 kHz vent pass on either side followed by a cut to the final flare. This test checks direction, camera reversal, height, distance, hatch timing and pause. These recordings use scripted positions with a quiet weather bed.

The optional **--finale** check measures the flare, climb, pull and final silence. The other audio check covers the motor under boost, rougher surf, the steam burst, a breach, steps, the electrical startup and lever sounds, plus mute and pause. A separate 48 kHz stress check deliberately overlaps those sounds with volume, rain, roughness and boost turned up.

## Limits

The largest drop has a nominal span of 90 m at 45.72 m above the sea. The boiling model estimates volume loss as the droplet descends through a hot layer. Deformed meshes, particle spray and animated vapor approximate boiling and vorticity. The model has no full fluid solver. Weather can still obscure distant details. As the water world retreats, the six sources dry up and the visible storm subsides. The mix and perceived depth can vary with browser and speakers. The automated playtests use Cloud Chromium with software WebGL and simulated gamepad input. Smoothness on a particular Mac needs local verification.
