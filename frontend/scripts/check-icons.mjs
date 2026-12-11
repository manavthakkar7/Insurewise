// Icon guard: Insurewise may only use icons from the Solar set, and only its Bold and Linear styles.
// Fails (exit 1) on: other icon libraries, emoji or glyphs used as icons, hand-drawn <svg> outside the
// allowed files, Solar names that are not -bold/-linear or not in the set, inline SVG data URIs in CSS
// that are not Solar, or a stale src/icons/solar.gen.ts.
//   npm run lint:icons
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const solar = require('@iconify-json/solar/icons.json')

export const FORBIDDEN_PACKAGES = /^(lucide.*|react-icons|@heroicons\/.*|heroicons|@fortawesome\/.*|font-awesome|@mui\/icons-material|@phosphor-icons\/.*|phosphor-react|@tabler\/icons.*|react-feather|feather-icons|ionicons|@ionic\/.*icons.*|remixicon|@remixicon\/.*|bootstrap-icons|react-bootstrap-icons|material-symbols|material-icons|@material-design-icons\/.*|@iconify\/react|@iconify\/icons-.*|@iconify-icons\/.*|@iconify-json\/(?!solar$).*|@radix-ui\/react-icons|@ant-design\/icons|@carbon\/icons.*|octicons|@primer\/octicons.*|boxicons|eva-icons|unplugin-icons)$/
/** Files allowed to contain raw <svg>: the Solar renderer, brand logos, and data-viz charts (not icons). */
export const SVG_ALLOWED = new Set(['src/icons/Icon.tsx', 'src/icons/BrandIcons.tsx', 'src/pages/Reports.tsx'])
const STYLE = /-(bold|linear)$/
const EMOJI = /\p{Extended_Pictographic}/u
const GLYPHS = /[✕✖✗✘✓✔×☰★☆♥❤➜➔→←⟵⟶⌄⌃⋯]/

export function checkPackageJson(pkg) {
  const errs = []
  for (const sec of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'])
    for (const name of Object.keys(pkg[sec] || {}))
      if (FORBIDDEN_PACKAGES.test(name)) errs.push(`package.json: "${name}" is not allowed (Solar icons only, via src/icons/Icon.tsx)`)
  return errs
}

export function checkSource(rel, text) {
  const errs = []
  const lines = text.split('\n')
  lines.forEach((line, i) => {
    const at = `${rel}:${i + 1}`
    for (const m of line.matchAll(/(?:from\s+|import\s*\(\s*|require\(\s*)['"]([^'"]+)['"]/g)) {
      const mod = m[1].startsWith('@') ? m[1].split('/').slice(0, 2).join('/') : m[1].split('/')[0]
      if (FORBIDDEN_PACKAGES.test(mod) || FORBIDDEN_PACKAGES.test(m[1])) errs.push(`${at}: import from "${m[1]}" is not allowed (use <Icon name="…-linear|-bold" />)`)
    }
    if (/<svg[\s>]/.test(line) && !SVG_ALLOWED.has(rel)) errs.push(`${at}: hand-drawn <svg> is not allowed here; use a Solar <Icon />`)
    const code = line.replace(/\/\/.*$/, '')
    if (EMOJI.test(code)) errs.push(`${at}: emoji found; use a Solar <Icon /> instead`)
    if (GLYPHS.test(code)) errs.push(`${at}: text glyph used as an icon; use a Solar <Icon /> instead`)
    for (const m of line.matchAll(/<Icon\b[^>]*\bname="([^"]+)"/g))
      if (!STYLE.test(m[1])) errs.push(`${at}: icon "${m[1]}" must be a Solar Bold or Linear icon (…-bold / …-linear)`)
    for (const m of line.matchAll(/['"`]([a-z0-9]+(?:-[a-z0-9]+)*-(?:bold|linear|broken|outline|line-duotone|bold-duotone))['"`]/g)) {
      const n = m[1]
      if (!STYLE.test(n)) errs.push(`${at}: "${n}" uses a Solar style other than Bold/Linear`)
      else if (!solar.icons[n]) errs.push(`${at}: "${n}" is not in the Solar icon set`)
    }
  })
  return errs
}

export function checkCss(rel, text) {
  const errs = []
  text.split('\n').forEach((line, i) => {
    if (!/data:image\/svg/.test(line)) return
    const m = line.match(/\/\*\s*solar:([a-z0-9-]+)\s*\*\//)
    if (!m) errs.push(`${rel}:${i + 1}: inline SVG in CSS must be a Solar icon marked /* solar:<name> */`)
    else if (!STYLE.test(m[1]) || !solar.icons[m[1]]) errs.push(`${rel}:${i + 1}: "${m[1]}" is not a Solar Bold/Linear icon`)
    if (EMOJI.test(line)) errs.push(`${rel}:${i + 1}: emoji in CSS`)
  })
  return errs
}

export function checkGenerated(text) {
  const errs = []
  for (const m of text.matchAll(/^\s+"([^"]+)":/gm)) if (!STYLE.test(m[1])) errs.push(`solar.gen.ts: "${m[1]}" is not Bold/Linear`)
  return errs
}

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name)
    return e.isDirectory() ? walk(p) : [p]
  })
}

export async function run() {
  const errs = []
  errs.push(...checkPackageJson(JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))))
  for (const f of walk(path.join(root, 'src'))) {
    const rel = path.relative(root, f).split(path.sep).join('/')
    const text = fs.readFileSync(f, 'utf8')
    if (rel === 'src/icons/solar.gen.ts') errs.push(...checkGenerated(text))
    else if (/\.(tsx?|jsx?)$/.test(f)) errs.push(...checkSource(rel, text))
    else if (/\.css$/.test(f)) errs.push(...checkCss(rel, text))
  }
  errs.push(...checkSource('index.html', fs.readFileSync(path.join(root, 'index.html'), 'utf8')).filter((e) => !e.includes('<svg')))
  const { generate } = await import('./solar-icons.mjs')
  const gen = path.join(root, 'src/icons/solar.gen.ts')
  try {
    if (fs.readFileSync(gen, 'utf8').replace(/\r\n/g, '\n') !== generate()) errs.push('src/icons/solar.gen.ts is out of date; run npm run icons')
  } catch (e) { errs.push(e.message) }
  return errs
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const errs = await run()
  if (errs.length) {
    console.error(`Icon guard failed (${errs.length}):\n` + errs.map((e) => '  ' + e).join('\n'))
    process.exit(1)
  }
  console.log('Icon guard: OK (Solar Bold/Linear only)')
}
