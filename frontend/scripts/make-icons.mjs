// Draws the app icons from the logo mark (same shape as LogoMark in src/components/Logo.tsx).
// Run after changing the logo or colours: npm run icons
// Uses the Chromium that Playwright already installs for the E2E tests.
import { readFileSync, writeFileSync } from 'node:fs'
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
// favicon.ico: browsers and search results that skip SVG (Safari, Google) use it. An ICO may simply hold PNGs.
const pngs = []
for (const size of [48, 32, 16]) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(`<html><body style="margin:0;background:transparent">${icon(size, { markShare: 0.8, rounded: true })}</body></html>`)
  pngs.push({ size, data: await page.locator('svg').screenshot({ omitBackground: true }) })
}
const header = Buffer.alloc(6 + 16 * pngs.length)
header.writeUInt16LE(0, 0) // reserved
header.writeUInt16LE(1, 2) // type: icon
header.writeUInt16LE(pngs.length, 4)
let offset = header.length
pngs.forEach(({ size, data }, i) => {
  const e = 6 + 16 * i
  header.writeUInt8(size, e) // width
  header.writeUInt8(size, e + 1) // height
  header.writeUInt16LE(1, e + 4) // colour planes
  header.writeUInt16LE(32, e + 6) // bits per pixel
  header.writeUInt32LE(data.length, e + 8)
  header.writeUInt32LE(offset, e + 12)
  offset += data.length
})
writeFileSync(new URL('../public/favicon.ico', import.meta.url), Buffer.concat([header, ...pngs.map((p) => p.data)]))
console.log('wrote public/favicon.ico')

// og.png: the card WhatsApp, X and Telegram show under a shared link (1200×630)
const font = (file) => readFileSync(new URL(`../node_modules/@fontsource/ibm-plex-sans-arabic/files/${file}`, import.meta.url)).toString('base64')
const faces = [['arabic-700', 700], ['latin-700', 700], ['arabic-400', 400], ['latin-400', 400]]
  .map(([f, w]) => `@font-face{font-family:Plex;font-weight:${w};src:url(data:font/woff2;base64,${font(`ibm-plex-sans-arabic-${f}-normal.woff2`)}) format('woff2')}`)
  .join('')
await page.setViewportSize({ width: 1200, height: 630 })
await page.setContent(`<html><head><style>${faces}
  body{margin:0;width:1200px;height:630px;background:${PAPER};font-family:Plex;color:${INK};display:flex;align-items:center;justify-content:center}
  .card{display:flex;flex-direction:column;align-items:center;gap:28px;text-align:center}
  .brand{display:flex;align-items:center;gap:22px;direction:ltr}
  .word{font-size:96px;font-weight:700;letter-spacing:-2px}
  .ar{font-size:54px;font-weight:700;direction:rtl}
  .en{font-size:34px;font-weight:400;color:#5f574c}
  .code{display:flex;gap:12px;direction:ltr;margin-top:8px}
  .code span{width:64px;height:76px;border:2px solid #8f8474;border-radius:16px;background:#fbf8f2;display:grid;place-items:center;font:600 40px ui-monospace,monospace}
  .code span:last-child{border-color:${ACCENT};color:${ACCENT}}
</style></head><body><div class="card">
  <div class="brand">${icon(120, { markShare: 0.9, rounded: false }).replace(/<rect[^>]*\/>/, '')}<span class="word">dropcode</span></div>
  <div class="ar">أرسل ملفاتك بكود من ٥ حروف</div>
  <div class="en">Send files between any two devices. Free, no app.</div>
  <div class="code"><span>K</span><span>7</span><span>M</span><span>2</span><span>Q</span></div>
</div></body></html>`)
await page.evaluate(() => document.fonts.ready)
writeFileSync(new URL('../public/og.png', import.meta.url), await page.screenshot({ type: 'png' }))
console.log('wrote public/og.png')

await browser.close()
