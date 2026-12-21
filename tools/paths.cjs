// All commands are run from the project root. Keep prior releases read-only.
const archive = process.argv.includes('--archive')
const version = archive ? '21.1' : '22'
const baseline = archive ? '21' : '21.1'
const filename = (release, walkthrough = false) =>
  'Astra-World-' + release + (walkthrough ? '-Walkthrough' : '') + '.html'

module.exports = {
  version,
  baseline,
  qa: '.qa/' + version,
  output: (walkthrough = false) => 'dist/standalone/' + filename(version, walkthrough),
  release: (walkthrough = false, before = false) => {
    const id = before ? baseline : version
    return 'releases/' + id + '/' + filename(id, walkthrough)
  },
}
