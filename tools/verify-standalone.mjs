import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import paths from './paths.cjs'

const digest = (bytes, encoding = 'hex') => createHash('sha256').update(bytes).digest(encoding)
const credits = readFileSync('docs/THREE-LICENSE.txt', 'utf8')
const homepage = readFileSync('index.html', 'utf8')
const site = 'https://exo-robotics.github.io/astra-world/'
const card = 'docs/nautilus-card.jpg'
assert(readFileSync(card).length < 5_000_000, 'Share image exceeds the card size limit')
function checkCard(html, walkthrough) {
  const head = html.split('</head>', 1)[0]
  const tags = new Map(
    [...head.matchAll(/<meta (?:name|property)="([^"]+)" content="([^"]+)"/g)].map(([, name, value]) => [
      name,
      value,
    ]),
  )
  assert.equal(tags.get('twitter:card'), 'summary_large_image')
  assert.equal(tags.get('og:url'), site + (walkthrough ? paths.release(true) : ''))
  assert.equal(tags.get('og:title'), (walkthrough ? 'Watch' : 'Play') + ' Nautilus: The Falling Sea')
  assert.equal(tags.get('og:image'), site + card)
  for (const key of ['title', 'description', 'image', 'image:alt']) {
    assert(tags.get('twitter:' + key), 'Missing card ' + key)
    assert.equal(tags.get('twitter:' + key), tags.get('og:' + key))
  }
}
checkCard(homepage, false)
assert.doesNotMatch(homepage, /<script\b/i, 'Only Vite should load the development entry point')
const readme = readFileSync('README.md', 'utf8')
assert(
  homepage.includes('<meta http-equiv="refresh" content="0; url=./' + paths.release() + '">'),
  'Update the Pages destination',
)
const media = ['briefing.mp3', 'nautilus.jpg'].map((name) =>
  readFileSync('assets/' + name).toString('base64'),
)

for (const walkthrough of [false, true]) {
  const file = paths.output(walkthrough)
  const bytes = readFileSync(file)
  const html = bytes.toString('utf8')
  checkCard(html, walkthrough)
  assert(bytes.length <= 3_000_000, file + ' exceeds the single-file size budget')
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  assert.equal(scripts.length, 1, 'Expected one script')
  const [, attributes, script] = scripts[0]
  assert.equal(attributes, '', 'The player requires one inline classic script')
  const policy = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/)?.[1]
  assert.equal(
    policy,
    "default-src 'none'; script-src 'sha256-" +
      digest(script, 'base64') +
      "'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'",
  )
  const markup = html.replace(scripts[0][0], '')
  assert.doesNotMatch(markup, /http-equiv="refresh"/i)
  assert.doesNotMatch(markup, /\b(?:src|href)\s*=\s*["'](?!data:|#)/i)
  assert(html.includes(credits), 'Missing Three.js license')
  for (const asset of media) assert(script.includes(asset), 'Missing or modified embedded media')
  assert.equal(script.includes('Watch walkthrough'), walkthrough, 'Wrong edition')
  const reference = paths.release(walkthrough)
  assert(
    readme.includes('](https://exo-robotics.github.io/astra-world/' + (walkthrough ? reference : '') + ')'),
    'Update the README link for ' + reference,
  )
  assert(
    bytes.equals(readFileSync(reference)),
    file + ' differs from ' + reference + '. Review the change before refreshing the release.',
  )
  console.log(digest(bytes), file, bytes.length, 'bytes verified')
}
