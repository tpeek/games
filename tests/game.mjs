import { readFileSync } from 'node:fs'
import { createContext, runInContext } from 'node:vm'

// Load the actual self-contained game. Browser tests cover rendering and focus.
const noop = () => {}
function element() {
  const attributes = new Map()
  return {
    children: [], dataset: {}, style: { setProperty: noop }, classList: { toggle: noop },
    firstChild: { dataset: {}, style: {}, getContext: () => ({ clearRect: noop, drawImage: noop }) },
    lastChild: {},
    set innerHTML(value) { this.children.length = 0 },
    appendChild(child) { this.children.push(child) },
    querySelector: () => ({}),
    setAttribute: (k, v) => attributes.set(k, v),
    getAttribute: k => attributes.get(k),
    removeAttribute: k => attributes.delete(k),
    addEventListener(event, handler) { this[event] = handler },
    focus: noop, toDataURL: () => '',
    getContext: () => ({
      fillRect: noop, putImageData: noop,
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) })
    })
  }
}

export function game(file, { storage = new Map(), now = 0, random = 0.5 } = {}) {
  const html = readFileSync(new URL('../' + file + '.html', import.meta.url), 'utf8')
  const source = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map(match => match[1]).find(code => code.includes('const newState'))
  if (!source) throw new Error('Game script missing in ' + file)
  const nodes = new Map()
  const document = {
    ...element(), createElement: element,
    getElementById(id) {
      if (!nodes.has(id)) nodes.set(id, element())
      return nodes.get(id)
    }
  }
  const clock = { now: () => now }
  const context = createContext({
    document, window: element(), performance: clock, Date: clock,
    Math: Object.assign(Object.create(Math), { random: () => random }),
    localStorage: { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v) },
    setInterval: noop, requestAnimationFrame: noop
  })
  runInContext(source, context, { filename: file + '.html' })
  return {
    get state() { return runInContext('state', context) },
    storage, document, window: context.window,
    node: document.getElementById,
    run: expression => runInContext(expression, context),
    advance(ms) { now += ms; context.loop?.(now) }
  }
}
