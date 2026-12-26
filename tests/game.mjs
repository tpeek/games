import { resolve } from 'node:path'
import { createContext, runInContext } from 'node:vm'
import { pages, counters } from './pages.mjs'

const noop = () => {}
export function game(file, { storage = new Map(), now = 0, random = 0.5, visit = {} } = {}) {
  const nodes = new Map()
  const timers = new Map()
  let loaded = false

  function element(id) {
    const attributes = new Map()
    const pixels = []
    let html = ''
    return {
      id, value: '', pixels, children: [], dataset: {}, style: { setProperty: noop }, classList: { toggle: noop },
      firstChild: { dataset: {}, style: {}, getContext: () => ({ clearRect: noop, drawImage: noop }) },
      lastChild: {},
      get firstElementChild() { return this.children[0] },
      get innerHTML() { return html },
      set innerHTML(value) { html = value; this.children.length = 0 },
      appendChild(child) { this.children.push(child) },
      querySelector: () => ({}),
      setAttribute: (k, v) => attributes.set(k, v),
      toggleAttribute: (k, enabled) => enabled ? attributes.set(k, '') : attributes.delete(k),
      getAttribute: k => attributes.get(k),
      removeAttribute: k => attributes.delete(k),
      addEventListener(event, handler) { this[event] = handler },
      focus() {
        if (document.activeElement === this) return
        document.activeElement?.blur?.()
        document.activeElement = this
      },
      toDataURL: () => '',
      getContext: () => ({
        fillRect: (x, y) => pixels.push([x, y]), putImageData: noop,
        createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) })
      })
    }
  }

  const node = id => {
    if (!nodes.has(id)) nodes.set(id, element(id))
    return nodes.get(id)
  }
  const document = {
    ...element(), createElement: () => element(), documentElement: element(),
    getElementById: id => id === 'theme' && !loaded ? null : node(id),
    querySelector: selector => node(selector.slice(1))
  }
  const media = { ...element(), matches: false }
  const clock = { now: () => now }
  const context = createContext({
    location: {}, ...visit, document, window: Object.assign(element(), visit.window), performance: clock, Date: clock,
    __coverage__: counters, matchMedia: () => media,
    Math: Object.assign(Object.create(Math), { random: () => random }),
    localStorage: { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v) },
    setInterval: noop, requestAnimationFrame: noop,
    setTimeout(fn, delay) { timers.set(fn, now + delay); return fn },
    clearTimeout: fn => timers.delete(fn)
  })
  if (file === 'index') node('status').children.push(element(), element())
  if (visit.window) context.window.top = context.window
  const filename = resolve(file + '.html')
  runInContext(pages.get(filename), context, { filename })
  loaded = true
  document.DOMContentLoaded()
  return {
    get state() { return runInContext('state', context) },
    storage, document, window: context.window, media, node,
    run: expression => runInContext(expression, context),
    advance(ms) {
      now += ms
      for (const [fn, due] of timers) {
        if (due <= now) { timers.delete(fn); fn() }
      }
      context.loop?.(now)
    }
  }
}
