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
  g.state.coins = 46
  g.run('act("crop:bud"); act("crop:sprout"); act("crop:bud")')
  assert.equal(g.state.coins, 6)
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

for (const [key, cost] of [['speed', 30], ['value', 40], ['lucky', 60]]) {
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
