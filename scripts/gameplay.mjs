import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { engine, launch } from './browser.mjs'
import { stayHome } from './broker.mjs'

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
    return ['index.html', 'black-box.html', 'harvest.html', 'blinkthrough.html', 'taking-shape.html', 'model-citizen.html', 'model-citizen-3d.html', 'static-cling.html', 'unfinished.html'].includes(file)
      ? route.fulfill({ path: file, contentType: 'text/html; charset=utf-8' })
      : route.abort()
  }
  await page.context().route('**/*', serve)
  let activePage = page
  const click = selector => page.locator(selector).click()
  const score = () => page.locator('output').evaluate(el => Number(el.textContent.replace(/\D/g, '')))
  const dark = () => page.locator('html[data-dark]').count()
  const navigate = async (selector, file, base = origin) => {
    await click(selector)
    await page.waitForURL(base + file)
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
    // Double-clicking any words around the game must not select them.
    for (const words of ['#level-name', '.tagline', '#heading']) {
      await page.locator(words).dblclick({ force: true })
      assert.equal(await page.evaluate(() => String(getSelection())), '', words + ' was selected')
    }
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
    // Clearing the box must not move it, and the buttons must stay below it on every screen.
    const place = id => page.locator(id).boundingBox()
    for (const [width, height] of [[320, 568], [390, 664], [390, 844], [844, 390], [1280, 720]]) {
      await page.setViewportSize({ width, height })
      await page.evaluate(() => { document.querySelector('#respawn').click(); scrollTo(0, 0) })
      const before = await place('#box')
      await page.evaluate(() => gain(removePixels(count)))
      await page.clock.fastForward(1100)
      await page.waitForSelector('#respawn:enabled:focus')
      const size = width + ' x ' + height
      assert.deepEqual(await place('#end'), before, 'The cleared box moved at ' + size)
      for (const id of ['#respawn', '#restart']) {
        const button = await place(id)
        assert.ok(button.y >= before.y + before.height + 8, id + ' touches the box at ' + size)
        assert.ok(button.height >= 44, id + ' is too small at ' + size)
        assert.equal(await page.locator(id).evaluate(el => el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight), false, id + ' is cut off at ' + size)
      }
    }
    await page.setViewportSize(viewport)
    // Tapping anywhere on the cleared box does nothing, even once the buttons are on.
    await page.waitForSelector('#respawn:enabled')
    const area = await place('#end')
    for (const x of [.1, .5, .9]) for (const y of [.02, .5, .75, .98]) await page.mouse.click(area.x + area.width * x, area.y + area.height * y)
    assert.equal(await pixels(), 0)
    assert.equal(await page.locator('#restart[data-armed]').count(), 0)
    await click('#respawn')
    await page.evaluate(() => gain(removePixels(count)))
    // Taps that slip onto the buttons as the box clears must not press them.
    for (const id of ['#respawn', '#restart']) {
      const spot = await page.locator(id).boundingBox()
      for (let i = 0; i < 4; i++) await page.mouse.click(spot.x + spot.width / 2, spot.y + spot.height / 2)
    }
    assert.equal(await pixels(), 0)
    assert.equal(await page.locator('#restart[data-armed]').count(), 0)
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
    // Pause part way with the button and P, and leave with Resume, P and Escape. The trip then carries on.
    for (const [enter, leave] of [['button', 'button'], ['p', 'p'], ['Escape', 'Escape'], ['Escape', 'Escape']]) {
      if (enter === 'button') await click('#pause')
      else await page.keyboard.press(enter)
      await page.waitForSelector('#dlg[open] [data-on]:focus')
      const look = () => page.evaluate(() => [S.t, S.x, document.querySelector('#cv').toDataURL()])
      const paused = await look()
      await page.waitForTimeout(300)
      assert.deepEqual(await look(), paused, 'Something moved while paused')
      if (leave === 'button') await click('[data-on]')
      else await page.keyboard.press(leave)
      await page.waitForSelector('#dlg:not([open])', { state: 'attached' })
      await page.waitForFunction(t => S.t > t, paused[0])
    }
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

    // Unfinished games can be reached from the homepage in development, and nowhere else.
    const drafts = 'index.html?view=unfinished', local = 'http://localhost/'
    const cards = () => page.locator('#games h2').allTextContents()
    await page.goto(origin + drafts)
    assert.equal((await cards()).length, 6)
    assert.ok(await page.locator('#status').isHidden())
    await page.goto(local + 'index.html')
    assert.equal((await cards()).length, 6)
    assert.equal(await page.textContent('#status [aria-current]'), 'Finished')
    await navigate('#status [href="' + drafts + '"]', drafts, local)
    await page.waitForSelector('#games a')
    assert.deepEqual(await cards(), ['Model Citizen 3D'])
    assert.equal(await page.textContent('#status [aria-current]'), 'Unfinished')
    await navigate('#status [href="index.html"]', 'index.html', local)
    assert.equal((await cards()).length, 6)
    await page.goBack()
    console.log('Finished and unfinished lists passed')

    // The 3D games compile shaders before they respond, which takes several seconds on a busy computer.
    page.setDefaultTimeout(30000)
    // The 3D town must compile its real shaders and draw, or fall back to the map.
    await navigate('[href="model-citizen-3d.html"]', 'model-citizen-3d.html', local)
    await page.fill('#name', 'Robin')
    await page.keyboard.press('Enter')
    await page.waitForSelector('#deck:visible')
    await page.evaluate(() => { S.evAt = 1e9 })
    const drawn = await page.evaluate(() => {
      if (!gl) return 'map'
      scene(performance.now(), 0)
      const { width, height } = document.getElementById('cv'), pixels = new Uint8Array(width * height * 4)
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      const colours = new Set()
      for (let i = 0; i < pixels.length; i += 404) colours.add(pixels.slice(i, i + 3).join())
      return gl.getProgramParameter(main.p, gl.LINK_STATUS) && !gl.getError() && colours.size
    })
    console.log('Model Citizen 3D drew', drawn, typeof drawn === 'number' ? 'colours' : '')
    assert.ok(drawn === 'map' || drawn > 50)
    const from = await page.evaluate(() => S.x)
    await page.keyboard.down('ArrowUp')
    await page.waitForFunction(x => S.x > x + 2, from, { timeout: 30000 })
    await page.keyboard.up('ArrowUp')
    await click('[data-tab=map]')
    await click('#panel [data-go=home]')
    await page.waitForFunction(() => here === 'home' && me.go === null, null, { timeout: 30000 })
    await page.locator('[data-a$=":shower"]').press('Enter')
    assert.ok(await page.evaluate(() => S.st.hygiene) > 90)
    await page.evaluate(() => save())
    await page.reload()
    await page.waitForSelector('#deck:visible')
    assert.equal(await page.evaluate(() => S.name), 'Robin')
    await navigate('[href="' + drafts + '"]', drafts, local)
    console.log('Model Citizen 3D drawing, walking and saves passed')

    // Static Cling must compile its shaders, swing from real input and keep what you buy.
    await navigate('#status [href="index.html"]', 'index.html', local)
    await navigate('[href="static-cling.html"]', 'static-cling.html', local)
    const cling = await page.evaluate(() => {
      if (!gl) return 'none'
      const { width, height } = document.getElementById('cv'), pixels = new Uint8Array(width * height * 4)
      scene(1, 0.05)
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      const colours = new Set()
      for (let i = 0; i < pixels.length; i += 404) colours.add(pixels.slice(i, i + 3).join())
      return !gl.getError() && colours.size
    })
    console.log('Static Cling drew', cling, typeof cling === 'number' ? 'colours' : '')
    if (cling === 'none') assert.ok(await page.locator('#nogl').isVisible())
    else {
      assert.ok(cling > 50)
      // Each map draws and has its own name. The yard comes last because the next steps need it.
      for (const [map, name] of [['bath', /bathroom/], ['city', /cardboard city/], ['yard', /laundry yard/]]) {
        await page.locator('#maps input[value=' + map + ']').check({ force: true })
        assert.match(await page.getAttribute('#cv', 'aria-label'), name)
        assert.equal(await page.evaluate(() => { scene(1, 0.05); return gl.getError() }), 0)
      }
      await page.locator('#modes input[value=free]').check({ force: true })
      await click('#play')
      await page.waitForFunction(() => G.phase === 'play', null, { timeout: 60000 })
      await page.evaluate(() => { me.p = [-20, 0, 9]; me.v = [0, 0, 0]; look.yaw = 0; look.pitch = 0.8 })
      await page.waitForFunction(() => eyeNow.view.f[1] > 0.6, null, { timeout: 30000 })
      await page.keyboard.down('q')
      await page.waitForFunction(() => me.hands[0].on && me.p[1] > 1.5, null, { timeout: 30000 })
      await page.keyboard.up('q')
      assert.equal(await page.evaluate(() => me.hands[0].on), false)
      await page.keyboard.press('p')
      await click('#leave')
      await page.evaluate(() => { S.coins = 60 })
      await click('#dress')
      await page.locator('#items button').first().click()
      await click('#buy')
      await click('#done')
      await page.reload()
      assert.deepEqual(await page.evaluate(() => [S.look.hat, S.look.shoe, S.coins, S.mode]), ['bobble', 'wellies', 15, 'free'])
    }
    await navigate('[href="index.html"]', 'index.html', local)
    console.log('Static Cling drawing, swinging and wardrobe passed')

    // Two players meet through a stand-in broker and play over a real connection.
    // Other engines are left out because their Linux test builds may lack WebRTC.
    if (typeof cling === 'number' && ['chromium', 'chrome', 'msedge'].includes(engine)) {
      const club = await browser.newContext({ viewport: { width: 640, height: 480 } })
      await club.route('**/*', serve)
      await stayHome(club)
      const players = []
      for (const name of ['Ada', 'Ben']) {
        const one = await club.newPage()
        one.on('pageerror', error => errors.push(error.message))
        await one.goto(origin + 'static-cling.html')
        // Without a graphics card two games can take a second to draw each frame. Joining needs dozens
        // of small steps that wait behind those frames, and the game gives up after 25 seconds.
        // Hold the pictures until both players are in the room.
        await one.evaluate(() => { window.picture = scene; window.scene = () => {} })
        await one.click('#friends')
        await one.fill('#nick', name)
        players.push(one)
      }
      const [ada, ben] = players
      activePage = ada
      await ada.click('#make')
      await ada.waitForFunction(() => room?.open, null, { timeout: 30000 })
      await ben.fill('#code', await ada.textContent('#key'))
      await ben.keyboard.press('Enter')
      await ben.waitForFunction(() => room?.open, null, { timeout: 30000 })
      for (const one of players) await one.evaluate(() => { window.scene = window.picture })
      await ada.locator('#maps2 input[value=city]').check({ force: true })
      await ben.waitForFunction(() => where === 'city', null, { timeout: 30000 })
      await ada.click('#begin')
      await ben.waitForFunction(() => G.phase === 'play', null, { timeout: 60000 })
      assert.deepEqual(await ben.evaluate(() => [G.monkeys.length, where]), [8, 'city'])
      await ben.evaluate(() => { me.p = [12, 0, 2]; me.v = [0, 0, 0] })
      await ada.waitForFunction(() => { const s = G.monkeys.find(b => b.link); return s && Math.abs(s.p[0] - 12) < 1 && Math.abs(s.p[2] - 2) < 1 }, null, { timeout: 30000 })
      await ada.close({ runBeforeUnload: false })
      await ben.waitForFunction(() => room === null && panel === 'online', null, { timeout: 30000 })
      assert.match(await ben.textContent('#status'), /host closed the room/)
      await club.close()
      activePage = page
      console.log('Static Cling online room, shared round and goodbye passed')
    }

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
    // Tap well away from the player, so the walk is still going when we look.
    await touch.locator('#cv').tap({ position: { x: 300, y: 90 } })
    assert.ok(await touch.evaluate(() => me.go !== null))
    await touch.locator('[data-tab=goals]').tap()
    assert.ok(await touch.locator('#panel').isVisible())
    await touch.goto(origin + 'model-citizen-3d.html')
    await touch.locator('.go').tap()
    // The game ignores taps until the town is drawn, which takes many seconds without a graphics card.
    await touch.waitForFunction(() => !gl || shot, null, { timeout: 60000 })
    // Tapping a passer-by meets them instead of walking, so clear the street first.
    // Without WebGL 2 the tap lands on the map, so the walk can go in any direction.
    const stood = await touch.evaluate(() => { peds.length = 0; return [S.x, S.z] })
    await touch.locator('#cv').tap({ position: { x: 190, y: 250 } })
    await touch.waitForFunction(([x, z]) => Math.hypot(S.x - x, S.z - z) > 1, stood)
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
