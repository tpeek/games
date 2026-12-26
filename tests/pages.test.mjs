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

test('game search matches names and descriptions and resets when cleared', () => {
  const g = game('index')
  const card = (title, description) => ({
    querySelector: selector => ({ textContent: selector === 'h2' ? title : description })
  })
  const cards = [card('Pixel Garden', 'Grow carrots'), card('Black Box', 'Erase pixels')]
  g.node('games').children.push(...cards)
  const search = g.node('search')
  function filter(value) {
    search.value = value
    search.input()
    return cards.map(item => item.hidden)
  }
  assert.deepEqual(filter('  GARDEN '), [false, true])
  assert.equal(g.node('results').textContent, '1 game')
  assert.deepEqual(filter('erase'), [true, false])
  assert.deepEqual(filter('zzz'), [true, true])
  assert.match(g.node('results').textContent, /No games found/)
  assert.deepEqual(filter(''), [false, false])
  assert.equal(g.node('results').textContent, '2 games')
})

test('both homepage previews draw within their canvas bounds', () => {
  const g = game('index')
  for (const [id, size] of [['box', 32], ['flower', 12]]) {
    const pixels = g.node(id).pixels
    assert.ok(pixels.length > 0 && pixels.length < size ** 2)
    assert.ok(pixels.every(([x, y]) => x >= 0 && y >= 0 && x < size && y < size))
  }
})

test('the homepage offers unfinished games on localhost only', async () => {
  const open = async (hostname, search) => {
    const asked = [], g = game('index', { visit: { location: { hostname, search }, fetch: async file => { asked.push(file); return { text: async () => 'cards' } } } })
    await new Promise(setImmediate)
    return { asked, shown: g.node('status').hidden === false, current: g.node('status').children.map(link => link.getAttribute('aria-current')), cards: g.node('games').innerHTML }
  }
  for (const host of ['localhost', '127.0.0.1', '[::1]']) {
    assert.deepEqual(await open(host, ''), { asked: [], shown: true, current: ['page', undefined], cards: '' })
    assert.deepEqual(await open(host, '?view=unfinished'), { asked: ['unfinished.html'], shown: true, current: [undefined, 'page'], cards: 'cards' })
  }
  for (const host of ['games.tylerpeek.com', 'localhost.example', '']) {
    assert.deepEqual(await open(host, '?view=unfinished'), { asked: [], shown: false, current: [undefined, undefined], cards: '' })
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
