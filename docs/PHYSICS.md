# Physics and motion

The scene uses metres, seconds and radians. Height is +Y and the starting skiff faces −Z. The Sun is a fictional navigable surface. The model prioritizes consistent contact, steering and visible cause and effect.

## Clock and forces

The frame loop bounds a display interval at 250 ms and divides it into updates of at most 1/60 s. The skiff approaches target speed by exponential relaxation, `v' = target + (v − target) exp(−response Δt)`. Drift from the solar current translates the hull independently of the view. Jet drag and impacts reduce forward speed. Steering assist can be cancelled with manual steering or reverse.

Each projector raises the target sea state by a quarter. The response follows `r' = r + (active / 4 − r)(1 − exp(−1.25 Δt))`. The sea clock advances at `1 + 0.64r` after hatch release. Integrating this clock keeps wave phase continuous through a switch. Each active field tracks its age. Retreat ramps after the youngest field has propagated for 0.6 seconds. Switching one off preserves the retreat already earned.

## Suit and stairs

`getHeatRate` is zero aboard, at the port or on a cable. Exposed pilots accumulate 1.6 percentage points of heat per second by default. `getRemainingSafeTime` returns infinity without exposure, otherwise `(100 − heat) / rate`. A protected suit sheds heat at 28 points per second. Coupling seals immediately and the gauge rises over 1.65 seconds. The landing extends through step four.

The walk solver projects camera-relative input onto local radial and tangential axes, clamps the radial component at the rails and integrates angle at the mean of the old and new radii. Both the visible deck and the pilot inherit the same platform transform. The trigger for bracing at Rift is a timed ballast impulse. The recovery model does not simulate falling bodies.

## Surface, contact and wildlife

- **octopus.ts** combines the mantle, eyes and eight separate tapered arms in a single mesh. **pelagic.ts** submits one instanced school and one instanced pair. Their paths, orientation and animation use ocean-local coordinates and the simulation clock. Like the rest of the small marine life, they are omitted from the planar reflection pass.

- **hydrodynamics.ts** samples seven hull stations. Damped trim and roll follow differential buoyancy, steering and braking. Lift is limited by thrust and planing speed. A descending bow loads the hull as it crosses a rising wave. **buoyancy.ts** estimates the loads on each ballasted projector from eight points outside its sheltered landing. Stair coordinates, the lever and the pilot use the same deck transform.
- **liquid.ts** models four shallow-water slosh modes over the submerged exchanger. The odd modes redistribute water inside the liner. Nonlinear pressure and damping limit wall run-up. Small capillary waves, ember impacts and the meniscus are visual details. The overflow model lowers the free surface by up to 5.2 cm. The make-up pump recovers 1.4 cm per second after 0.38 seconds without spilling.
- **spill.ts** uses 50 Hz steps. Lateral load, braking, acceleration and hull slams choose the wet rail. Released parcels carry boat and rail velocity and follow gravity and drag. The model approximates volume from the integrated flow at the lip. It is a bounded visual simulation. It does not change hull mass, suit reserves or collision.
- **quench.ts** batches the sheet, spray and short-lived vapor. Contacts sample the displaced ocean, wake, projector rings, gyres and shark impacts. A 224 × 224 cooling map tracks a 56 m square around the skiff. Glass moves vertically with the surface. It stays at the horizontal impact site until heat wins or the site leaves the map. The thickest patches last about 9.4 seconds. The scripted final passage takes over from this simulation.
- **signal.ts** shares the port lantern mesh between the dock and the last wave. The last wave, spray and drifting lantern use the same rolling surface and suction target. The hand pose in **glove.ts** follows the real lever and the plug in **coolant.ts**. It does not set the camera or the player's heading.
- A 112 × 112 moving grid keeps 56 m of surface history around the boat. The shoulders displace the volume pulled from the keel. A damped wave equation transports the disturbance at 4.4 m/s. A separate heat field fades as crust cools. The solver sleeps after five seconds without a drive or impact. History outside the grid is discarded. That wave field deforms the surface and affects shading. It does not drive a second boat or recalculate steering.
- **lava-life.ts** uses a 9.81 m/s² ballistic arc for the breacher and samples moving lava and vortices for contact. The local wake and projector ripples are omitted from its crossing test. **boiling.ts**, **evaporation.ts** and **cyclone.ts** model shed droplets with inherited velocity, drag, a squared-diameter evaporation law and two plume residence times. **ocean.ts** and **effects.ts** use the same displaced water surface for the winds and ocean. The closed-form response combines a depression, a raised rim, a traveling pulse and damped rebound. These are visual approximations, without volumetric fluid simulation or physically scaled solar gravity.

## Cinematics and scope

The captain uses a skinned rig and a two-bone reach to follow the moving button. The carrier strike, jaw attachment, final wave and planetary infall use choreographed paths. The pressure wave, vapor entrainment and darkening glass model appearance and timing. They omit heat transfer through solid hull layers, compressible gas flow and gravitational N-body dynamics. The largest drop has a nominal diameter of 90 m at 45.72 m altitude. Six procedural sources lose supply as the ocean recedes.
