import test from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import { resolve } from 'node:path'
import { parseFragment } from 'parse5'
import { pages, counters } from './pages.mjs'

async function play(storage = new Map()) {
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
  let tick
  const filename = resolve('taking-shape.html')
  await runInNewContext(pages.get(filename) + '\nready', {
    Math: Object.assign(Object.create(Math), { random: () => 0.42 }),
    __coverage__: counters, Blob, Response, DecompressionStream, atob,
    document: { getElementById: node, createElement: element, querySelector: node },
    window: { scrollTo() {} },
    setInterval(fn) { tick = fn }, clearInterval() { tick = undefined },
    localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) }
  }, { filename })
  assert.equal(tick, undefined)
  assert.equal(node('art').svg, undefined)
  node('play').onclick()
  assert.equal(node('play').hidden, true)
  assert.equal(node('game').hidden, false)
  return { node, step: () => tick?.(), running: () => !!tick }
}

test('Taking Shape: full deck, locked answers, results and best score', async () => {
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

test('Taking Shape: 5,000 points are achievable with storage blocked', async () => {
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
