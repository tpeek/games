import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'parse5'

function* scripts(node) {
  if (node.tagName === 'script') yield node
  for (const child of node.childNodes ?? []) yield* scripts(child)
}

// Preserve source locations so the report highlights the original HTML.
export const pages = new Map()
export const counters = {}
for (const file of readdirSync('.').filter(name => name.endsWith('.html'))) {
  const html = readFileSync(file, 'utf8')
  const document = parse(html, { sourceCodeLocationInfo: true })
  let source = ''
  for (const script of scripts(document)) {
    if (script.attrs.length) throw new Error('Review script attributes for coverage in ' + file)
    const { startTag, endTag } = script.sourceCodeLocation
    const padding = html.slice(source.length, startTag.endOffset).replace(/[^\r\n]/g, ' ')
    source += padding + html.slice(startTag.endOffset, endTag.startOffset)
  }
  if (source) pages.set(join(process.cwd(), file), source)
}
