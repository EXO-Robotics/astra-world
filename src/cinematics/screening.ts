// Only imported by the walkthrough entry. Canvas capture receives the
// WebGL render and the game mixer. No microphone or screen permissions.
import type { ambience } from '../audio/sound.ts'
import { director, duration, departure } from './reel.ts'
import { instrument } from '../gameplay/commission.ts'
import { strokes } from '../core/starter.ts'
import { captionAt, ramp } from './launch.ts'
export function screening(
  render: HTMLCanvasElement,
  enable: () => ReturnType<typeof ambience>,
  stopVoice: () => void,
  ...args: Parameters<typeof director>
) {
  const edit = director(...args),
    state = args[0]
  const menu = document.querySelector('main')!
  const [letters, star] = Array.from(
    document.querySelectorAll('#cover path'),
    (node) => new Path2D(node.getAttribute('d')!),
  )
  const play = document.getElementById('begin') as HTMLButtonElement
  const record = document.getElementById('skip') as HTMLButtonElement
  menu.querySelector('nav')!.style.display = 'none'
  const runtime = Math.floor(duration / 60) + ':' + String(duration % 60).padStart(2, '0')
  document.getElementById('playText')!.textContent = 'Watch walkthrough · ' + runtime
  document.getElementById('skipLabel')!.textContent = 'Record a local copy'
  document.getElementById('skipKey')!.hidden = true
  const mime =
    typeof MediaRecorder === 'undefined'
      ? null
      : [
          'video/mp4;codecs=avc1.42E01F,mp4a.40.2',
          'video/mp4',
          'video/webm;codecs=vp9,opus',
          'video/webm',
        ].find((m) => MediaRecorder.isTypeSupported(m))
  record.hidden = !mime || !HTMLCanvasElement.prototype.captureStream
  const output = document.createElement('canvas')
  output.width = 1280
  output.height = 720
  const ctx = output.getContext('2d')!
  const fit =
    'position:fixed;inset:0;width:min(100vw,177.7778vh);height:min(56.25vw,100vh);margin:auto;pointer-events:none'
  output.style.cssText = fit
  render.style.cssText = fit
  menu.style.zIndex = '3'
  document.body.style.background = '#000'
  document.body.append(output)
  let t = 0,
    playing = false,
    recording: MediaRecorder | undefined,
    paused = false
  let audio: ReturnType<typeof ambience> | undefined
  let audioOut: MediaStreamAudioDestinationNode | undefined
  let first = true
  const save = document.createElement('a')
  save.style.cssText =
    'position:absolute;bottom:6%;left:6.5vw;pointer-events:auto;color:white;padding:9px;background:#091624'
  save.hidden = true
  menu.append(save)
  function capture(mixer: ReturnType<typeof ambience>) {
    if (!mime || !(mixer.ctx instanceof AudioContext)) return
    const stream = output.captureStream(30)
    audioOut ??= mixer.ctx.createMediaStreamDestination()
    mixer.output.connect(audioOut)
    stream.addTrack(audioOut.stream.getAudioTracks()[0])
    const writer = new MediaRecorder(stream, {
      mimeType: mime,
      videoBitsPerSecond: 8500000,
      audioBitsPerSecond: 192000,
    })
    const chunks: Blob[] = []
    writer.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data)
    }
    writer.onstop = () => {
      if (audioOut) mixer.output.disconnect(audioOut)
      stream.getVideoTracks().forEach((track) => track.stop())
      if (!chunks.length) return
      const file = new Blob(chunks, { type: writer.mimeType })
      const ext = writer.mimeType.includes('mp4') ? 'mp4' : 'webm'
      if (save.href) URL.revokeObjectURL(save.href)
      save.href = URL.createObjectURL(file)
      save.download = 'Nautilus-The-Falling-Sea.' + ext
      save.textContent = 'Save ' + ext.toUpperCase() + ' · ' + (file.size / 1048576).toFixed(1) + ' MB'
      save.hidden = false
    }
    recording = writer
  }
  function begin(write = false) {
    if (playing) return
    audio = enable()
    audio.set(true)
    audio.pause(false)
    if (write)
      try {
        capture(audio)
      } catch {
        record.textContent = 'Recording unsupported on this device'
        record.disabled = true
        audio.set(false)
        return
      }
    menu.hidden = true
    playing = first = true
    paused = false
    last = undefined
    t = 0
  }
  play.onclick = () => begin()
  record.onclick = () => begin(true)
  function pause(value: boolean) {
    if (!playing || value === paused) return
    paused = value
    audio?.pause(paused)
    if (paused) stopVoice()
    if (paused && recording?.state === 'recording') recording.pause()
    if (!paused && recording?.state === 'paused') recording.resume()
  }
  function stop() {
    if (recording && recording.state !== 'inactive') recording.stop()
    recording = undefined
    playing = false
    audio?.set(false)
    stopVoice()
    menu.hidden = false
    document.getElementById('playText')!.textContent = 'Replay walkthrough'
  }
  window.onkeydown = (e) => {
    if (e.repeat || e.altKey || e.metaKey || e.ctrlKey) return
    if (!playing) {
      if (e.code === 'Enter' && e.target === document.body) begin()
      return
    }
    if (e.code === 'Escape') stop()
    if (e.code === 'Space') {
      e.preventDefault()
      pause(!paused)
    }
  }
  window.addEventListener('blur', () => pause(true))
  window.addEventListener('focus', () => pause(false))
  function advance(dt: number) {
    const step = first ? 0 : dt
    first = false
    t = Math.min(duration, t + step)
    return edit.advance(t)
  }
  let last: string | undefined,
    lastReading = ''
  function draw() {
    const subtitle = captionAt(state.intro)
    const label = subtitle || edit.title(t)
    // The in-world display is tiny at phone size. Mirror its live data in
    // the caption area, including in the locally recorded video.
    const drive = state.starter
    const meter = instrument(drive)
    const reading = meter
      ? meter.label +
        '  ' +
        meter.value +
        (drive.kind === 'valve' ? '     Heat  ' + Math.round(drive.temperature * 100) + '%' : '')
      : drive.kind === 'ratcheting'
        ? 'Crank  ' + drive.taps + ' / ' + strokes
        : ''
    if (recording || label !== last || reading !== lastReading || t >= departure - 0.4) {
      ctx.clearRect(0, 0, 1280, 720)
      if (recording) ctx.drawImage(render, 0, 0, 1280, 720)
      ctx.textAlign = 'center'
      if (t >= departure - 0.4) {
        ctx.fillStyle =
          'rgba(1,8,17,' +
          (ramp(t, departure - 0.4, departure) * (1 - ramp(t, departure, departure + 0.48)) +
            ramp(t, duration - 0.45, duration)) +
          ')'
        ctx.fillRect(0, 0, 1280, 720)
        ctx.globalAlpha = ramp(t, departure, departure + 0.7) * (1 - ramp(t, duration - 0.62, duration))
        ctx.save()
        ctx.translate(336, 356)
        ctx.strokeStyle = '#fffaf0'
        ctx.lineWidth = 3.8
        ctx.stroke(letters)
        ctx.fillStyle = '#ffdb94'
        ctx.fill(star)
        ctx.restore()
        ctx.fillStyle = '#ffda9c'
        ctx.font = '500 25px system-ui'
        ctx.fillText('T H E   F A L L I N G   S E A', 640, 495)
        ctx.font = '500 28px system-ui'
        ctx.fillStyle = '#97e5f1'
        ctx.fillText('Last transmission from Atlantis', 640, 587)
        ctx.font = '600 40px system-ui'
        ctx.fillStyle = '#fffcf1'
        ctx.fillText('We made it, pilot.', 640, 641)
        ctx.globalAlpha = 1
      } else if (label || reading) {
        const top = reading ? 475 : 535
        const shade = ctx.createLinearGradient(0, top, 0, 720)
        shade.addColorStop(0, '#000a1600')
        shade.addColorStop(0.6, '#000611bb')
        shade.addColorStop(1, '#000611f9')
        ctx.fillStyle = shade
        ctx.fillRect(0, top, 1280, 720 - top)
        ctx.fillStyle = subtitle ? '#fffcf1' : '#ffedcb'
        ctx.font = '500 35px system-ui'
        ctx.shadowColor = '#000'
        ctx.shadowBlur = 9
        ctx.fillText(label, 640, 657, 1152)
        if (reading) {
          ctx.font = 'bold 34px ui-monospace, Menlo, monospace'
          ctx.fillStyle = '#9af7ff'
          ctx.fillText(reading, 640, 603)
        }
        ctx.shadowBlur = 0
      }
      last = label
      lastReading = reading
    }
    if (recording?.state === 'inactive') recording.start()
    if (t >= duration) stop()
  }
  return {
    advance,
    pose: () => edit.pose(t),
    draw,
    idle: () => !playing || paused,
    volume: () => 1 - ramp(t, departure - 0.15, duration - 0.4),
  }
}
