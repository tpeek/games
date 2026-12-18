import test from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import { resolve } from 'node:path'
import { parseFragment } from 'parse5'
import { readFileSync } from 'node:fs'
import { pages, counters } from './pages.mjs'
import { drawings, unpack } from '../scripts/dinosaurs.mjs'

async function load(file, storage = new Map()) {
  const nodes = new Map()
  const node = id => nodes.get(id) || nodes.set(id, element()).get(id)
  function element() {
    return {
      children: [], classList: { add() {}, remove() {} },
      set innerHTML(value) {
        this.svg = value
        const svg = element()
        svg.children = parseFragment(value).childNodes[0].childNodes.filter(n => n.tagName).map(element)
        this.children = [svg]
      },
      get firstElementChild() { return this.children[0] },
      querySelector() { return this.firstElementChild },
      setAttribute(key, value) { this[key] = value },
      replaceChildren() { this.children = [] },
      append(child) { this.children.push(child) },
      addEventListener(event, handler) { this[event] = handler },
      focus() {}
    }
  }
  const events = {}
  const addEventListener = (type, fn) => { events[type] = fn }
  const media = { matches: false, addEventListener }
  const root = { toggleAttribute(key, enabled) { this[key] = enabled } }
  let loaded = false
  let tick
  const filename = resolve(file)
  await runInNewContext(pages.get(filename) + '\nready', {
    Math: Object.assign(Object.create(Math), { random: () => 0.42 }),
    __coverage__: counters, Blob, Response, DecompressionStream, atob,
    matchMedia: () => media,
    document: { addEventListener, documentElement: root, getElementById: id => !loaded && id === 'theme' ? null : node(id), createElement: element, querySelector: node },
    window: { addEventListener, scrollTo() {} },
    setInterval(fn) { tick = fn }, clearInterval() { tick = undefined },
    localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) }
  }, { filename })
  loaded = true
  events.DOMContentLoaded()
  assert.equal(tick, undefined)
  assert.equal(node('art').svg, undefined)
  node('play').onclick()
  assert.equal(node('play').hidden, true)
  assert.equal(node('game').hidden, false)
  return { node, media, events, dark: () => root['data-dark'], step: () => tick?.(), running: () => !!tick }
}

for (const [title, file] of [['Taking Shape', 'taking-shape.html'], ['Taking Shape: Dinosaurs', 'taking-shape-dinosaurs.html']]) {
  const play = storage => load(file, storage)

  test(title + ': full deck, locked answers, results and best score', async () => {
    const storage = new Map()
    const { node, step, running } = await play(storage)
    const names = new Set()
    node('pause').onclick()
    assert.equal(running(), false)
    node('pause').onclick()
    node('speed').onchange()
    step()
    const points = node('points').textContent
    node('redraw').onclick()
    assert.equal(node('points').textContent, points)
    for (let i = 0; i < 50; i++) {
      for (let j = 0; j < 100 && running(); j++) step()
      assert.equal(node('points').textContent, '20 points available')
      const buttons = node('answers').children
      assert.equal(new Set(buttons.map(x => x.textContent)).size, 4)
      buttons[0].click()
      buttons[1].click()
      node('pause').onclick()
      node('redraw').onclick()
      assert.ok(buttons.every(x => x.disabled))
      names.add(node('art')['aria-label'])
      node('next').onclick()
    }
    assert.equal(names.size, 50)
    assert.equal(node('gallery').children.length, 50)
    node('again').onclick()
    assert.equal(node('score').textContent, 0)
    assert.equal((await play(storage)).node('best').textContent, node('best').textContent)
  })

  test(title + ': 5,000 points are achievable with storage blocked', async () => {
    const { node } = await play(null)
    // Read the answers from the embedded deck using a separate completed run.
    const key = new Map()
    const ref = (await play()).node
    for (let i = 0; i < 50; i++) {
      ref('answers').children[0].click()
      key.set(ref('art').svg, ref('art')['aria-label'])
      ref('next').onclick()
    }
    for (let i = 0; i < 50; i++) {
      node('answers').children.find(x => x.textContent === key.get(node('art').svg)).click()
      node('next').onclick()
    }
    assert.equal(node('score').textContent, 5000)
    assert.equal(node('accuracy').textContent, '100%')
  })

  test(title + ' follows the system unless Games has a saved theme', async () => {
    const storage = new Map([['games-theme', 'dark']])
    const game = await play(storage)
    assert.equal(game.dark(), true)
    game.events.storage({ key: 'unrelated' })
    game.events.pageshow()
    storage.set('games-theme', 'light')
    game.media.matches = true
    game.events.storage({ key: 'games-theme' })
    assert.equal(game.dark(), false)
    storage.delete('games-theme')
    game.events.storage({ key: null })
    assert.equal(game.dark(), true)
    const blocked = await play(null)
    blocked.media.matches = true
    blocked.events.change()
    assert.equal(blocked.dark(), true)
    blocked.node('theme').onclick()
    assert.equal(blocked.dark(), false)
    game.node('theme').onclick()
    assert.equal(storage.get('games-theme'), 'light')
    game.node('theme').onclick()
    game.media.matches = false
    game.events.change()
    game.node('theme').onclick()
    assert.equal(storage.get('games-theme'), 'dark')
  })
}

test('Taking Shape editions keep separate best scores', async () => {
  const storage = new Map()
  for (const file of ['taking-shape.html', 'taking-shape-dinosaurs.html']) {
    const { node } = await load(file, storage)
    assert.equal(node('best').textContent, 'Personal best: 0')
    for (let i = 0; i < 49; i++) {
      node('answers').children[i % 4].click()
      node('next').onclick()
    }
    assert.ok(node('score').textContent > 0)
  }
  assert.equal(storage.size, 2)
})

test('the dinosaur page matches art/dinosaurs.txt', () => {
  const { deck } = unpack(readFileSync('taking-shape-dinosaurs.html', 'utf8'))
  const art = drawings()
  assert.deepEqual(deck.map(d => d.name), art.map(d => d.name))
  for (const [i, { name, family, svg }] of art.entries()) {
    assert.ok(deck[i].svg === svg && deck[i].family === family, name + ' is out of date. Run npm run dinosaurs')
  }
})
