// Both runs use the same Chromium executable, viewport, seed, and input sequence.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import paths from './paths.cjs'

const checkpoints = ['ready', 'helm', 'dock', 'stairs', 'ignition', 'answer']
if (!process.argv.includes('--existing')) {
  for (const flags of [['--before'], []]) {
    execFileSync(process.execPath, ['tools/qa-polish.cjs', ...flags, ...checkpoints], { stdio: 'inherit' })
  }
}
const differences = []
for (const name of checkpoints) {
  const read = (side) => readFileSync(paths.qa + '/' + side + '/' + name + '.png')
  const equal = read('before').equals(read('after'))
  if (!equal) differences.push(name)
  console.log(name, equal ? 'identical' : 'changed')
}
assert.deepEqual(differences, [], 'Review changed frames in ' + paths.qa)
