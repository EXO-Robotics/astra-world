import horizon from '../assets/nautilus.jpg?inline'
import { start } from './core/simulation.ts'
import { createSession } from './core/session.ts'
import { createStage } from './rendering/stage.ts'
import { createMixer } from './audio/mixer.ts'
import { setupSettings } from './ui/settings.ts'
import { setupFullscreen } from './ui/fullscreen.ts'
import { bindInput } from './input/controls.ts'
import { createHud } from './ui/hud.ts'
import { startLoop } from './core/frame.ts'

document.documentElement.style.setProperty('--horizon', 'url("' + horizon + '")')

const state = start()
const session = createSession()
const audio = createMixer(state, session)
const stage = createStage(state, session, audio)
const settings = setupSettings(session, stage, audio)
if (import.meta.env.MODE !== 'walkthrough') setupFullscreen()
stage.warmHelm()
const input = bindInput(state, session, stage, audio, settings)
const hud = createHud(state, session, stage, audio)

startLoop(state, session, stage, audio, input, hud)
