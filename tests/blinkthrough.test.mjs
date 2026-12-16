import test from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import { resolve } from 'node:path'
import { pages, counters } from './pages.mjs'

function runner(blocked = false, saved = '0', visit = {}) {
  const elements = {}
  const noop = () => {}
  const context = new Proxy(
    {
      fillRect(x, y, width) {
        if (this.fillStyle === '#101620') elements.near = false
        // Read the rendered obstacle edges, looking one 50 ms frame ahead.
        if (this.fillStyle === '#bc6259' && x + width > 152 && x <= 176 + 27.1) elements.near = true
      },
    },
    { get: (obj, key) => obj[key] ?? noop },
  )
  function target() {
    return {
      addEventListener(type, fn) {
        this[type] = fn
      },
      setAttribute: noop,
      focus: noop,
      setPointerCapture: noop,
      getContext: () => context,
      getBoundingClientRect: () => ({ width: 800, height: 320 }),
    }
  }
  const document = { ...target(), getElementById: (id) => (elements[id] ??= target()) }
  const window = {
    ...target(),
    matchMedia: () => ({ matches: blocked }),
    devicePixelRatio: blocked ? 0 : 2,
  }
  if (blocked)
    window.ResizeObserver = class {
      observe() {}
    }
  let now = 0,
    frame,
    timer
  const storage = new Map()
  function access() {
    if (blocked) throw Error('blocked')
    return storage
  }
  if (visit.window) visit.window.top = window
  const math = Object.create(Math)
  math.random = () => 0.1
  runInNewContext(pages.get(resolve('blinkthrough.html')), {
    location: {}, ...visit, document,
    window: Object.assign(window, visit.window),
    ResizeObserver: window.ResizeObserver,
    Math: math,
    __coverage__: counters,
    performance: { now: () => now },
    setTimeout: (fn) => {
      timer = fn
    },
    clearTimeout: noop,
    requestAnimationFrame: (fn) => {
      frame = fn
    },
    cancelAnimationFrame: noop,
    localStorage: {
      getItem: (key) => access().get(key) ?? saved,
      setItem: (k, v) => access().set(k, v),
    },
  })
  const e = elements
  const event = {
    button: 0,
    pointerId: 1,
    currentTarget: e.field,
    preventDefault: noop,
    target: e.field,
    detail: 0,
  }
  return {
    e,
    window,
    document,
    storage,
    event,
    key: (code, extra = {}) => window.keydown({ ...event, code, ...extra }),
    tick(n) {
      for (let i = 0; i < n; i++) frame((now += 50))
    },
    unlock() {
      now += 1000
      timer()
    },
  }
}

test('collision, best score and restart cooldown', () => {
  for (const blocked of [true, false]) {
    const { e, key, tick, unlock, event, storage } = runner(blocked)
    e.action.pointerdown()
    e.action.click(event)
    tick(30)
    assert.equal(e.heading.textContent, 'New best!')
    if (!blocked) assert.equal(storage.get('blinkthrough-best-v2'), e.best.textContent)
    key('Space')
    key('ArrowUp')
    key('KeyR')
    key('KeyR', { repeat: true })
    e.field.pointerdown(event)
    e.hold.click(event)
    assert.equal(e.action.disabled, true)
    unlock()
    key('Space', { target: e.action })
    e.action.click({ detail: 1 })
    assert.equal(e.overlay.hidden, false)
    e.action.pointerdown()
    e.action.pointercancel()
    e.action.pointerdown()
    e.action.click({ detail: 1 })
    assert.equal(e.overlay.hidden, true)
    key('Space')
    tick(30)
    assert.match(e.message.textContent, /Energy depleted/)
    unlock()
    key('KeyR')
    assert.equal(e.overlay.hidden, true)
  }
})

test('keyboard, pointer capture, pause, perfect timing and recharge', () => {
  const { e, key, tick, event, window: w, document: d } = runner()
  key('Space', { target: e.action })
  key('Space', { target: e.pause })
  key('Space', { target: { tagName: 'A' } })
  key('Space')
  w.resize()
  key('KeyP', { repeat: true })
  key('KeyP')
  key('Escape')
  e.pause.click()
  e.pause.click()
  w.blur()
  w.blur()
  e.action.click(event)
  d.visibilitychange()
  d.hidden = true
  d.visibilitychange()
  assert.equal(e.heading.textContent, 'Paused')
  e.hold.click(event)
  tick(28)
  key('ArrowUp')
  key('Space')
  key('Space', { repeat: true })
  tick(7)
  assert.equal(e.perfect.textContent, '1')
  w.keyup({ ...event, code: 'ArrowUp' })
  tick(10)
  assert.equal(e.energy.value, 100)
  e.field.pointerdown(event)
  e.field.pointerdown(event)
  w.keyup({ ...event, code: 'Space' })
  e.field.pointerup({ ...event, pointerId: 2 })
  e.field.pointercancel(event)
  e.field.pointerdown({ ...event, button: 2 })
  e.pause.click()
  e.field.pointerdown(event)
  w.keyup({ ...event, code: 'KeyP' })
  key('KeyZ')
  assert.equal(e.overlay.hidden, true)
})

test('timed passes survive doubles and triples into endless play', () => {
  const { e, key, tick, event, window: w } = runner()
  key('Escape')
  key('Space')
  for (let i = 0; i < 2150; i++) {
    if (e.near) key('Space')
    else w.keyup({ ...event, code: 'Space' })
    tick(1)
    assert.ok(e.overlay.hidden, e.message.textContent)
  }
  assert.equal(e.level.textContent, '8')
  assert.equal(e['level-next'].textContent, 'Max level')
  assert.ok(Number(e.perfect.textContent) > 50)
})

test('invalid records, paused frames and early passes give no bonus', () => {
  const { e, key, tick } = runner(false, 'invalid')
  assert.equal(e.best.textContent, '0')
  key('Space')
  tick(20)
  key('KeyP')
  const score = e.score.textContent
  tick(1)
  assert.equal(e.score.textContent, score)
  key('KeyP')
  key('Space')
  tick(15)
  assert.equal(e.perfect.textContent, '0')
  assert.equal(e.overlay.hidden, true)
})

import { checkCounter } from './analytics.mjs'
test('Blinkthrough counts only eligible visits', () => {
  checkCounter(visit => runner(false, '0', visit), '/blinkthrough.html')
})
