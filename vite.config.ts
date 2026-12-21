import { defineConfig } from 'vite'

export default defineConfig({
  // GitHub Pages serves the raw root file. Only that copy should forward
  // to the current release. Local development and packaged games stay put.
  plugins: [
    {
      name: 'game-entry',
      transformIndexHtml: {
        order: 'pre',
        handler: (html) =>
          html
            .replace(/<meta http-equiv="refresh"[^>]*>\n/, '')
            .replace('</body>', '<script type="module" src="/src/main.ts"></script></body>'),
      },
    },
  ],
  build: {
    // Both editions must work as a single classic script from file://.
    // The byte budget includes the two inlined media files. The packaging
    // check enforces a hard 3 MB limit on the entire HTML page.
    chunkSizeWarningLimit: 3000,
  },
})
