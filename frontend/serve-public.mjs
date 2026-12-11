// Serves the Insurewise production build and proxies /api to the Spring Boot backend.
// Usage: node serve-public.mjs   (env: PORT=4173, API=http://127.0.0.1:8080; serves ./dist next to this file)
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const PORT = Number(process.env.PORT || 4173)
const DIST = path.resolve(process.env.DIST || path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist'))
const API = new URL(process.env.API || 'http://127.0.0.1:8080')
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.json': 'application/json', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' }

http.createServer((req, res) => {
  if (req.url.startsWith('/api/')) {
    const headers = { ...req.headers, host: API.host, 'x-forwarded-proto': 'https' }
    const up = http.request({ host: API.hostname, port: API.port, method: req.method, path: req.url, headers }, (r) => {
      res.writeHead(r.statusCode, r.headers); r.pipe(res)
    })
    up.on('error', (e) => { res.writeHead(502, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: 'Backend unavailable: ' + e.message })) })
    req.pipe(up)
    return
  }
  let urlPath = '/'
  try { urlPath = decodeURIComponent(req.url.split('?')[0]) } catch {}
  let file = path.join(DIST, urlPath)
  if (!file.startsWith(DIST + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html') // SPA fallback
  const ext = path.extname(file)
  res.writeHead(200, {
    'content-type': TYPES[ext] || 'application/octet-stream',
    'cache-control': urlPath.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  })
  fs.createReadStream(file).pipe(res)
}).listen(PORT, '0.0.0.0', () => console.log(`Insurewise on http://localhost:${PORT} (api -> ${API.href})`))
