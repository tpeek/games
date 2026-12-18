import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { parse } from 'parse5'

const base = 'https://games.tylerpeek.com/'
const files = readdirSync('.').filter(file => file.endsWith('.html'))
const canonical = file => file === 'index.html' ? base : base + file

function* elements(node) {
  if (node.tagName) yield node
  for (const child of node.childNodes ?? []) yield* elements(child)
}

test('sitemap lists each canonical page exactly once', () => {
  const xml = readFileSync('sitemap.xml', 'utf8')
  const urls = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g), match => match[1])
  assert.deepEqual(urls.sort(), files.map(canonical).sort())
})

test('search and social metadata match the published pages and preview files', () => {
  const titles = new Set()
  const descriptions = new Set()
  for (const file of files) {
    const nodes = [...elements(parse(readFileSync(file, 'utf8')))]
    const attrs = node => Object.fromEntries(node.attrs.map(a => [a.name, a.value]))
    function one(tag, matches = () => true) {
      const found = nodes.filter(node => node.tagName === tag && matches(attrs(node)))
      assert.equal(found.length, 1, file + ' expected one ' + tag)
      return found[0]
    }
    function meta(key) {
      const value = attrs(one('meta', a => a.name === key || a.property === key)).content
      assert.ok(value?.trim(), file + ' missing ' + key)
      return value
    }
    const title = one('title').childNodes[0].value
    assert.ok(title.includes(one('h1').childNodes[0].value))
    titles.add(title)
    descriptions.add(meta('description'))
    assert.equal(attrs(one('link', a => a.rel === 'canonical')).href, canonical(file))
    assert.equal(meta('og:url'), canonical(file))
    for (const prefix of ['og', 'twitter']) {
      assert.equal(meta(prefix + ':title'), title)
      assert.equal(meta(prefix + ':description'), meta('description'))
      assert.equal(meta(prefix + ':image:alt'), meta('og:image:alt'))
      assert.equal(meta(prefix + ':image'), base + 'previews/' + file.replace('.html', '.png'))
    }
    const png = readFileSync(meta('og:image').slice(base.length))
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a')
    assert.equal(png.readUInt32BE(16), Number(meta('og:image:width')))
    assert.equal(png.readUInt32BE(20), Number(meta('og:image:height')))
  }
  assert.equal(titles.size, files.length)
  assert.equal(descriptions.size, files.length)
})

test('the homepage footer links to projects, GitHub and Ko-fi', () => {
  const nodes = [...elements(parse(readFileSync('index.html', 'utf8')))]
  const footer = nodes.find(node => node.tagName === 'footer')
  const links = [...elements(footer)].filter(node => node.tagName === 'a')
  assert.deepEqual(links.map(link => [link.childNodes[0].value, link.attrs.find(a => a.name === 'href').value]), [
    ['Other projects', 'https://tylerpeek.com/projects/'],
    ['GitHub', 'https://github.com/tpeek/games'],
    ['☕', 'https://ko-fi.com/tpeek'],
  ])
  for (const name of ['aria-label', 'title']) {
    assert.equal(links[2].attrs.find(attr => attr.name === name)?.value, 'Buy me a coffee')
  }
})
