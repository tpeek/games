import test from 'node:test'
import assert from 'node:assert/strict'
import { game } from './game.mjs'

const garden = options => game('harvest', options)

test('plant all stops at the available balance and never overwrites plots', () => {
  const g = garden()
  g.node('plantAll').onclick()
  assert.equal(g.state.plots.filter(Boolean).length, 3)
  assert.equal(g.state.coins, 0)
  assert.equal(g.run('plant(3)'), false)
  g.advance(500)
  g.state.coins = 1
  assert.equal(g.run('plant(0)'), false)
  assert.equal(g.state.plots[0].readyAt, 5000)
  assert.equal(g.state.coins, 1)
})

test('harvest all skips immature crops and never pays twice', () => {
  const g = garden()
  g.run('plant(0)')
  g.advance(1)
  g.run('plant(1)')
  g.advance(4999)
  g.node('harvestAll').onclick()
  assert.equal(g.state.coins, 4)
  assert.equal(g.state.plots[0], null)
  assert.ok(g.state.plots[1])
  g.advance(1)
  g.node('harvestAll').onclick()
  g.node('harvestAll').onclick()
  assert.equal(g.state.coins, 7)
})

test('a crop ripens while closed and can be harvested after reload', () => {
  const g = garden({ now: 10000 })
  g.run('plant(0); save()')
  const restored = garden({ storage: g.storage, now: 15000 })
  restored.run('harvest(0)')
  assert.equal(restored.state.coins, 5)
  assert.equal(restored.state.plots[0], null)
})

test('unlocking a seed charges once, selecting it again is free', () => {
  const g = garden()
  g.state.coins = 39
  g.run('act("crop:bud")')
  assert.equal(g.state.selected, 'sprout')
  assert.equal(g.state.coins, 39)
  g.state.coins = 45
  g.run('act("crop:bud"); act("crop:sprout"); act("crop:bud")')
  assert.equal(g.state.coins, 5)
  assert.equal(g.run('plant(0)'), true)
  assert.equal(g.state.coins, 0)
  assert.equal(g.state.plots[0].readyAt, 20000)
})

test('fertilizer only shortens new plantings and respects the one-second floor', () => {
  const g = garden()
  g.run('plant(0)')
  g.state.levels.speed = 15
  g.run('plant(1)')
  assert.equal(g.state.plots[0].readyAt, 5000)
  assert.equal(g.state.plots[1].readyAt, 1029)
  assert.equal(g.run('duration({time: 1})'), 1000)
})

for (const [random, reward] of [[0.099, 8], [0.1, 4]]) {
  test('rounded carrot payout at the 10% lucky boundary, roll ' + random, () => {
    const g = garden({ random })
    Object.assign(g.state.levels, { lucky: 1, value: 1 })
    g.run('plant(0)')
    g.advance(5000)
    g.run('harvest(0)')
    assert.equal(g.state.coins, 2 + reward)
  })
}

test('plot purchases stop at 16 and capped upgrades do not charge', () => {
  const g = garden()
  g.state.coins = 1000000
  g.run('for (let i = 0; i < 12; i++) act("plot")')
  assert.equal(g.state.plots.length, 16)
  const balance = g.state.coins
  Object.assign(g.state.levels, { speed: 15, lucky: 10 })
  g.run('act("plot"); act("speed"); act("lucky")')
  assert.equal(g.state.plots.length, 16)
  assert.equal(g.state.coins, balance)
})

test('the recovery coin is granted only when all plots are empty', () => {
  const g = garden()
  g.state.coins = 1
  g.run('plant(0); refresh()')
  assert.equal(g.state.coins, 0)
  g.state.plots[0] = null
  g.run('refresh(); refresh()')
  assert.equal(g.state.coins, 1)
})

test('unknown crops and invalid seed selection recover on load', () => {
  const g = garden()
  g.state.plots = [{ crop: 'unknown' }]
  g.state.selected = 'giant'
  g.run('save()')
  const restored = garden({ storage: g.storage })
  assert.equal(restored.state.selected, 'sprout')
  assert.equal(restored.state.plots.length, 4)
  assert.ok(restored.state.plots.every(plot => plot === null))
})

test('invalid JSON starts a playable garden', () => {
  const g = garden({ storage: new Map([['dotgarden-save-v1', '{']]) })
  assert.equal(g.state.coins, 3)
  assert.equal(g.run('plant(0)'), true)
})

