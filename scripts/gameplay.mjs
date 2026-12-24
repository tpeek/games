import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { engine, launch } from './browser.mjs'

const browser = await launch()
const origin = 'https://games.test/'
const errors = []
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, colorScheme: 'light' })
  const page = await context.newPage()
  page.setDefaultTimeout(7000)
  page.on('pageerror', error => errors.push(error.message))
  // Use the real files on one secure origin without accessing anyone's live saves.
  const serve = route => {
    const file = new URL(route.request().url()).pathname.slice(1)
    return ['index.html', 'black-box.html', 'harvest.html', 'blinkthrough.html', 'taking-shape.html', 'model-citizen.html'].includes(file)
      ? route.fulfill({ path: file, contentType: 'text/html; charset=utf-8' })
      : route.abort()
  }
  await page.context().route('**/*', serve)
  let activePage = page
  const click = selector => page.locator(selector).click()
  const score = () => page.locator('output').evaluate(el => Number(el.textContent.replace(/\D/g, '')))
  const dark = () => page.locator('html[data-dark]').count()
  const navigate = async (selector, file) => {
    await click(selector)
    await page.waitForURL(origin + file)
  }
  const reset = async () => {
    await click('#reset')
    assert.equal(await page.locator('#reset').textContent(), 'Reset?')
    await click('#reset')
  }
  const saved = key => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key)
  const boxKey = 'blackbox-save-v1'
  const gardenKey = 'dotgarden-save-v1'
  try {
    await page.clock.install()
    await page.goto(origin + 'index.html')
    await navigate('[href="blinkthrough.html"]', 'blinkthrough.html')
    await click('#action')
    await page.keyboard.down('Space')
    assert.equal(await page.getAttribute('#hold', 'aria-pressed'), 'true')
    await page.keyboard.up('Space')
    await page.keyboard.press('p')
    assert.equal(await page.textContent('#heading'), 'Paused')
    await click('#action')
    await page.waitForSelector('#action:enabled:visible')
    assert.ok(Number(await page.textContent('#best')) > 0)
    await page.keyboard.press('r')
    assert.equal(await page.isHidden('#overlay'), true)
    await navigate('[href="index.html"]', 'index.html')
    const previews = await page.locator('canvas').evaluateAll(items => items.map(c =>
      c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some(v => v !== 0)))
    assert.deepEqual(previews, [true, true])
    assert.equal(await dark(), 0)
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.waitForSelector('html[data-dark]')
    await click('#theme')
    assert.equal(await dark(), 0)
    await navigate('[href="taking-shape.html"]', 'taking-shape.html')
    assert.equal(await dark(), 0, 'saved light overrides dark OS')
    await click('#play')
    await click('#pause')
    const progress = await page.locator('#progress').evaluate(el => el.value)
    const settings = await context.newPage()
    await settings.emulateMedia({ colorScheme: 'dark' })
    await settings.goto(origin + 'index.html')
    await settings.click('#theme')
    await page.waitForSelector('html[data-dark]')
    assert.equal(await page.textContent('#pause'), 'Resume')
    assert.equal(await page.locator('#progress').evaluate(el => el.value), progress)
    assert.equal(await page.textContent('#score'), '0')
    await settings.click('#theme')
    await page.waitForSelector('html:not([data-dark])')
    await settings.close()
    await navigate('[href="index.html"]', 'index.html')
    await navigate('[href="black-box.html"]', 'black-box.html')
    assert.equal(await dark(), 0)
    await click('#theme')
    assert.equal(await dark(), 1)
    await page.locator('#box').dblclick()
    assert.equal(await score(), 1, 'cooldown')
    await page.clock.fastForward(1100)
    await click('#box')
    assert.equal(await score(), 2)
    await navigate('.back', 'index.html')
    await navigate('[href="black-box.html"]', 'black-box.html')
    assert.equal(await score(), 2, 'save on navigation')
    const pixels = () => page.locator('#cv').evaluate(c => c.getContext('2d')
      .getImageData(0, 0, 100, 100).data.filter((v, i) => i % 4 === 3 && v === 255).length)
    assert.equal(await pixels(), 9998)
    // A long score must stay on one line beside or below the header buttons.
    const viewport = page.viewportSize()
    for (const width of [320, 421, 561, 640]) {
      await page.setViewportSize({ width, height: 800 })
      const lines = await page.evaluate(() => {
        const { points } = state
        state.points = 1234567890123
        render()
        const range = document.createRange()
        range.selectNodeContents(document.querySelector('#points'))
        const count = range.getClientRects().length
        state.points = points
        render()
        return count
      })
      assert.equal(lines, 1, 'Points wrap at ' + width)
    }
    await page.setViewportSize(viewport)
    // Seed only the funding and near-completion states. Buy through the UI.
    await page.evaluate(() => { state.points = 100; render() })
    for (const button of await page.locator('.up').all()) await button.click()
    assert.deepEqual((await saved(boxKey)).state.levels, { amount: 1, speed: 1, value: 1, auto: 1 })
    await page.waitForFunction(() => state.points >= 2)
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
    const paused = await score()
    await page.clock.fastForward(15000)
    assert.equal(await score(), paused)
    await page.evaluate(() => window.dispatchEvent(new Event('pageshow')))
    await page.waitForFunction(previous => state.points > previous, paused)
    await page.evaluate(() => { removePixels(count - 1); state.points = 20 })
    await page.waitForSelector('#end')
    assert.equal((await saved(boxKey)).state.points, 22)
    await page.reload()
    assert.equal(await pixels(), 0)
    await click('#respawn')
    assert.equal(await page.locator('.up .lv').first().textContent(), 'level 1')
    await page.evaluate(() => gain(removePixels(count)))
    await click('#restart')
    await click('#restart')
    assert.equal(await score(), 0)
    assert.equal(await pixels(), 10000)
    await click('#box')
    await click('#reset')
    await page.clock.fastForward(3100)
    assert.equal(await score(), 1)
    await reset()
    assert.equal(await score(), 0)
    console.log('Black Box, themes and navigation passed')

    await navigate('.back', 'index.html')
    await navigate('[href="harvest.html"]', 'harvest.html')
    await click('#plantAll')
    assert.equal(await score(), 0)
    await click('.plot:first-child')
    assert.match(await page.locator('#feedback').textContent(), /remaining/)
    await navigate('.back', 'index.html')
    await page.clock.fastForward(6000)
    await navigate('[href="harvest.html"]', 'harvest.html')
    assert.equal(await page.locator('.ready').count(), 3)
    await click('#harvestAll')
    assert.equal(await score(), 9)
    await page.evaluate(() => { state.coins = 200000; renderPanel() })
    const panel = page.locator('#panel button')
    for (let i = 0; i < 4; i++) {
      await panel.nth(i).click()
      await page.locator('.plot').nth(i).click()
    }
    assert.deepEqual((await saved(gardenKey)).plots.map(p => p.crop), ['sprout', 'bud', 'bloom', 'giant'])
    await page.clock.fastForward(181000)
    await page.waitForFunction(() => document.querySelectorAll('.ready').length === 4)
    const before = await score()
    await click('.plot:first-child')
    await click('#harvestAll')
    assert.equal(await score(), before + 843)
    for (let i = 4; i < 8; i++) await panel.nth(i).click()
    assert.deepEqual((await saved(gardenKey)).levels, { speed: 1, value: 1, lucky: 1, autoHarvest: 0, autoPlant: 0 })
    for (let i = 5; i < 16; i++) await panel.nth(4).click()
    assert.ok(await panel.nth(4).isDisabled())
    // At the lucky cap every payout must double, independent of randomness.
    for (let i = 1; i < 10; i++) await panel.nth(7).click()
    assert.ok(await panel.nth(7).isDisabled())
    await click('#plantAll')
    const pumpkin = (await saved(gardenKey)).plots[0]
    assert.equal(pumpkin.readyAt - pumpkin.start, 162000)
    await page.reload()
    assert.equal(await page.locator('.plot').count(), 16)
    assert.equal(await page.locator('.plot canvas:visible').count(), 16)
    const planted = await score()
    await page.clock.fastForward(163000)
    await page.waitForFunction(() => document.querySelectorAll('.ready').length === 16)
    await click('#harvestAll')
    assert.equal(await score(), planted + 16 * 840 * 2)
    // A long balance must stay on one line beside or below the header buttons.
    const size = page.viewportSize()
    for (const width of [320, 421, 561, 640]) {
      await page.setViewportSize({ width, height: 800 })
      const lines = await page.evaluate(() => {
        const { coins } = state
        state.coins = 1234567890123
        renderPanel()
        const range = document.createRange()
        range.selectNodeContents(document.querySelector('#coins'))
        const count = range.getClientRects().length
        state.coins = coins
        renderPanel()
        return count
      })
      assert.equal(lines, 1, 'Coins wrap at ' + width)
    }
    await page.setViewportSize(size)
    // Both auto perks must run a full carrot cycle with no clicks on the garden.
    await panel.nth(0).click()
    await panel.nth(8).click()
    await panel.nth(9).click()
    const growing = () => page.evaluate(() => state.plots.filter(Boolean).map(p => p.crop))
    await page.clock.runFor(10000)
    assert.deepEqual(await growing(), [])
    assert.equal(await score(), planted + 16 * 840 * 2 - 3000 - 1 + 8)
    // The next planting waits 25 seconds after the first.
    await page.clock.runFor(17000)
    assert.deepEqual(await growing(), ['sprout'])
    assert.equal(await score(), planted + 16 * 840 * 2 - 3000 - 2 + 8)
    await reset()
    assert.equal(await score(), 3)
    assert.equal(await page.locator('.plot').count(), 4)
    console.log('Pixel Garden crops, offline growth, plots and upgrades passed')

    // Start a life by keyboard, get hired, work a shift, then reload into the same save.
    await page.goto(origin + 'index.html')
    await navigate('[href="model-citizen.html"]', 'model-citizen.html')
    await page.fill('#name', 'Robin')
    await page.keyboard.press('Enter')
    await page.waitForSelector('#deck:visible')
    await page.evaluate(() => { S.evAt = 1e9 })
    const startX = await page.evaluate(() => S.x)
    await page.keyboard.down('ArrowRight')
    await page.waitForFunction(x => S.x > x + 20, startX)
    await page.keyboard.up('ArrowRight')
    await click('[data-go=cafe]')
    await page.waitForFunction(() => document.querySelector('#here h2').textContent === 'Rosa’s Café' && me.go === null)
    await page.locator('[data-a$=":apply"]').press('Enter')
    await page.locator('[data-a$=":work"]').press('Enter')
    for (let i = 0; i < 24 && await page.evaluate(() => busy); i++) {
      const next = await page.locator('#tk li:not(.ok)').first().textContent()
      await click('[data-i="' + next + '"]')
    }
    assert.ok(await page.evaluate(() => S.cash) > 270)
    await page.evaluate(() => save())
    await page.reload()
    await page.waitForSelector('#deck:visible')
    assert.deepEqual(await page.evaluate(() => [S.name, S.job.id, S.sum.shifts]), ['Robin', 'barista', 1])
    assert.ok(await page.locator('#cv').evaluate(c => c.getContext('2d').getImageData(0, 0, c.width, 40).data.some(v => v !== 0)))
    await navigate('[href="index.html"]', 'index.html')
    console.log('Model Citizen walking, work and saves passed')

    const touch = await browser.newPage({ hasTouch: true, viewport: { width: 390, height: 844 } })
    activePage = touch
    await touch.context().route('**/*', serve)
    touch.on('pageerror', error => errors.push(error.message))
    const cases = [['black-box.html', '#box', '1'], ['harvest.html', '.plot:first-child', '2']]
    await touch.goto(origin + 'index.html')
    for (const [file, target, value] of cases) {
      await touch.locator('[href="' + file + '"]').tap()
      await touch.locator(target).tap()
      assert.equal(await touch.locator('output').textContent(), value)
      await touch.setViewportSize({ width: 844, height: 390 })
      await touch.locator('.back').tap()
      await touch.setViewportSize({ width: 390, height: 844 })
    }
    await touch.waitForURL(origin + 'index.html')
    await touch.locator('[href="model-citizen.html"]').tap()
    await touch.locator('.go').tap()
    await touch.locator('#cv').tap({ position: { x: 190, y: 90 } })
    assert.ok(await touch.evaluate(() => me.go !== null))
    await touch.locator('[data-tab=goals]').tap()
    assert.ok(await touch.locator('#panel').isVisible())
    // Storage can be disabled by privacy settings. Both games must remain playable.
    await touch.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { get() { throw new Error('Storage disabled') } })
    })
    for (const [file, target, value] of cases) {
      await touch.goto(origin + file)
      await touch.locator(target).tap()
      assert.equal(await touch.locator('output').textContent(), value)
    }
    assert.deepEqual(errors, [])
    console.log('Touch, rotation and blocked storage passed')
  } catch (error) {
    await mkdir('reports/browser', { recursive: true })
    await activePage.screenshot({ path: 'reports/browser/' + engine + '.png', fullPage: true }).catch(() => {})
    throw error
  }
} finally {
  await browser.close()
}
