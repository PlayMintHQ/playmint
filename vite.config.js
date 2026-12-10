import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import process from 'node:process'
import { isVisualFixturePreview, unsafeServiceSetting, isHybridStagingPreview, isStagingAuthPreview, stagingAuthOrigin } from './server/environmentIsolation.js'
import { Buffer } from 'node:buffer'

// Dev-only Blob endpoints (2026-11-07). Plain `npm run dev` has no /api, so the
// asset cache's uploads silently no-op locally. With PM_DEV_API=1 the two Blob
// routes (api/games/upload.js — the client-upload token endpoint — and
// api/games/list.js) are served by the dev server itself, using the server-only
// BLOB_READ_WRITE_TOKEN from .env (never exposed to the client bundle).
// Uploads then go to the REAL shared store, exactly like production — which is
// why it is opt-in: `PM_DEV_API=1 npm run dev` (used for the Quick Start warm-up).
function devBlobApi(env) {
  return {
    name: 'pm-dev-blob-api',
    apply: 'serve',
    configureServer(server) {
      if ((process.env.PM_DEV_API || env.PM_DEV_API) !== '1') return
      for (const key of ['BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'PIXELLAB_API_KEY']) {
        if (env[key] && !process.env[key]) process.env[key] = env[key]
      }
      const routes = {
        '/api/games/upload': '/api/games/upload.js',
        '/api/games/list': '/api/games/list.js',
        '/api/animate': '/api/animate.js'
      }
      let listCache = null // { at, body } — the list fans out to every meta.json
      server.middlewares.use(async (req, res, next) => {
        const path = (req.url || '').split('?')[0]
        const file = routes[path]
        if (!file) return next()
        try {
          if (path === '/api/games/list' && req.method === 'GET' && listCache && Date.now() - listCache.at < 60000) {
            res.setHeader('Content-Type', 'application/json')
            res.end(listCache.body)
            return
          }
          const chunks = []
          for await (const chunk of req) chunks.push(chunk)
          const raw = Buffer.concat(chunks).toString('utf8')
          req.body = raw ? JSON.parse(raw) : undefined
          let sent = ''
          res.status = (code) => { res.statusCode = code; return res }
          res.json = (obj) => {
            sent = JSON.stringify(obj)
            res.setHeader('Content-Type', 'application/json')
            res.end(sent)
            return res
          }
          const mod = await server.ssrLoadModule(file)
          await mod.default(req, res)
          if (path === '/api/games/list' && res.statusCode === 200 && sent) listCache = { at: Date.now(), body: sent }
          if (path === '/api/games/upload' && req.method === 'POST') listCache = null
        } catch (err) {
          res.statusCode = 500
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ error: err?.message || String(err) }))
        }
      })
      server.config.logger.info('[pm-dev-api] /api/games/upload + /api/games/list served locally — uploads go to the REAL Blob store')
    }
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const fixture = isVisualFixturePreview()
  const hybrid = isHybridStagingPreview()
  const env = fixture ? {} : loadEnv(mode, process.cwd(), '')
  const unsafe = unsafeServiceSetting({ ...env, ...process.env })
  if (unsafe) throw new Error(`Isolated builds cannot use ${unsafe}. Configure local test services.`)
  return {
    envDir: fixture ? false : undefined,
    plugins: [react(), fixture ? {
      name: 'isolated-visual-preview',
      transformIndexHtml(html) {
        const csp = "default-src 'self'; connect-src 'self' blob: data:" + ((hybrid || isStagingAuthPreview()) ? ' '+stagingAuthOrigin : '') + "; img-src 'self' blob: data:; media-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'";
        return html.replace(/<link[^>]+https:\/\/fonts\.g(?:oogleapis|static)\.com[^>]*>/g, '')
          .replace('<head>', '<head><meta http-equiv="Content-Security-Policy" content="' + csp + '">');
      },
    } : devBlobApi(env)],
    define: {
      'import.meta.env.PLAYMINT_FIXTURE_PREVIEW': JSON.stringify(fixture),
      'import.meta.env.PLAYMINT_VISUAL_ENGINE_LAB': JSON.stringify(fixture && process.env.VERCEL_GIT_COMMIT_REF === 'experiment/visual-engine-library-first'),
      'import.meta.env.PLAYMINT_HYBRID_PREVIEW': JSON.stringify(hybrid),
      'import.meta.env.PLAYMINT_CLOUDFLARE_PREVIEW': JSON.stringify(hybrid&&process.env.PLAYMINT_STAGING_PROVIDER==='cloudflare'),
      'import.meta.env.PLAYMINT_PIXELLAB_PREVIEW': JSON.stringify(hybrid&&process.env.PLAYMINT_STAGING_PIXELLAB_ENABLED==='1'),
      'import.meta.env.PLAYMINT_REVIEW_ROUTES': JSON.stringify(process.env.VERCEL_ENV === 'preview'),
    },
  }
})