test('a plot reports time on demand and announces maturity only at the boundary', () => {
  const g = garden()
  const grid = g.node('grid')
  const plot = grid.children[0]
  const activate = () => grid.click({ target: { closest: () => plot } })
  grid.click({ target: { closest: () => null } })
  assert.equal(g.state.coins, 3)
  activate()
  const growing = plot.getAttribute('aria-label')
  activate()
  assert.match(g.node('feedback').textContent, /5 seconds remaining/)
  g.advance(4000)
  g.run('updatePlots(); updatePlots()')
  assert.equal(plot.getAttribute('aria-label'), growing)
  activate()
  assert.match(g.node('feedback').textContent, /1 second remaining/)
  g.advance(1000)
  g.run('updatePlots()')
  assert.equal(g.node('feedback').textContent, '1 plot ready to harvest.')
  activate()
  assert.equal(g.state.coins, 5)
  assert.equal(g.node('feedback').textContent, 'Harvest complete.')
})

test('bulk actions move focus and announce a group harvest', () => {
  const g = garden()
  const grid = g.node('grid')
  g.node('plantAll').focus()
  g.node('plantAll').onclick()
  assert.equal(g.document.activeElement, grid.firstElementChild)
  grid.click({ target: { closest: () => grid.children[3] } })
  assert.match(g.node('feedback').textContent, /Not enough coins/)
  g.advance(5000)
  g.run('updatePlots()')
  assert.equal(g.node('feedback').textContent, '3 plots ready to harvest.')
  g.node('harvestAll').focus()
  g.node('harvestAll').onclick()
  assert.equal(g.document.activeElement, g.node('plantAll'))
  assert.equal(g.state.coins, 9)
})

for (const [key, cost] of [['speed', 30], ['value', 40], ['lucky', 60], ['autoHarvest', 1500], ['autoPlant', 1500]]) {
  test(key + ' purchase charges its listed price and returns focus to the grid', () => {
    const g = garden()
    g.state.coins = cost
    g.run('plant(0); renderPanel()')
    const button = g.run('btns["' + key + '"]')
    assert.equal(button.disabled, true)
    g.state.coins++
    g.run('renderPanel()')
    assert.equal(button.disabled, false)
    button.focus()
    button.onclick()
    assert.equal(g.state.coins, 0)
    assert.equal(g.state.levels[key], 1)
    assert.equal(g.document.activeElement, g.node('grid').firstElementChild)
  })
}

test('auto harvest takes a crop the moment it ripens, then waits', () => {
  const g = garden()
  g.run('plant(1)')
  g.advance(1)
  g.run('plant(0)')
  g.state.levels.autoHarvest = 1
  g.advance(4998)
  g.run('runAuto()')
  assert.ok(g.state.plots[1])
  g.advance(1)
  g.run('runAuto()')
  assert.equal(g.state.plots[1], null)
  g.advance(24999)
  g.run('runAuto()')
  assert.ok(g.state.plots[0])
  assert.equal(g.state.coins, 4)
  g.advance(1)
  g.run('runAuto()')
  assert.equal(g.state.plots[0], null)
  assert.equal(g.state.coins, 7)
})

test('auto plant sows the selected seed at once, then waits, while coins last', () => {
  const g = garden()
  g.state.coins = 11
  g.state.unlocked.bud = true
  g.state.selected = 'bud'
  g.state.levels.autoPlant = 1
  for (const [wait, planted, coins] of [[0, 1, 6], [24999, 1, 6], [1, 2, 1], [25000, 2, 1]]) {
    g.advance(wait)
    g.run('runAuto()')
    assert.equal(g.state.plots.filter(Boolean).length, planted)
    assert.equal(g.state.coins, coins)
  }
  assert.equal(g.state.plots[0].crop, 'bud')
  g.state.coins = 5
  g.run('runAuto()')
  assert.equal(g.state.coins, 0)
})

test('auto plant fills a new plot as soon as it is bought', () => {
  const g = garden()
  g.state.coins = 1000
  g.state.levels.autoPlant = 1
  g.run('for (let i = 0; i < 4; i++) plant(i)')
  g.advance(60000)
  g.run('runAuto(); act("plot"); runAuto()')
  assert.equal(g.state.plots[4].crop, 'sprout')
  assert.equal(g.state.plots[4].start, 60000)
})

test('auto plant never charges for a full garden', () => {
  const g = garden()
  g.state.coins = 10
  g.state.levels.autoPlant = 10
  g.run('for (let i = 0; i < 4; i++) plant(i)')
  g.advance(500)
  g.run('runAuto()')
  assert.equal(g.state.coins, 6)
  assert.deepEqual(Object.keys(g.state.plots), ['0', '1', '2', '3'])
})

