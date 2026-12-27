import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { isVideoHost, RELAY_PATH } from './src/mobile/dev-relay'

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }

/** The dev server's half of src/mobile/dev-relay.ts: GET, and Twitch's video hosts only. */
const twitchRelay: Plugin = {
  name: 'twitch-relay',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use(RELAY_PATH, (req, res) => {
      const relay = async (): Promise<void> => {
        const target = new URL(new URL(req.url ?? '', 'http://localhost').searchParams.get('url') ?? '')
        if (req.method !== 'GET' || !isVideoHost(target)) {
          res.writeHead(403).end()
          return
        }
        const range = req.headers.range
        const upstream = await fetch(target, { headers: range ? { range } : {}, redirect: 'error' })
        res.statusCode = upstream.status
        for (const name of ['content-type', 'content-range']) {
          const value = upstream.headers.get(name)
          if (value) res.setHeader(name, value)
        }
        if (upstream.body) await pipeline(Readable.from(upstream.body), res)
        else res.end()
      }
      relay().catch(() => {
        // Usually the player moving on and dropping the request.
        if (res.headersSent) res.destroy()
        else res.writeHead(502).end()
      })
    })
  }
}

/**
 * The Android build: the same renderer, with src/mobile standing in for preload +
 * main. Output is what Capacitor copies into the APK (capacitor.config.ts).
 */
export default defineConfig({
  root: 'src/mobile',
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version) },
  resolve: {
    alias: {
      '@shared': resolve('src/shared'),
      '@': resolve('src/renderer/src'),
      'node:fs/promises': resolve('src/mobile/shims/fs.ts'),
      'node:path': resolve('src/mobile/shims/path.ts')
    }
  },
  // ionic:serve - the Ionic extension's live reload loads this over the LAN.
  server: { host: true },
  build: { outDir: resolve('out/mobile'), emptyOutDir: true, minify: 'esbuild', sourcemap: false },
  plugins: [react(), twitchRelay]
})
