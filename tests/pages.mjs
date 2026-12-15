import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

// Keep HTML line numbers so coverage reports point to the original source.
export const pages = new Map()
export const counters = {}
for (const file of readdirSync('.').filter(name => name.endsWith('.html'))) {
  const html = readFileSync(file, 'utf8')
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  if (!scripts.length) continue
  const lines = html.split('\n').map(() => '')
  for (const match of scripts) {
    const [, attrs, body] = match
    if (attrs.trim()) throw new Error('Review script attributes for coverage in ' + file)
    const start = html.slice(0, match.index).split('\n').length - 1
    body.split('\n').forEach((line, i) => { lines[start + i] += line })
  }
  pages.set(join(process.cwd(), file), lines.join('\n'))
}
