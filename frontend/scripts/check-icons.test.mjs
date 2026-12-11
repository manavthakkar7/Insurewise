// node --test scripts/   (npm test) : proves the icon guard catches violations and passes the real app.
import test from 'node:test'
import assert from 'node:assert/strict'
import { checkCss, checkGenerated, checkPackageJson, checkSource, run } from './check-icons.mjs'

test('the app passes the icon guard', async () => {
  assert.deepEqual(await run(), [])
})

test('other icon libraries are rejected', () => {
  assert.equal(checkPackageJson({ dependencies: { 'lucide-react': '1' } }).length, 1)
  assert.equal(checkPackageJson({ dependencies: { 'react-icons': '1' }, devDependencies: { '@iconify-json/mdi': '1' } }).length, 2)
  assert.equal(checkPackageJson({ devDependencies: { '@iconify-json/solar': '1' } }).length, 0)
  assert.equal(checkSource('src/a.tsx', "import { House } from 'lucide-react'").length, 1)
  assert.equal(checkSource('src/a.tsx', "import { FaHome } from 'react-icons/fa'").length, 1)
  assert.equal(checkSource('src/a.tsx', "import { Icon } from '@iconify/react'").length, 1)
})

test('only Bold and Linear Solar icons are allowed', () => {
  assert.deepEqual(checkSource('src/a.tsx', '<Icon name="home-2-linear" /> <Icon name="home-2-bold" />'), [])
  assert.equal(checkSource('src/a.tsx', '<Icon name="home-2-broken" />').length >= 1, true)
  assert.equal(checkSource('src/a.tsx', '<Icon name="home-2-bold-duotone" />').length >= 1, true)
  assert.equal(checkSource('src/a.tsx', "const i = 'home-2-outline'").length, 1)
  assert.equal(checkSource('src/a.tsx', "const i = 'not-a-real-icon-linear'").length, 1)
  assert.equal(checkGenerated('  "home-2-broken": {').length, 1)
})

test('hand-drawn svg, emoji and glyph icons are rejected', () => {
  assert.equal(checkSource('src/pages/Home.tsx', '<svg viewBox="0 0 24 24"><path d="M0 0"/></svg>').length, 1)
  assert.deepEqual(checkSource('src/icons/BrandIcons.tsx', '<svg viewBox="0 0 24 24">'), [])
  assert.equal(checkSource('src/a.tsx', "const faces = ['😡', '🙂']").length, 1)
  assert.equal(checkSource('src/a.tsx', '<button>Close ✕</button>').length, 1)
  assert.deepEqual(checkSource('src/a.tsx', '<span>12 due • ₹4,000</span>'), [])
})

test('inline CSS svg must be a marked Solar icon', () => {
  assert.equal(checkCss('src/s.css', 'a { background: url("data:image/svg+xml,%3Csvg") }').length, 1)
  assert.deepEqual(checkCss('src/s.css', 'a { /* solar:alt-arrow-down-linear */ background: url("data:image/svg+xml,%3Csvg") }'), [])
  assert.equal(checkCss('src/s.css', 'a { /* solar:alt-arrow-down-broken */ background: url("data:image/svg+xml,x") }').length, 1)
})
