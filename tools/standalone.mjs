import paths from './paths.cjs'
// Package Vite's one production chunk as a classic inline script so the
// local player can run directly from disk without a module loader or server.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const walkthrough = process.argv.includes('--walkthrough')
const dir = walkthrough ? 'dist/reel/' : 'dist/'
let html = readFileSync(dir + 'index.html', 'utf8')
// The film has its own share URL. Keep the playable card on the stable Pages address.
if (walkthrough) {
  html = html
    .replaceAll('content="Play Nautilus:', 'content="Watch Nautilus:')
    .replace(/(<meta property="og:url" content="[^"]+)"/, '$1' + paths.release(true) + '"')
}
const tags = [...html.matchAll(/<script type="module" crossorigin src="\/(assets\/[^"]+.js)"><\/script>/g)]
if (tags.length !== 1) throw new Error('Expected exactly one production entry point')
const js = readFileSync(dir + tags[0][1], 'utf8')
if (/<\/script|import\.meta|\bimport\s*\(/i.test(js)) throw new Error('Bundle needs a separate resource')
const license = readFileSync('docs/THREE-LICENSE.txt', 'utf8')
const credit = 'Private launch recording and effects from EXO-Robotics/astra-world-sounds.'
const script = '\n(function(){\n"use strict";\n' + js + '\n})();\n'
const hash = createHash('sha256').update(script).digest('base64')
const policy =
  "default-src 'none'; script-src 'sha256-" +
  hash +
  "'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'"
const page = html
  .replace(tags[0][0], '')
  .replace(
    '<meta charset="utf-8">',
    '<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="' + policy + '">',
  )
  .replace(
    '</body>',
    () => '\n<!-- Three.js\n' + license + '\n' + credit + '\n-->\n<script>' + script + '</script>\n</body>',
  )
if (!page.includes(policy)) throw new Error('Could not inject offline policy')
mkdirSync('dist/standalone', { recursive: true })
const output = paths.output(walkthrough)
writeFileSync(output, page)
console.log('Packaged', output, Buffer.byteLength(page), 'bytes')
