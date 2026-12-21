# Assets and attribution

The project is publicly viewable and its public builds may be played. Original project materials remain all rights reserved; see [LICENSE](../LICENSE). Third-party components retain their own licenses.

| Resource | Provenance and use |
| --- | --- |
| Scene, HUD, shaders and procedural sound | Project source in `src/`. The competition examples informed the visual goals. They contribute no bundled scene or asset files. |
| README hero and animation | Rendered locally from the Build 27 walkthrough. Both stay outside the offline releases. |
| Cover | [nautilus.jpg](../assets/nautilus.jpg), an in-engine render. [The cover tool](../tools/qa-cover.mjs) writes candidate photos under the ignored QA directory. |
| Captain and launch effects | Seven original files sourced from EXO-Robotics/astra-world-sounds. The [manifest](../assets/launch-audio/sources.json) records paths and Git blob identifiers. Only the [stereo mix](../assets/briefing.mp3) ships. See the [cue sheet](BRIEFING.md). |
| Three.js and addons | Version 0.180.0, MIT. The [license](THREE-LICENSE.txt) is embedded in each standalone HTML export. |
| Development tools | TypeScript, Three.js types, Vite, esbuild, ESLint, typescript-eslint and Prettier are development dependencies. See [package.json](../package.json) and the [lockfile](../package-lock.json). The optional browser harness uses Playwright and Chromium. |

## Astronomy references

The visual designs draw on OpenStax, *Astronomy 2e*, especially the following sections.

- [The Structure and Composition of the Sun](https://github.com/openstax/osbooks-astronomy/blob/main/modules/m59877/index.cnxml) describes convection cells and brief rising jets called spicules.
- [The Solar Cycle](https://github.com/openstax/osbooks-astronomy/blob/main/modules/m59878/index.cnxml) describes sunspot groups, darker umbrae and lighter penumbrae. The dark centres are cooler than their surroundings and still extremely hot.
- [Solar Activity above the Photosphere](https://github.com/openstax/osbooks-astronomy/blob/main/modules/m59879/index.cnxml) describes prominences, including loops of suspended plasma near active regions.
- [Phases and Motions of the Moon](https://github.com/openstax/osbooks-astronomy/blob/main/modules/m59788/index.cnxml) explains synchronous rotation.

The real Sun is plasma. Astra's lava sea, spiral currents that move a motorboat and the connection between the projectors and solar activity are fictional. No reference images, textures or external services are needed to play.
