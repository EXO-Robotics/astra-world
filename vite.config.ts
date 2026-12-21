import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    // Both editions must work as a single classic script from file://.
    // The byte budget includes the two inlined media files. The packaging
    // check enforces a hard 3 MB limit on the entire HTML page.
    chunkSizeWarningLimit: 3000,
  },
})
