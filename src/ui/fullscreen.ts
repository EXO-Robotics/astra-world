import { el } from './dom.ts'

// Expand the document so the canvas, controls and dialogs stay together.
export function setupFullscreen() {
  const root = document.documentElement
  const button = el('fullscreen') as HTMLButtonElement
  const notice = el('screenNotice')
  notice.onanimationend = () => (notice.hidden = true)
  const installed = matchMedia('(display-mode: standalone)').matches
  const page = document as Document & {
    webkitFullscreenElement?: Element
    webkitFullscreenEnabled?: boolean
    webkitExitFullscreen?: () => Promise<void>
  }
  const target = root as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> }
  const native = () => !!(page.fullscreenElement || page.webkitFullscreenElement)
  let mode: 'window' | 'fullscreen' | 'expanded' = 'window'
  let explained = installed
  function display(next: typeof mode) {
    mode = next
    const wide = mode !== 'window'
    root.classList.toggle('wide', wide)
    button.setAttribute('aria-pressed', String(wide))
    button.title = mode === 'expanded' ? 'Exit expanded view' : wide ? 'Exit fullscreen' : 'Fullscreen'
    button.setAttribute('aria-label', button.title)
    notice.hidden = true
    if (next === 'expanded' && !explained) {
      explained = true
      notice.textContent = /iPhone|iPod/.test(navigator.userAgent)
        ? 'For fullscreen in Safari, tap Share → Add to Home Screen and open as a web app.'
        : 'Expanded view · This browser blocked fullscreen.'
      notice.hidden = false
    }
  }
  function sync() {
    if (native()) display('fullscreen')
    else if (mode === 'fullscreen') display('window')
  }
  document.addEventListener('fullscreenchange', sync)
  document.addEventListener('webkitfullscreenchange', sync)
  button.onclick = async () => {
    button.blur()
    button.disabled = true
    try {
      if (native()) {
        if (page.exitFullscreen) await page.exitFullscreen()
        else await page.webkitExitFullscreen?.()
      } else if (mode === 'expanded') display('window')
      else if (root.requestFullscreen && document.fullscreenEnabled)
        await root.requestFullscreen({ navigationUI: 'hide' })
      else if (target.webkitRequestFullscreen && page.webkitFullscreenEnabled !== false)
        await target.webkitRequestFullscreen()
      else display('expanded')
      sync()
    } catch {
      display(native() ? 'fullscreen' : 'expanded')
    } finally {
      button.disabled = false
    }
  }
  display(native() ? 'fullscreen' : 'window')
}
