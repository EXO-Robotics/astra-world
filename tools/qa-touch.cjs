const assert = require('node:assert/strict')

// Observe the final output, including the game's mute gate. No microphone.
function listen() {
  const connect = AudioNode.prototype.connect
  AudioNode.prototype.connect = function (target, ...args) {
    if (target === this.context.destination) {
      window.ctx = this.context
      window.probe = window.ctx.createAnalyser()
      connect.call(this, window.probe)
    }
    return connect.call(this, target, ...args)
  }
}

async function route(page, tick, shot) {
  const cdp = await page.context().newCDPSession(page)
  const read = (id) => page.locator('#' + id).textContent()
  const point = async (id, idNumber = 1) => {
    const r = await page.locator('#' + id).boundingBox()
    assert(r, id + ' hidden at ' + (await read('prompt')))
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, id: idNumber }
  }
  const send = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  const stick = page.locator('#stick')
  async function forward() {
    const { width, height } = page.viewportSize()
    const start = { x: Math.round(width * 0.22), y: Math.round(height * 0.74), id: 1 }
    assert(await stick.isHidden(), 'Idle stick should be hidden')
    await send('touchStart', start)
    const ring = await stick.boundingBox()
    assert(ring, 'Touch on the left should show the stick')
    assert(Math.abs(ring.x + ring.width / 2 - start.x) < 1)
    assert(Math.abs(ring.y + ring.height / 2 - start.y) < 1)
    const move = { ...start, y: start.y - 65 }
    await send('touchMove', move)
    return move
  }
  async function tap(id, label) {
    if (label) assert.equal(await read(id), label, 'Expected ' + label + ' at ' + (await read('prompt')))
    const p = await point(id)
    await page.touchscreen.tap(p.x, p.y)
    await tick()
  }
  async function volume() {
    return page.evaluate(async () => {
      await new Promise((done) => setTimeout(done, 350))
      const values = new Float32Array(window.probe.fftSize)
      window.probe.getFloatTimeDomainData(values)
      return Math.max(...values.map(Math.abs))
    })
  }
  await tap('skip')
  await shot('helm')
  assert(await page.locator('#view').isHidden())
  assert(await page.locator('#survey').isHidden())
  assert.equal(await page.locator('#touchKeys button:visible').count(), 2)
  await tap('fullscreen')
  await page.waitForFunction(() => document.fullscreenElement === document.documentElement, null, {
    polling: 50,
    timeout: 3000,
  })
  assert.equal(await page.locator('#fullscreen').getAttribute('aria-pressed'), 'true')
  await tap('fullscreen')
  await page.waitForFunction(() => !document.fullscreenElement, null, { polling: 50, timeout: 3000 })
  assert.equal(await page.locator('#fullscreen').getAttribute('aria-pressed'), 'false')
  // Browsers that reject a request should still offer a reversible clean view.
  await page.evaluate(() => {
    document.documentElement.requestFullscreen = () => Promise.reject(new Error('Unavailable'))
  })
  await tap('fullscreen')
  assert.equal(await page.locator('#fullscreen').getAttribute('aria-label'), 'Exit expanded view')
  assert(await page.locator('#progress').isHidden())
  assert(await page.locator('#speed').isHidden())
  assert(await page.locator('#primary').isVisible())
  if (await page.locator('#rescue').isVisible()) {
    assert(await page.locator('#screenNotice').isHidden(), 'Leave the distress call readable')
    await tick(22)
  }
  assert(await page.locator('#screenNotice').isVisible())
  await tap('fullscreen')
  assert(await page.locator('#screenNotice').isHidden())
  assert(await page.locator('#progress').isVisible())
  assert(await page.locator('#speed').isVisible())
  await page.evaluate(() => {
    delete document.documentElement.requestFullscreen
  })
  assert(await stick.isHidden())
  await send('touchStart', { x: 570, y: 160, id: 1 })
  const look = { x: 530, y: 160, id: 1 }
  await send('touchMove', look)
  assert(await stick.isHidden(), 'Looking should leave the stick hidden')
  await send('touchStart', look, { x: 120, y: 260, id: 2 })
  assert(await stick.isVisible(), 'Steering should work while already looking')
  await send('touchEnd')
  assert(await stick.isHidden())
  await page.mouse.click(180, 170)
  assert(await page.locator('#touchPad').isHidden(), 'Mouse input should hide touch controls')
  await send('touchStart', { x: 90, y: 240, id: 1 })
  assert(await stick.isVisible(), 'First touch should switch back from the mouse')
  await send('touchEnd')
  assert(await stick.isHidden(), 'Lifting the thumb should hide the stick immediately')
  assert(await page.locator('#primary').isVisible(), 'Action buttons should stay available')
  const peak = await volume()
  assert(peak > 0.0001, 'Silent helm')
  assert.equal(await read('audio'), 'Sound on')
  await tap('audio')
  assert((await volume()) < 0.0001)
  await tap('audio')
  assert((await volume()) > 0.0001)
  await page.evaluate(() => window.ctx.suspend())
  await page.waitForFunction(() => document.querySelector('#audio').textContent === 'Tap for sound', null, {
    polling: 30,
    timeout: 3000,
  })
  await tap('audio')
  assert((await volume()) > 0.0001)
  console.log('Skip, mute, unmute, interruption and recovery passed. Peak', peak)
  await page.setViewportSize({ width: 393, height: 720 })
  await page.waitForFunction(() => window.innerWidth === 393, null, { polling: 50, timeout: 3000 })
  await shot('portrait')
  const move = await forward()
  await shot('stick')
  assert(await page.locator('#mission').isHidden(), 'Driving hides the onboarding hint')
  await send('touchStart', move, await point('secondary', 2))
  await tick(2)
  assert(await stick.isVisible())
  assert(Number(await read('speed')) > 0)
  assert(Number.parseInt(await read('boostPct')) < 100)
  await send('touchCancel')
  assert(await stick.isHidden(), 'Cancelled gesture should hide the stick')
  await tick(6)
  assert.equal(await page.locator('#touchPad .held').count(), 0)
  await page.setViewportSize({ width: 812, height: 375 })
  await page.waitForFunction(() => window.innerWidth === 812, null, { polling: 50, timeout: 3000 })
  await tick()
  await tap('pad')
  await shot('menu')
  await tap('pauseView', 'View ocean')
  await tap('view', 'Helm')
  await tap('pad')
  await tap('survey', 'Survey')
  await tap('view', 'Helm')
  await tap('pad')
  await tap('pauseTune')
  assert(await page.locator('aside').isVisible())
  await tap('closeTune')
  assert(await page.locator('aside').isHidden())
  await tap('pad')
  assert(await page.locator('#guide').isVisible())
  await tap('resume')
  async function driveUntil(button) {
    await forward()
    for (let i = 0; i < 150 && (await read('primary')) !== button; i++) await tick()
    await send('touchEnd')
    assert(await stick.isHidden(), 'Stick stayed visible after release')
    assert.equal(await read('primary'), button, 'Expected ' + button + ' at ' + (await read('prompt')))
  }
  for (let i = 0; i < 4; i++) {
    await tap('primary', 'Guide')
    await driveUntil('Land')
    await tap('primary', 'Land')
    await tap('primary', 'Attach')
    await tick(7)
    assert.equal(await read('heatMode'), 'Cable linked')
    await driveUntil('Use')
    await shot('station' + i)
    await send('touchStart', await point('primary'))
    await tick(i === 1 ? 9 : i === 3 ? 12 : 5)
    await send('touchEnd')
    if (i === 0 || i === 2) {
      for (let j = 0; j < (i === 0 ? 6 : 4); j++) await tap('primary', 'Use')
    }
    await tick(24)
    assert.equal(await page.locator('#progress .lit').count(), i + 1, await read('prompt'))
    await tap('secondary', 'Turn')
    await driveUntil('Board')
    await tap('primary', 'Board')
    console.log('Touch station', i + 1, 'passed')
  }
  await tick(169)
  assert(await page.locator('#replay').isVisible())
  await tap('restart')
  assert(await page.locator('#begin').isVisible())
  assert.equal(await page.locator('#progress .lit').count(), 0)
  await tap('audio')
  await tap('begin')
  assert.equal(await read('audio'), 'Sound off')
  assert((await volume()) < 0.0001)
  await tap('audio')
  assert((await volume()) > 0.0001)
  console.log('Touch finale, restart and briefing mute preference passed')
}
module.exports = { listen, route }
