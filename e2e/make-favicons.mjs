// Builds every favicon/app icon from one SVG:  node e2e/make-favicons.mjs path/to/favicon.svg [themeColor]
// Writes frontend/public/favicon.svg, favicon-32.png, icon-192.png, icon-512.png, apple-touch-icon.png (180, opaque),
// and site.webmanifest. index.html already links them. Rendering uses headless Chrome (playwright-core).
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright-core'

const src = process.argv[2]
if (!src || !fs.existsSync(src)) { console.error('usage: node e2e/make-favicons.mjs <favicon.svg> [themeColor]'); process.exit(1) }
const pub = new URL('../frontend/public/', import.meta.url).pathname
const svg = fs.readFileSync(src, 'utf8')
const fills = [...svg.matchAll(/(?:fill|stop-color)\s*[:=]\s*["']?(#[0-9a-fA-F]{6})/g)].map((m) => m[1].toLowerCase())
  .filter((c) => !['#ffffff', '#000000'].includes(c))
const freq = fills.reduce((m, c) => m.set(c, (m.get(c) || 0) + 1), new Map())
// The app chrome is white, so the browser/toolbar theme stays white unless a colour is passed.
const brand = [...freq].sort((a, b) => b[1] - a[1])[0]?.[0]
const theme = process.argv[3] || '#ffffff'

fs.writeFileSync(path.join(pub, 'favicon.svg'), svg)
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const page = await browser.newPage({ deviceScaleFactor: 1 })
const dataUri = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64')
async function render(size, file, { bg = 'transparent', pad = 0 } = {}) {
  await page.setViewportSize({ width: size, height: size })
  const inner = Math.round(size * (1 - pad * 2))
  await page.setContent(`<html><body style="margin:0;width:${size}px;height:${size}px;display:grid;place-items:center;background:${bg}">
    <img src="${dataUri}" style="width:${inner}px;height:${inner}px;object-fit:contain"></body></html>`)
  await page.waitForFunction(() => document.images[0].complete)
  await page.screenshot({ path: path.join(pub, file), omitBackground: bg === 'transparent' })
}
await render(32, 'favicon-32.png')
await render(192, 'icon-192.png')
await render(512, 'icon-512.png')
await render(512, 'icon-maskable-512.png', { bg: '#ffffff', pad: 0.12 })
await render(180, 'apple-touch-icon.png', { bg: '#ffffff', pad: 0.08 }) // iOS wants an opaque square
await browser.close()
fs.writeFileSync(path.join(pub, 'site.webmanifest'), JSON.stringify({
  name: 'Insurewise — Agent Portal', short_name: 'Insurewise', start_url: '/', scope: '/', display: 'standalone',
  background_color: '#ffffff', theme_color: theme,
  icons: [
    { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' },
    { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
}, null, 2) + '\n')
console.log(`Favicons written to frontend/public (theme colour ${theme}, main brand colour in SVG ${brand})`)
