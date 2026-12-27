import test from 'node:test'
import assert from 'node:assert/strict'
import { game } from './game.mjs'

const box = options => game('black-box', options)

test('cooldown rejects early clicks and accepts the exact boundary', () => {
  const g = box()
  g.node('box').click()
  g.advance(999)
  g.node('box').click()
  assert.equal(g.state.points, 1)
  g.advance(1)
  g.node('box').click()
  assert.equal(g.run('count'), 9998)
  assert.equal(g.state.points, 2)
})

test('upgrade prices round up and insufficient funds never buy a level', () => {
  const g = box()
  g.run('gain(23); buy("amount"); buy("amount")')
  assert.equal(g.state.points, 13)
  assert.equal(g.state.levels.amount, 1)
  g.run('gain(1); buy("amount")')
  assert.equal(g.state.points, 0)
  assert.equal(g.run('perClick()'), 3)
})

test('click speed stops at level 20 without charging again', () => {
  const g = box()
  g.state.levels.speed = 20
  g.state.points = 1000000
  g.run('buy("speed")')
  assert.equal(g.state.levels.speed, 20)
  assert.equal(g.state.points, 1000000)
})

for (const method of ['click', 'auto']) {
  test(method + ' saves the last pixel reward immediately and only once', () => {
    const g = box()
    Object.assign(g.state.levels, { amount: 4, value: 2, auto: method === 'auto' ? 5 : 0 })
    g.run('removePixels(9999)')
    if (method === 'auto') g.advance(1000)
    else g.node('box').click()
    const restored = box({ storage: g.storage })
    assert.equal(restored.state.points, 3)
    assert.equal(restored.state.ended, true)
    assert.equal(restored.run('count'), 0)
    restored.advance(1000)
    restored.node('box').click()
    assert.equal(restored.state.boxes, 1)
    assert.equal(restored.state.points, 3)
  })
}

test('reload preserves the exact remaining pixel pattern', () => {
  const g = box()
  g.run('gain(removePixels(137)); save()')
  const mask = () => JSON.parse(g.storage.get('blackbox-save-v1')).mask
  const before = mask()
  assert.equal(before.split('0').length - 1, 137)
  const restored = box({ storage: g.storage })
  restored.run('save()')
  assert.equal(mask(), before)
  assert.equal(restored.run('count'), 9863)
})

for (const event of ['visibilitychange', 'pagehide']) {
  test(event + ' preserves partial auto progress and skips background time', () => {
    const g = box()
    g.state.levels.auto = 2
    g.advance(250)
    function hide(hidden) {
      if (event === 'pagehide') g.window[hidden ? 'pagehide' : 'pageshow']()
      else { g.document.hidden = hidden; g.document.visibilitychange() }
    }
    hide(true)
    g.advance(30000)
    hide(false)
    g.advance(249)
    assert.equal(g.state.points, 0)
    g.advance(1)
    assert.equal(g.state.points, 1)
  })
}

test('respawning retains upgrades and points while restarting clears both', () => {
  const g = box()
  g.state.levels.amount = 1
  g.run('gain(removePixels(10000)); respawn()')
  assert.equal(g.run('count'), 10000)
  assert.equal(g.state.points, 10000)
  assert.equal(g.state.levels.amount, 1)
  assert.equal(g.state.boxes, 1)
  g.run('startOver()')
  assert.equal(g.state.points, 0)
  assert.equal(g.state.levels.amount, 0)
  assert.equal(g.state.boxes, 0)
})

test('invalid JSON starts a playable box', () => {
  const g = box({ storage: new Map([['blackbox-save-v1', '{']]) })
  g.node('box').click()
  assert.equal(g.state.points, 1)
  assert.equal(g.run('count'), 9999)
})

for (const ended of [true, false]) {
  test('purchase directs focus to ' + (ended ? 'respawn' : 'the box') + ' with a temporary description', () => {
    const g = box()
    if (ended) g.run('removePixels(9990); gain(removePixels(10))')
    else g.run('gain(10); render()')
    const upgrade = g.node('ups').children[0]
    upgrade.focus()
    upgrade.onclick()
    const target = g.node(ended ? 'respawn' : 'box')
    assert.equal(g.document.activeElement, target)
    assert.equal(target.getAttribute('aria-describedby'), ended ? 'receipt' : 'receipt left')
    assert.match(g.node('receipt').textContent, /level 1. 0 points remaining/)
    g.node('reset').focus()
    assert.equal(target.getAttribute('aria-describedby'), ended ? undefined : 'left')
  })
}

test('restart on a cleared box requires explicit confirmation', () => {
  const g = box()
  g.run('gain(removePixels(10000))')
  const restart = g.node('restart')
  restart.click()
  assert.equal(restart.innerHTML, 'Wipe progress?')
  assert.equal(g.state.boxes, 1)
  restart.click()
  assert.equal(g.state.boxes, 0)
})

test('the end buttons stay off until tapping has stopped for a second', () => {
  const g = box()
  const off = () => [g.node('respawn').disabled, g.node('restart').disabled]
  g.node('box').focus()
  g.run('gain(removePixels(10000))')
  assert.deepEqual(off(), [true, true])
  g.advance(900)
  g.node('again').pointerdown()
  g.advance(999)
  assert.deepEqual(off(), [true, true])
  g.advance(1)
  assert.deepEqual(off(), [false, false])
  assert.equal(g.document.activeElement, g.node('respawn'))
  // A tap once they are on is a real choice and must not turn them off again.
  g.node('again').pointerdown()
  assert.deepEqual(off(), [false, false])
})

test('the end buttons never take focus from another control or after a reset', () => {
  const g = box()
  g.run('gain(removePixels(10000))')
  g.node('theme').focus()
  g.advance(1000)
  assert.equal(g.document.activeElement, g.node('theme'))
  g.run('respawn(); gain(removePixels(10000)); startOver()')
  g.advance(1000)
  assert.equal(g.document.activeElement, g.node('box'))
})

test('maximum speed renders as capped and a legacy save can omit the mask', () => {
  const storage = new Map([['blackbox-save-v1', JSON.stringify({ state: { points: 42, levels: { speed: 20 } } })]])
  const g = box({ storage })
  assert.equal(g.node('ups').children[1].disabled, true)
  assert.equal(g.run('count'), 10000)
  assert.equal(g.state.points, 42)
})
