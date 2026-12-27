import { chromium } from 'playwright'
import { createRequire } from 'node:module'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { stayHome } from './broker.mjs'

const axe = createRequire(import.meta.url).resolve('axe-core/axe.min.js')
// Name a theme to scan only that half, so two machines can share the work.
const only = process.argv[2]
const themes = only ? [only] : ['light', 'dark']
assert.ok(themes.every(theme => ['light', 'dark'].includes(theme)), 'Unknown theme: ' + only)
const report = 'reports/accessibility' + (only ? '-' + only : '')
const results = []
await mkdir('reports/failures/accessibility', { recursive: true })
const browser = await chromium.launch()
try {
  for (const width of [320,1280]) for (const theme of themes) {
    const page = await browser.newPage({ viewport:{width,height:800}, colorScheme: theme })
    page.on('pageerror', error => { console.error(error); process.exitCode = 1 })
    // Without a graphics card, redrawing the 3D games takes most of the time a scan needs.
    // Hold the next frame until the scan is done. The page being scanned stays the same.
    await page.addInitScript(() => {
      const draw = window.requestAnimationFrame.bind(window), held = []
      let still = false
      window.requestAnimationFrame = next => still ? held.push(next) : draw(next)
      window.hold = on => { still = on; if (!on) for (const next of held.splice(0)) draw(next) }
    })

    async function open(file) {
      await page.goto(new URL(file, new URL('../', import.meta.url)).href)
      await page.addScriptTag({ path: axe })
      assert.equal(await page.locator('html[data-dark]').count(), Number(theme === 'dark'))
    }

    async function scan(state) {
      const violations = await page.evaluate(async () => {
        window.hold(true)
        try { return (await axe.run()).violations } finally { window.hold(false) }
      })
      results.push({ width, theme, state, violations })
      console.log(theme, state, violations.map(v => v.id))
      if (violations.length) {
        process.exitCode = 1
        await page.screenshot({ path: 'reports/failures/accessibility/' + width + '-' + theme + '-' + state + '.png' })
      }
    }

    await page.goto(new URL('../blinkthrough.html', import.meta.url).href)
    await page.addScriptTag({ path: axe })
    await scan('blinkthrough')
    await page.click('#action')
    await page.keyboard.press('p')
    await scan('blinkthrough-paused')
    await open('taking-shape.html')
    await scan('taking-shape-start')
    await page.click('#play')
    await page.waitForSelector('#answers button')
    await scan('taking-shape')
    await page.locator('#answers button').first().click()
    await scan('taking-shape-answered')
    for (const [life, tabs] of [['model-citizen', ['folk', 'goals', 'news']], ['model-citizen-3d', ['map', 'life', 'folk', 'goals', 'news']]]) {
      await open(life + '.html')
      await scan(life + '-start')
      await page.click('.go')
      await scan(life)
      if (life === 'model-citizen') {
        await page.click('#pause')
        await scan(life + '-paused')
        await page.click('[data-on]')
      }
      for (const tab of tabs) {
        await page.click('[data-tab=' + tab + ']')
        await scan(life + '-' + tab)
      }
      await page.evaluate(() => { wanted('rob', 900); next('arrest'); paint() })
      await page.waitForSelector('#dlg[open]')
      await scan(life + '-arrest')
      await page.evaluate(() => { S.q = []; S.charges = []; S.heat = 0; goJail(3); paint(); if (narrow.matches) setTab('here') })
      await scan(life + '-jail')
      await page.evaluate(() => { S.jail = null; game('time', 'crime', 1) })
      await scan(life + '-timing')
    }
    await open('static-cling.html')
    await scan('static-cling-menu')
    await page.click('#dress')
    await scan('static-cling-wardrobe')
    await page.evaluate(() => { S.coins = 500 })
    await page.locator('#items button').first().click()
    await scan('static-cling-trying')
    await page.click('#done')
    await page.click('#play')
    await page.waitForFunction(() => G.phase === 'play', null, { timeout: 60000 })
    await scan('static-cling-playing')
    await page.keyboard.press('p')
    await scan('static-cling-paused')
    await page.click('#resume')
    await page.evaluate(() => { finish(); G.wait = 0 })
    await page.waitForSelector('#result:visible')
    await scan('static-cling-result')
    await page.click('#quit')
    await stayHome(page.context())
    await open('static-cling.html')
    await page.click('#friends')
    await scan('static-cling-online')
    await page.click('#knock [type=submit]')
    await scan('static-cling-wrong-code')
    await page.click('#make')
    await page.waitForFunction(() => room?.open, null, { timeout: 30000 })
    await scan('static-cling-room')
    await page.click('#begin')
    await page.waitForFunction(() => G.phase === 'play', null, { timeout: 60000 })
    await page.keyboard.press('p')
    await scan('static-cling-online-menu')
    await open('index.html')
    await scan('home')
    await page.getByRole('searchbox').fill('no such game')
    await scan('home-empty')
    // The unfinished list needs a localhost address, so hand it the real files.
    await page.route('http://localhost/**', route => route.fulfill({ path: new URL(route.request().url()).pathname.slice(1) }))
    await open('http://localhost/index.html')
    await scan('home-localhost')
    await open('http://localhost/index.html?view=unfinished')
    await page.waitForSelector('#games a')
    await scan('home-unfinished')
    for (const [game, file] of [['box', 'black-box.html'], ['garden', 'harvest.html']]) {
      await open(file)
      await scan(game)
      await page.click('#reset')
      await page.waitForSelector('#reset[data-armed]')
      await scan(game + '-reset')
      await open(file)
      if (game === 'box') {
        // Leave one pixel and complete the box through the normal button.
        await page.evaluate(() => removePixels(9999))
        await page.click('#box')
        await page.waitForSelector('#respawn:enabled')
        await scan('box-cleared')
      } else {
        await page.click('#plantAll')
        await page.waitForSelector('.plot.ready')
        await scan('garden-ready')
      }
    }
    await page.close()
  }
} finally {
  await browser.close()
  const rows = results.map(r => [r.width,r.theme, r.state, r.violations.length].join(' | '))
  await writeFile(report + '.md', ['Width | Theme | State | Violations', '---|---|---|---', ...rows, ''].join('\n'))
  await writeFile(report + '.json', JSON.stringify(results, null, 2))
}
