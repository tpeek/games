import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createContext, runInContext } from 'node:vm'
import { parse, parseFragment } from 'parse5'
import { pages, counters } from './pages.mjs'

// A small DOM built from the real page, for games that render their own HTML.

function matcher(selector) {
  const tests = []
  const rest = selector.trim().replace(/\[([\w-]+)(\$?=)?"?([^"\]]*)"?\]/g, (_, key, op, value) => {
    tests.push(el => key in el.attrs && (!op || (op === '=' ? el.attrs[key] === value : el.attrs[key].endsWith(value))))
    return ''
  })
  for (const [, kind, name] of rest.matchAll(/([.#]?)([\w-]+)/g)) {
    tests.push(el => kind === '.' ? el.className.split(' ').includes(name) : kind ? el.id === name : el.tag === name)
  }
  return el => tests.every(ok => ok(el))
}
const matches = (el, list) => list.split(',').some(one => {
  const parts = one.trim().split(/\s+/)
  if (!matcher(parts.pop())(el)) return false
  for (let up = el.parent; parts.length && up; up = up.parent) if (matcher(parts.at(-1))(up)) parts.pop()
  return !parts.length
})

export class Target {
  handlers = {}
  addEventListener(type, fn) { (this.handlers[type] ??= []).push(fn) }
  removeEventListener(type, fn) { this.handlers[type] = (this.handlers[type] ?? []).filter(x => x !== fn) }
  emit(type, event = {}) {
    const e = { target: this, preventDefault() { e.prevented = true }, stopPropagation() { e.stopped = true }, ...event }
    for (let el = this; el && !e.stopped; el = el.parent) {
      el['on' + type]?.(e)
      for (const fn of [...el.handlers[type] ?? []]) fn(e)
    }
    return e
  }
}

export function load(file, { storage = new Map(), narrow = false, calm = false, coarse = false, webgl = false, blocked = false, random = Math.random, visit = {}, extra = {} } = {}) {
  const blank = () => {}
  const paint = new Proxy({}, { get: (o, key) => key in o ? o[key] : key === 'measureText' ? () => ({ width: 30 }) : () => ({ addColorStop: blank }), set: (o, key, v) => (o[key] = v, true) })
  // Every WebGL call succeeds and returns an object. Constants return their own names.
  const gl = webgl && new Proxy({}, { get: (o, key) => key in o ? o[key] : /^[A-Z]/.test(key) ? key : () => key === 'getProgramParameter' ? true : {}, set: (o, key, v) => (o[key] = v, true) })
  class Element extends Target {
    children = []; parent = null; text = ''; hidden = false; disabled = false; scrollLeft = 0; scrollWidth = 2000; clientWidth = 400; open = false
    constructor(tag = 'div', attrs = {}) {
      super()
      Object.assign(this, { tag, attrs, value: attrs.value ?? '', id: attrs.id ?? '', name: attrs.name ?? '' })
      this.className = attrs.class ?? ''; this.hidden = 'hidden' in attrs; this.disabled = 'disabled' in attrs
      this.style = { setProperty: blank }
      this.dataset = new Proxy({}, {
        get: (_, key) => attrs['data-' + key], has: (_, key) => 'data-' + key in attrs, set: (_, key, v) => (attrs['data-' + key] = String(v), true)
      })
    }
    get textContent() { return this.text + this.children.map(c => c.textContent).join('') }
    set textContent(v) { this.children = []; this.text = String(v) }
    get innerHTML() { return this.html ?? '' }
    set innerHTML(v) { this.html = v; this.text = ''; this.children = build(parseFragment(v).childNodes, this) }
    get firstChild() { return this.children[0] }
    get lastChild() { return this.children.at(-1) }
    *all() { for (const c of this.children) { yield c; yield* c.all() } }
    querySelectorAll(list) { return [...this.all()].filter(el => matches(el, list)) }
    querySelector(list) { return this.querySelectorAll(list)[0] ?? null }
    closest(list) { for (let el = this; el?.attrs; el = el.parent) if (matches(el, list)) return el; return null }
    contains(el) { for (; el; el = el.parent) if (el === this) return true; return false }
    append(el) { el.parent = this; this.children.push(el) }
    setAttribute(key, v) { this.attrs[key] = String(v) }
    getAttribute(key) { return this.attrs[key] }
    removeAttribute(key) { delete this.attrs[key] }
    toggleAttribute(key, on) { if (on) this.attrs[key] = ''; else delete this.attrs[key] }
    getContext(kind) { return kind === 'webgl2' ? gl || null : paint }
    getBoundingClientRect() { return { width: 1100, height: 420, left: 0, top: 0 } }
    focus() { document.activeElement = this }
    blur() { if (document.activeElement === this) document.activeElement = null }
    showModal() { this.open = true }
    close() { this.open = false }
    click() { if (!this.disabled) return this.emit('click') }
  }
  function build(nodes, parent) {
    return nodes.flatMap(node => {
      if (node.nodeName === '#text') { if (node.value.trim()) parent.text += node.value.trim(); return [] }
      if (!node.tagName || ['script', 'style'].includes(node.tagName)) return []
      const el = new Element(node.tagName, Object.fromEntries(node.attrs.map(a => [a.name, a.value])))
      el.parent = parent; el.children = build(node.childNodes, el)
      return [el]
    })
  }
  const window = new Target()
  const document = new Element('#document')
  document.parent = window
  document.children = build(parse(readFileSync(file + '.html', 'utf8')).childNodes.filter(n => n.tagName), document)
  document.documentElement = document.children[0]
  document.createElement = tag => new Element(tag)
  let ready = false
  document.getElementById = id => { if (id !== 'theme' || ready) for (const el of document.all()) if (el.id === id) return el; return null }

  let now = 0, id = 0
  const timers = new Map(), frames = new Map(), media = {}
  const every = (fn, ms, repeat) => { timers.set(++id, { fn, due: now + ms, ms, repeat }); return id }
  const guard = fn => (...args) => { if (blocked) throw new Error('Storage disabled'); return fn(...args) }
  const math = Object.assign(Object.create(Math), { random })
  const context = createContext({
    location: {}, ...visit, document, console, Math: math, Date: { now: () => now }, performance: { now: () => now }, CSS: { escape: x => x },
    __coverage__: counters, devicePixelRatio: 2, innerWidth: 1100,
    matchMedia: query => media[query] ??= Object.assign(new Target(), { matches: query.includes('max-width') ? narrow : query.includes('coarse') ? coarse : query.includes('motion') && calm }),
    localStorage: { getItem: guard(k => storage.get(k) ?? null), setItem: guard((k, v) => storage.set(k, v)), removeItem: guard(k => storage.delete(k)) },
    ResizeObserver: class { constructor(fn) { this.fn = fn } observe() { this.fn() } },
    setInterval: (fn, ms) => every(fn, ms, true), setTimeout: (fn, ms) => every(fn, ms), clearInterval: key => timers.delete(key),
    requestAnimationFrame: fn => { frames.set(++id, fn); return id }, cancelAnimationFrame: key => frames.delete(key),
    addEventListener: (...a) => window.addEventListener(...a), removeEventListener: (...a) => window.removeEventListener(...a), ...extra
  })
  context.window = Object.assign(window, visit.window)
  if (visit.window) window.top = window
  const filename = resolve(file + '.html')
  runInContext(pages.get(filename), context, { filename })
  ready = true
  document.emit('DOMContentLoaded')
  return {
    document, window, storage, media,
    $: key => document.getElementById(key),
    find: list => document.querySelector(list),
    run: code => runInContext(code, context),
    // Move time forward one 50 ms frame at a time.
    async advance(ms) {
      for (const end = now + ms; now < end;) {
        now += 50
        for (const [key, t] of [...timers]) if (t.due <= now) { if (t.repeat) t.due += t.ms; else timers.delete(key); t.fn() }
        const due = [...frames.values()]; frames.clear(); for (const fn of due) fn(now)
        await null
      }
    }
  }
}
