import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const browser = await chromium.launch()
try {
  for (const [width, height] of [[1280, 720], [320, 256]]) {
    const page = await browser.newPage({ viewport: { width, height } })
    const press = key => page.keyboard.press(key)
    const focusIs = async selector => {
      assert.ok(await page.locator(selector + ':focus').count(), 'Expected focus on ' + selector)
    }
    async function tabTo(selector) {
      for (let i = 0; i < 20; i++) {
        await press('Tab')
        if (await page.locator(selector + ':focus').count()) return
      }
      assert.fail('Cannot tab to ' + selector)
    }
    async function layout() {
      const issues = await page.evaluate(() => {
        const problems = []
        if (document.documentElement.scrollWidth > innerWidth) problems.push('horizontal scroll')
        for (const el of document.querySelectorAll('button, a')) {
          const r = el.getBoundingClientRect()
          if (!r.width) continue
          if (r.width < 24 || r.height < 24 || r.left < 0 || r.right > innerWidth ||
              (getComputedStyle(document.body).overflow === 'hidden' && r.bottom > innerHeight)) {
            problems.push(el.outerHTML.slice(0, 100))
          }
        }
        return problems
      })
      assert.deepEqual(issues, [])
    }
    for (const file of ['black-box.html', 'harvest.html']) {
      await page.goto(new URL('../index.html', import.meta.url).href)
      await layout()
      await tabTo('a[href="' + file + '"]')
      await press('Enter')
      await page.waitForURL('**/' + file)
      await layout()
      if (file === 'black-box.html') {
        await tabTo('#box')
        // Seed a nearly completed box and enough points for the first upgrade.
        await page.evaluate(() => { removePixels(9998); gain(10); render() })
        await press('Tab')
        await focusIs('.up')
        await press('Enter')
        await focusIs('#box')
        await press('Space')
        await focusIs('#respawn')
        await layout()
        await press('Enter')
        await focusIs('#box')
      } else {
        assert.equal(await page.getByRole('button', { name: /Carrot/, pressed: true }).count(), 1)
        await tabTo('#plantAll')
        await press('Enter')
        await focusIs('.plot')
        await page.waitForSelector('.plot.ready')
        assert.match(await page.locator('#feedback').textContent(), /ready to harvest/)
        assert.equal(await page.getByRole('button', { name: /Plot 1, Carrot, ready to harvest/ }).count(), 1)
        await tabTo('#harvestAll')
        await press('Space')
        await focusIs('#plantAll')
      }
      await tabTo('.back')
      await press('Enter')
      await page.waitForURL('**/index.html')
      console.log(width, height, file, 'passed')
    }
    await page.close()
  }
} finally {
  await browser.close()
}
