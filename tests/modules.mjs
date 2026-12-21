import { createServer } from 'vite'

// Isolated SSR module graph for tests that need Vite transforms. No network
// listener, file watcher or dependency discovery. Call close() in finally.
export function createModuleServer() {
  return createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  })
}
