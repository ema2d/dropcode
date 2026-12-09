// Draws the app icons from the logo mark (same shape as LogoMark in src/components/Logo.tsx).
// Run after changing the logo or colours: npm run icons
// Uses the Chromium that Playwright already installs for the E2E tests.
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const PAPER = '#f2ede4'
const INK = '#17140f'
const ACCENT = '#e2703a'

/** The mark lives in a 26×26 box and fills 3..23, so it is 20 units wide. */
function icon(size, { markShare, rounded }) {
  const scale = (size * markShare) / 20
  const offset = (size - 20 * scale) / 2 - 3 * scale
  const bg = rounded
    ? `<rect width="${size}" height="${size}" rx="${size * 0.22}" fill="${PAPER}"/>`
    : `<rect width="${size}" height="${size}" fill="${PAPER}"/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">${bg}<g transform="translate(${offset} ${offset}) scale(${scale})"><path d="M3 6.5A3.5 3.5 0 0 1 6.5 3h13A3.5 3.5 0 0 1 23 6.5V10a3 3 0 0 0 0 6v3.5a3.5 3.5 0 0 1-3.5 3.5h-13A3.5 3.5 0 0 1 3 19.5V16a3 3 0 0 0 0-6z" fill="${ACCENT}"/><path d="M13 7.5v8M9.6 12.3l3.4 3.4 3.4-3.4" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M9.5 19h7" stroke="${INK}" stroke-width="2" stroke-linecap="round"/></g></svg>`
}

const files = [
  // browser tab + "any" icon: rounded tile, corners transparent
  { name: 'icon.svg', size: 512, markShare: 0.72, rounded: true, svg: true },
  { name: 'icon-192.png', size: 192, markShare: 0.72, rounded: true },
  { name: 'icon-512.png', size: 512, markShare: 0.72, rounded: true },
  // Android adaptive icons crop to a circle/squircle: full square, mark inside the safe zone (centre 80%)
  { name: 'icon-maskable-512.png', size: 512, markShare: 0.56, rounded: false },
  // iPhone/iPad home screen: iOS rounds the corners itself and turns transparency black, so a full square
  { name: 'apple-touch-icon.png', size: 180, markShare: 0.66, rounded: false },
]

const browser = await chromium.launch()
const page = await browser.newPage()
for (const f of files) {
  const svg = icon(f.size, f)
  const out = new URL(`../public/${f.name}`, import.meta.url)
  if (f.svg) {
    writeFileSync(out, svg + '\n')
  } else {
    await page.setViewportSize({ width: f.size, height: f.size })
    await page.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`)
    writeFileSync(out, await page.locator('svg').screenshot({ omitBackground: true }))
  }
  console.log('wrote public/' + f.name)
}
await browser.close()
