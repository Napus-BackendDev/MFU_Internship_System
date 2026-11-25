// .excalidraw -> SVG (mcp-excalidraw-server) -> Thai font swap -> PNG via Chromium (proper Thai shaping).
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
const require = createRequire(
  'C:/Users/asus/Documents/GitHub/Intership v.2/package.json'
)
const { chromium } = require('@playwright/test')
const SCALE = {}
const files = process.argv.slice(2)
const browser = await chromium.launch()
const page = await browser.newPage({ deviceScaleFactor: 2.5 })
for (const f of files) {
  const svgPath = f.replace(/\.excalidraw$/, '.svg')
  execFileSync(
    'npx',
    ['-y', 'mcp-excalidraw-server', 'render', f, '--out', svgPath],
    { shell: true, stdio: 'ignore' }
  )
  let svg = fs.readFileSync(svgPath, 'utf8')
  svg = svg
    .replace(
      /font-family="[^"]*"/g,
      `font-family="TH Sarabun New, Leelawadee UI, sans-serif"`
    )
    .replace(
      /font-size="([\d.]+)px"/g,
      (_, n) =>
        `font-size="${(Number(n) * 1.32 * (SCALE[path.basename(f, '.excalidraw')] ?? 1)).toFixed(1)}px"`
    )
  fs.writeFileSync(svgPath, svg)
  await page.setContent(
    `<html><body style="margin:0;background:#fff">${svg}</body></html>`
  )
  const el = page.locator('svg').first()
  await el.screenshot({ path: f.replace(/\.excalidraw$/, '.png') })
  console.log('ok', path.basename(f))
}
await browser.close()
