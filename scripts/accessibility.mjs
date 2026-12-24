import { chromium } from 'playwright'
import { createRequire } from 'node:module'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const axe = createRequire(import.meta.url).resolve('axe-core/axe.min.js')
const results = []
await mkdir('reports/failures/accessibility', { recursive: true })
const browser = await chromium.launch()
try {
  for (const width of [320,1280]) for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({ viewport:{width,height:800}, colorScheme: theme })
    page.on('pageerror', error => { console.error(error); process.exitCode = 1 })

    async function open(file) {
      await page.goto(new URL('../' + file, import.meta.url).href)
      await page.addScriptTag({ path: axe })
      assert.equal(await page.locator('html[data-dark]').count(), Number(theme === 'dark'))
    }

    async function scan(state) {
      const violations = await page.evaluate(async () => (await axe.run()).violations)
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
    await open('model-citizen.html')
    await scan('model-citizen-start')
    await page.click('.go')
    await scan('model-citizen')
    for (const tab of ['folk', 'goals', 'news']) {
      await page.click('[data-tab=' + tab + ']')
      await scan('model-citizen-' + tab)
    }
    await page.evaluate(() => { wanted('rob', 900); next('arrest'); paint() })
    await page.waitForSelector('#dlg[open]')
    await scan('model-citizen-arrest')
    await page.evaluate(() => { S.q = []; S.charges = []; S.heat = 0; goJail(3); paint(); if (narrow.matches) setTab('here') })
    await scan('model-citizen-jail')
    await page.evaluate(() => { S.jail = null; game('time', 'crime', 1) })
    await scan('model-citizen-timing')
    await open('index.html')
    await scan('home')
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
        await page.waitForSelector('#end')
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
  await writeFile('reports/accessibility.md', ['Width | Theme | State | Violations', '---|---|---|---', ...rows, ''].join('\n'))
  await writeFile('reports/accessibility.json', JSON.stringify(results, null, 2))
}