test('auto perks replay missed background turns in order, up to two minutes', () => {
  const run = (away, step) => {
    const g = garden()
    Object.assign(g.state.levels, { autoHarvest: 5, autoPlant: 5 })
    for (let t = 0; t < away; t += step) {
      g.advance(step)
      g.run('runAuto()')
    }
    return g.state
  }
  const open = run(60000, 200)
  const background = run(60000, 60000)
  assert.ok(open.coins > 3)
  assert.equal(background.coins, open.coins)
  assert.equal(JSON.stringify(background.plots), JSON.stringify(open.plots))
  assert.equal(run(3600000, 3600000).coins, run(120000, 120000).coins)
})

test('auto perks pause while the page is closed', () => {
  const g = garden()
  g.run('plant(0)')
  Object.assign(g.state.levels, { autoHarvest: 10, autoPlant: 10 })
  g.run('save()')
  const restored = garden({ storage: g.storage, now: 3600000 })
  // One harvest and one planting on return, not an hour of them.
  restored.run('runAuto(); runAuto()')
  assert.equal(restored.state.coins, 4)
  assert.equal(restored.state.plots.filter(Boolean).length, 1)
})

test('auto harvest does not announce every crop', () => {
  const g = garden()
  g.state.levels.autoHarvest = 1
  g.run('plant(0); plant(1)')
  g.advance(5000)
  g.run('runAuto(); updatePlots()')
  assert.equal(g.state.plots.filter(Boolean).length, 1)
  g.advance(25000)
  g.run('runAuto(); updatePlots()')
  assert.equal(g.state.plots.filter(Boolean).length, 0)
  assert.ok(!g.node('feedback').textContent)
})

test('auto perks list their speed, double in price and stop at the cap', () => {
  const g = garden()
  assert.equal(g.run('info("autoHarvest").desc'), 'Harvests a plot every 25s')
  g.state.coins = 1534501
  g.run('act("autoPlant")')
  assert.equal(g.state.coins, 1533001)
  assert.equal(g.run('info("autoPlant").desc'), 'Plants selected seed every 25s → 20s')
  g.run('for (let i = 0; i < 10; i++) act("autoPlant")')
  assert.equal(g.state.levels.autoPlant, 10)
  assert.equal(g.state.coins, 1)
  assert.equal(g.run('info("autoPlant").desc'), 'Plants selected seed every 0.5s')
  assert.equal(g.run('info("autoPlant").cost'), 'Maxed')
})

test('a save from before the auto perks keeps its upgrades', () => {
  const storage = new Map([['dotgarden-save-v1', '{"coins":17,"levels":{"speed":2,"value":1,"lucky":3}}']])
  const g = garden({ storage })
  assert.deepEqual({ ...g.state.levels }, { speed: 2, value: 1, lucky: 3, autoHarvest: 0, autoPlant: 0 })
})

test('the total follows the selected seed, plot count and pay upgrades', () => {
  const g = garden()
  const total = () => g.node('total').textContent
  assert.equal(total(), 'Carrot × 4 plots: costs 4 · pays 12')
  g.state.coins = 1000000
  g.run('act("crop:giant")')
  assert.equal(total(), 'Pumpkin × 4 plots: costs 500 · pays 2,800')
  g.run('act("plot")')
  assert.equal(total(), 'Pumpkin × 5 plots: costs 625 · pays 3,500')
  g.run('act("value"); plant(0); refresh()')
  assert.equal(total(), 'Pumpkin × 5 plots: costs 625 · pays 4,200')
})

test('maxed upgrades and minute timers are described in the panel', () => {
  const g = garden()
  Object.assign(g.state.levels, { speed: 15, lucky: 10 })
  assert.equal(g.run('info("lucky").desc'), 'Every harvest pays double')
  assert.equal(g.run('info("speed").cost'), 'Maxed')
  assert.equal(g.run('fmtT(60001)'), '1m 1s')
})

test('a legacy save without a plots array restores four empty plots', () => {
  const storage = new Map([['dotgarden-save-v1', '{"coins":17}']])
  const g = garden({ storage })
  assert.equal(g.state.coins, 17)
  assert.equal(g.state.plots.length, 4)
  assert.ok(g.state.plots.every(plot => plot === null))
})

test('the panel hides an unavailable icon and shows it once art is provided', () => {
  const g = garden()
  const icon = {}
  g.run('setIcon')(icon, undefined)
  assert.equal(icon.hidden, true)
  g.run('setIcon')(icon, { toDataURL: () => 'data:image/png;base64,AA==' })
  assert.equal(icon.hidden, false)
  assert.equal(icon.src, 'data:image/png;base64,AA==')
})
