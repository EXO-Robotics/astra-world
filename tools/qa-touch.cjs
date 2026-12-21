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
  const point = async (id, idNumber = 1, dy = 0) => {
    const r = await page.locator('#' + id).boundingBox()
    assert(r, id + ' hidden at ' + (await read('prompt')))
    return { x: r.x + r.width / 2, y: r.y + r.height * (0.5 + dy), id: idNumber }
  }
  const send = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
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
  const forward = () => point('stick', 1, -0.34)
  const move = await forward()
  await send('touchStart', move)
  await send('touchStart', move, await point('secondary', 2))
  await tick(2)
  assert(Number(await read('speed')) > 0)
  assert(Number.parseInt(await read('boostPct')) < 100)
  await send('touchCancel')
  await tick(6)
  assert.equal(await page.locator('#touchPad .held').count(), 0)
  await page.setViewportSize({ width: 812, height: 375 })
  await page.waitForFunction(() => window.innerWidth === 812, null, { polling: 50, timeout: 3000 })
  await tick()
  await tap('view', 'View')
  await tap('view', 'Helm')
  await tap('pad')
  assert(await page.locator('#guide').isVisible())
  await tap('resume')
  async function driveUntil(button) {
    await send('touchStart', await forward())
    for (let i = 0; i < 150 && (await read('primary')) !== button; i++) await tick()
    await send('touchEnd')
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
