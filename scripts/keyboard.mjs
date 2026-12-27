import { engine, launch } from './browser.mjs'
import assert from 'node:assert/strict'

const browser = await launch()
// macOS WebKit uses Option+Tab to include links and buttons.
const tab = engine === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab'
try {
  for (const [width, height] of [[1280, 720], [320, 256]]) {
    const page = await browser.newPage({ viewport: { width, height } })
    const press = key => page.keyboard.press(key)
    const focusIs = async selector => {
      assert.ok(await page.locator(selector + ':focus').count(), 'Expected focus on ' + selector)
    }
    async function tabTo(selector) {
      for (let i = 0; i < 20; i++) {
        await press(tab)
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
    await page.goto(new URL('../index.html', import.meta.url).href)
    await tabTo('a[href="taking-shape.html"]')
    await press('Enter')
    await page.waitForURL('**/taking-shape.html')
    await page.waitForSelector('#play:enabled')
    await tabTo('#play')
    assert.equal(await page.locator('#art svg').count(), 0)
    await press('Enter')
    await page.waitForSelector('#answers button')
    await layout()
    await focusIs('#pause')
    await press('Enter')
    assert.equal(await page.locator('#pause').textContent(), 'Resume')
    await tabTo('#answers button')
    await press('Enter')
    await focusIs('#next')
    await press('Enter')
    await focusIs('#answers button:first-child')
    await tabTo('a[href="index.html"]')
    await press('Enter')
    await page.waitForURL('**/index.html')
    // In development the homepage also switches between finished and unfinished games.
    await page.route('http://localhost/**', route => route.fulfill({ path: new URL(route.request().url()).pathname.slice(1) }))
    await page.goto('http://localhost/index.html')
    await layout()
    await tabTo('#status a:last-child')
    await press('Enter')
    await page.waitForSelector('#games [href="model-citizen-3d.html"]')
    await layout()
    await tabTo('#games a:last-child')
    await tabTo('footer a')
    for (const file of ['black-box.html', 'harvest.html']) {
      await page.goto(new URL('../index.html', import.meta.url).href)
      await layout()
      await tabTo('a[href="' + file + '"]')
      await press('Enter')
      await page.waitForURL('**/' + file)
      await layout()
      for (const value of ['0', '123', '1,234,567']) {
        const [offset, gap] = await page.evaluate(value => {
          const score = document.querySelector('.score output')
          const original = score.textContent
          score.textContent = value
          const number = score.getBoundingClientRect()
          const unit = score.nextElementSibling.getBoundingClientRect()
          score.textContent = original
          return [Math.abs((number.left + number.right - document.documentElement.clientWidth) / 2), unit.left - number.right]
        }, value)
        assert.ok(offset < 1 && gap >= 6, file + ' score offset ' + offset + ', gap ' + gap)
      }
      if (file === 'black-box.html') {
        await tabTo('#box')
        // Seed a nearly completed box and enough points for the first upgrade.
        await page.evaluate(() => { removePixels(9998); gain(10); render() })
        await press(tab)
        await focusIs('.up')
        await press('Enter')
        assert.match(await page.locator('#box').ariaSnapshot(), /Remove pixels/)
        await focusIs('#box')
        assert.equal(await page.locator('#box').getAttribute('aria-describedby'), 'receipt left')
        assert.match(await page.locator('#receipt').textContent(), /level 1. 0 points remaining/)
        await press('Space')
        await page.waitForSelector('#respawn:enabled')
        await focusIs('#respawn')
        assert.ok(await page.locator('#respawn').evaluate(el => el.getBoundingClientRect().bottom <= innerHeight), 'Respawn is off screen')
        await layout()
        await press('Enter')
        await focusIs('#box')
      } else {
        assert.equal(await page.getByRole('button', { name: /Carrot/, pressed: true }).count(), 1)
        await tabTo('#plantAll')
        await press('Enter')
        await focusIs('.plot')
        const plot = page.locator('.plot').first()
        const growing = await plot.getAttribute('aria-label')
        assert.match(growing, /Carrot, growing/)
        await press('Space')
        assert.match(await page.locator('#feedback').textContent(), /seconds? remaining/)
        const timer = await plot.locator('.t').textContent()
        await page.waitForFunction(value => document.querySelector('.plot .t').textContent !== value, timer)
        assert.equal(await plot.getAttribute('aria-label'), growing)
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
