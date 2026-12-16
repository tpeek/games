import test from 'node:test'
import assert from 'node:assert/strict'
import { game } from './game.mjs'

for (const file of ['index', 'black-box', 'harvest']) {
  test(file + ': themes follow system, manual override and storage changes', () => {
    const g = game(file)
    const toggle = g.node('theme')
    const dark = () => g.document.documentElement.getAttribute('data-dark') !== undefined
    assert.equal(dark(), false)
    toggle.onclick()
    assert.equal(dark(), true)
    assert.equal(g.storage.get('games-theme'), 'dark')
    toggle.onclick()
    g.media.matches = true
    g.media.change()
    assert.equal(dark(), true)
    toggle.onclick()
    assert.equal(dark(), false)
    assert.equal(g.storage.get('games-theme'), 'light')
    g.storage.set('games-theme', 'dark')
    g.window.storage({ key: 'unrelated' })
    assert.equal(dark(), false)
    g.window.storage({ key: 'games-theme' })
    assert.equal(dark(), true)
    g.storage.clear()
    g.window.storage({ key: null })
    assert.match(toggle.title, /system/)
  })

  test(file + ': blocked storage still permits local theme changes', () => {
    const block = () => { throw new Error('storage denied') }
    const g = game(file, { storage: { get: block, set: block } })
    g.node('theme').onclick()
    assert.match(g.node('theme').title, /Theme: dark/)
    g.window.beforeunload?.()
  })
}

test('both homepage previews draw within their canvas bounds', () => {
  const g = game('index')
  for (const [id, size] of [['box', 32], ['flower', 12]]) {
    const pixels = g.node(id).pixels
    assert.ok(pixels.length > 0 && pixels.length < size ** 2)
    assert.ok(pixels.every(([x, y]) => x >= 0 && y >= 0 && x < size && y < size))
  }
})

for (const [file, balance, initial] of [['black-box', 'points', 0], ['harvest', 'coins', 3]]) {
  test(file + ': reset expires after three seconds and double activation persists', () => {
    const g = game(file)
    g.state[balance] = 42
    const button = g.node('reset')
    button.click()
    g.advance(2999)
    assert.equal(button.dataset.armed, '1')
    g.advance(1)
    assert.equal(button.dataset.armed, undefined)
    assert.equal(g.state[balance], 42)
    button.click()
    button.click()
    assert.equal(g.state[balance], initial)
    assert.equal(game(file, { storage: g.storage }).state[balance], initial)
  })
}

import { checkCounter } from './analytics.mjs'
for (const file of ['index', 'black-box', 'harvest']) {
  test(file + ' counts only eligible visits', () => {
    checkCounter(visit => game(file, { visit }), file === 'index' ? '/' : '/' + file + '.html')
  })
}
