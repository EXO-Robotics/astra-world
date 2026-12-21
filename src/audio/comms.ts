import recording from '../../assets/briefing.mp3?inline'
import { launch, type BriefingEvent } from '../cinematics/launch.ts'
import type { ambience } from './sound.ts'

// The entire launch mix, including the wave and strike, travels in
// the game. Decode directly into the existing mixer, without a fetch or URL.
export function comms(mixer: ReturnType<typeof ambience>) {
  const { ctx, radio } = mixer
  const bytes = Uint8Array.from(atob(recording.slice(recording.indexOf(',') + 1)), (c) => c.charCodeAt(0))
  let audio: AudioBuffer | undefined, source: AudioBufferSourceNode | undefined
  let anchor = 0
  const level = ctx.createGain()
  level.gain.value = 0.74
  level.connect(radio)
  // Blend a mono fold-down of the launch track
  // for players who prefer less motion.
  const stereo = ctx.createGain(),
    mono = ctx.createGain()
  mono.channelCount = 1
  mono.channelCountMode = 'explicit'
  mono.gain.value = 0
  mono.connect(level)
  stereo.connect(level)
  function width(n: number) {
    stereo.gain.setTargetAtTime(n, ctx.currentTime, 0.024)
    mono.gain.setTargetAtTime(1 - n, ctx.currentTime, 0.024)
  }
  const ready = ctx
    .decodeAudioData(bytes.buffer)
    .then((b) => {
      audio = b
    })
    .catch(() => {
      // Subtitles remain available on browsers without MPEG decoding.
      console.warn('Radio audio unavailable. Showing the subtitled briefing.')
    })
  function stop() {
    if (source) {
      source.stop()
      source.disconnect()
      source = undefined
    }
  }
  function sync(time: number, play: boolean) {
    if (!play || !audio || time >= Math.min(launch.end, audio.duration) || ctx.state === 'suspended') {
      stop()
      return
    }
    if (source && Math.abs(ctx.currentTime - anchor - time) < 0.24) return
    stop()
    source = ctx.createBufferSource()
    source.buffer = audio
    source.connect(stereo)
    source.connect(mono)
    anchor = ctx.currentTime - time
    source.start(ctx.currentTime, time)
  }
  function foley(event: BriefingEvent) {
    switch (event) {
      case 'captainStep':
        mixer.cue('step', -0.56, 0.62)
        break
      case 'radioCheck':
        mixer.cue('comms', -0.21, 0.4)
        break
      case 'hatchOpen':
        mixer.cue('comms', -0.11, 0.76)
        break
      case 'stumble':
        mixer.cue('step', -0.46, 0.84)
        break
      case 'touchdown':
        mixer.cue('boil', -0.47, 0.74)
        break
    }
  }
  return { sync, stop, foley, ready, width }
}
