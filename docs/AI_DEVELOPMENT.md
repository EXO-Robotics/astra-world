# AI-assisted development

The project owner supplied the premise, reference imagery, audio direction, recordings, playtest feedback and priorities. The competition examples supplied visual targets such as material contrast, readable lighting and first-person presentation.

Codex and specialist agents helped implement and review the simulation, rendering, motion, audio mix, control paths, walkthrough and tests. Examples of feedback that shaped the work include decoupling sharks from view direction, preserving manual stair movement, making the coolant cable continuous, and giving the city time to respond before the flare.

The engineering pass used Build 21 as its reference. It separated the entry point and renderer, added regression checks, and compared fixed frames from the private standalone files. See [Testing](TESTING.md) for the reproducible procedure.

Automated comparisons only cover the sampled moments and inputs. A human playtest is still needed for physical controller feel, accessibility, motion comfort, voice balance and the quality of the final recording on the target device. No competition ranking or judging process is assumed.
