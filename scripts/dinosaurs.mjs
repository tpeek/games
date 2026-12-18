// Draws art/dinosaurs.txt and packs the finished SVGs into taking-shape-dinosaurs.html.
// Run "npm run dinosaurs" after editing the drawings. Nothing here runs in the browser.
import { readFileSync, writeFileSync } from 'node:fs'
import { deflateSync, inflateSync } from 'node:zlib'
import { pathToFileURL } from 'node:url'

const artFile = new URL('../art/dinosaurs.txt', import.meta.url)
const pageFile = new URL('../taking-shape-dinosaurs.html', import.meta.url)

// Each dinosaur starts with "name;family;sky sun ground", plus ";flip" to face left.
// The lines below it paint from back to front. Colors are three-digit hex.
//   abc x y x y ...            polygon
//   r top side belly x y w ... body, from tail to head (w is half the thickness)
//   c front back fingers x y w ...  arm with a clawed hand
//   l front back x y w ...     column leg with toenails; b draws a clawed bird foot, a an arm or plain limb
//   m color depth t ...        stripes on the last r, l, b or a; t counts its points
//   k color height width lean t ...  spikes along its back; d draws plates
//   h x y scale angle          move, scale and turn the polygons and eyes that follow
//   e x y radius iris          eye
//   f color x y size           fern
// Families, which supply the wrong answers: 0 large predators, 1 small and feathered,
// 2 long-necked, 3 horned, 4 armored, 5 duck-billed and dome-headed.
function draw(text) {
  const [title, ...lines] = text.trim().split('\n')
  const [name, family, colors, flip] = title.split(';')
  const [sky, sun, ground] = colors.split(' ')
  const pieces = []
  let move = [0, 0, 1, 0], spine = []
  const place = ([x, y]) => (flip ? 320 - x : x).toFixed() + ' ' + y.toFixed()
  const shade = (color, by) => '#' + [...color].map(c =>
    Math.max(0, Math.min(255, parseInt(c + c, 16) + by)).toString(16).padStart(2, '0')).join('')
  const path = (points, color, by = 0) => {
    const fill = shade(color, by)
    return '<path d="M' + points.map(place).join(' ') + 'Z" fill="' + fill + '" stroke="' + fill + '" stroke-width=".7"/>'
  }
  const add = (...args) => pieces.push(path(...args))
  const local = (x, y) => {
    const [dx, dy, size, angle] = move, r = angle * Math.PI / 180
    return [dx + size * (x * Math.cos(r) - y * Math.sin(r)), dy + size * (x * Math.sin(r) + y * Math.cos(r))]
  }
  // A point beside the spine: side 1 is the back, -1 the belly, out adds pixels.
  const edge = (t, side, out = 0, along = 0) => {
    const i = Math.max(0, Math.min(spine.length - 2, Math.floor(t))), u = t - i
    const [a, b] = [spine[i], spine[i + 1]]
    const mix = k => a[k] + (b[k] - a[k]) * u
    const reach = mix(2) * side + out
    return [mix(0) + mix(3) * reach + mix(4) * along, mix(1) - mix(4) * reach + mix(3) * along]
  }
  const body = numbers => {
    spine = []
    for (let i = 0; i < numbers.length; i += 3) spine.push(numbers.slice(i, i + 3))
    spine.forEach((p, i) => {
      const a = spine[Math.max(0, i - 1)], b = spine[Math.min(spine.length - 1, i + 1)]
      const size = Math.hypot(b[0] - a[0], b[1] - a[1])
      p.push((b[1] - a[1]) / size, (b[0] - a[0]) / size)
    })
  }
  const band = (from, to, top, bottom) => {
    const points = []
    for (let i = from; i <= to; i++) points.push(edge(i, top(i)))
    for (let i = to; i >= from; i--) points.push(edge(i, bottom(i)))
    return points
  }
  const step = (t, width) => {
    const i = Math.min(spine.length - 2, Math.floor(t))
    return width / Math.hypot(spine[i + 1][0] - spine[i][0], spine[i + 1][1] - spine[i][1])
  }
  const limb = (front, back, numbers, kind) => {
    body(numbers)
    const last = spine.length - 1
    add(band(0, last, () => 1, () => -1), front)
    add(band(0, last, i => i % 2 ? 0.1 : -0.3, () => -1), back)
    const [x, y, w] = spine[last]
    if (kind === 'l') {
      add([[x - w, y - 3], [x + w, y - 3], [x + w * 1.25, y + 7], [x - w * 1.1, y + 7]], front, -12)
      add([0.1, 0.5, 0.9].flatMap(k => [[x + w * k, y + 7], [x + w * (k + 0.15), y + 1], [x + w * (k + 0.33), y + 7]]), 'edb')
    }
    if (kind === 'b') {
      const n = Math.max(12, spine[0][2] * 1.25)
      add([[x - w, y - 4], [x + w, y - 5], [x + n, y + 4], [x + n * 1.2, y + 9], [x + n * 0.5, y + 7],
        [x + n * 0.6, y + 13], [x, y + 8], [x - n * 0.5, y + 8]], front, -8)
      add([[x + n * 0.95, y + 4], [x + n * 1.5, y + 11], [x + n * 0.95, y + 9], [x + n * 0.4, y + 8],
        [x + n * 0.8, y + 16], [x + n * 0.3, y + 11]], '333')
    }
  }
  for (const line of lines) {
    const [op, ...rest] = line.trim().split(/\s+/)
    const numbers = rest.map(Number)
    if (op === 'r') {
      const [top, side, belly] = rest
      body(numbers.slice(3))
      for (let i = 0; i < spine.length - 1; i += 2) {
        const end = Math.min(spine.length - 1, i + 2), by = i % 4 ? 7 : -5
        add(band(i, end, () => 1, () => -1), side, by)
        add(band(i, end, () => 1, j => j % 2 ? 0.05 : 0.5), top, by)
        add(band(i, end, j => j % 2 ? -0.3 : -0.65, () => -1), belly, by)
      }
    } else if (op === 'l' || op === 'b' || op === 'a') limb(rest[0], rest[1], numbers.slice(2), op)
    else if (op === 'c') {
      // An arm with a palm and separate clawed fingers.
      limb(rest[0], rest[1], numbers.slice(3), 'a')
      const [x, y, w, nx, ny] = spine[spine.length - 1], size = Math.max(w * 1.5, 4.5), count = numbers[2]
      const go = (along, side) => [x + ny * along + nx * side, y + nx * along - ny * side]
      let hand = path([go(-1, w), go(size, size * 0.85), go(size * 1.2, 0), go(size, -size * 0.85), go(-1, -w)], rest[0], -6), claws = ''
      for (let i = 0; i < count; i++) {
        const s = count > 1 ? i / (count - 1) * 2 - 1 : 0, r = s * 0.62
        const tip = (far, off) => go(size * 0.8 + Math.cos(r) * far - Math.sin(r) * off, s * size * 0.6 + Math.sin(r) * far + Math.cos(r) * off)
        hand += path([tip(-1, 1.7), tip(size * 1.3, 1.5), tip(size * 1.3, -1.5), tip(-1, -1.7)], rest[0], i % 2 ? -16 : -6)
        claws += path([tip(size * 1.2, 1.7), tip(size * 2.3, -1.6), tip(size * 1.2, -1.7)], '333')
      }
      pieces.push('<g>' + hand + claws + '</g>')
    }
    else if (op === 'm') {
      pieces.push('<g>' + numbers.slice(2).map(t => {
        const n = step(t, 5)
        return path([edge(t - n, 1), edge(t + n, 1), edge(t + n * 0.4, numbers[1])], rest[0])
      }).join('') + '</g>')
    } else if (op === 'k') {
      const [, height, width, lean, ...at] = numbers
      pieces.push('<g>' + at.map(t => {
        const n = step(t, width)
        return path([edge(t - n, 0.85), edge(t, 1, height, -lean), edge(t + n, 0.85)], rest[0])
      }).join('') + '</g>')
    } else if (op === 'd') {
      const [, height, width, lean, ...at] = numbers
      for (const t of at) {
        const n = step(t, width), tip = edge(t, 1, height, -lean), front = edge(t + n, 1, height * 0.45, -lean / 2)
        pieces.push('<g>' + path([edge(t - n * 0.5, 0.8), edge(t - n, 1, height * 0.45, -lean / 2), tip, front, edge(t + n * 0.5, 0.8)], rest[0]) +
          path([tip, front, edge(t + n * 0.5, 0.8), edge(t, 0.8)], rest[0], 28) + '</g>')
      }
    } else if (op === 'h') move = numbers
    else if (op === 'e') {
      const [x, y] = place(local(numbers[0], numbers[1])).split(' '), r = numbers[2]
      const dot = (size, fill, off = 0) => '<circle cx="' + (+x + off) + '" cy="' + (y - off) + '" r="' + size.toFixed(1) + '" fill="' + fill + '"/>'
      pieces.push('<g>' + dot(r, '#' + rest[3]) + dot(r * 0.62, '#1b2226') + dot(r * 0.24, '#fffdf0', Math.round(r * 0.3)) + '</g>')
    } else if (op === 'f') {
      const [, x, y, size] = numbers
      pieces.push('<g>' + [-75, -48, -22, 8, 34, 62].map((angle, i) => {
        const r = angle * Math.PI / 180, s = Math.sin(r) * size, c = Math.cos(r) * size
        return path([[x, y], [x + s * 0.5 - c * 0.12, y - c * 0.5 - s * 0.12], [x + s, y - c * 0.85], [x + s * 0.5 + c * 0.1, y - c * 0.45 + s * 0.1]], rest[0], i % 2 * 18)
      }).join('') + '</g>')
    } else {
      const points = []
      for (let i = 0; i < numbers.length; i += 2) points.push(local(numbers[i], numbers[i + 1]))
      add(points, op)
    }
  }
  return {
    name, family,
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 400"><rect width="320" height="400" fill="#' + sky +
      '"/><circle cx="160" cy="151" r="112" fill="#' + sun + '"/><path d="M0 322L320 287V400H0Z" fill="#' + ground + '"/>' +
      pieces.join('') + '<path d="M24 43H70M24 51H48M24 374H52" fill="none" stroke="#647f78" opacity=".6"/></svg>'
  }
}

// Expand short colors and drop shapes that fall outside the 320 x 400 picture.
function finish(svg) {
  return svg
    .replace(/#([0-9a-f])([0-9a-f])([0-9a-f])(?![0-9a-f])/g, '#$1$1$2$2$3$3')
    .replace(/<path d="M([-\d ]+)Z"[^>]*>/g, (shape, points) => {
      const numbers = points.split(' ').map(Number)
      const x = numbers.filter((_, i) => i % 2 === 0), y = numbers.filter((_, i) => i % 2)
      const outside = Math.min(...x) > 321 || Math.max(...x) < -1 || Math.min(...y) > 401 || Math.max(...y) < -1
      return outside ? '' : shape
    })
    .replaceAll('<g></g>', '')
}

export function drawings() {
  return readFileSync(artFile, 'utf8').trim().split(/\n(?=[^\n;]+;)/).map(draw)
    .map(({ name, family, svg }) => ({ name, family, svg: finish(svg) }))
}

// The page holds one deflated block, written as two characters per 13 bits:
// colors (3 bytes each), then coordinates and decimals, then "game markup|drawings".
// In the drawings ! stands for a color, @ for a coordinate and ~ for a decimal.
const layout = /(of")([^"]*)(".*?g\.slice\(0,)(\d+)(\).*?J=)(\d+)(;.*?a\.subarray\()(\d+)(\).*?X=")(\d+)(")/s

export function unpack(html) {
  const [, , text, , , , numbersAt, , textAt, , families] = html.match(layout)
  const bytes = []
  let value = 0, bits = 0
  for (const [a, b] of text.replaceAll('~', '\\').replaceAll(' ', '<').match(/../gs)) {
    value |= ((a.charCodeAt(0) - 35) * 91 + b.charCodeAt(0) - 35) << bits
    for (bits += 13; bits >= 8; bits -= 8) {
      bytes.push(value & 255)
      value >>>= 8
    }
  }
  const data = inflateSync(Buffer.from(bytes))
  const [markup, packed] = data.subarray(Number(textAt)).toString().split('|')
  let color = 0, number = Number(numbersAt)
  const previous = [0, 0]
  const deck = JSON.parse(packed.replace(/[!@~]/g, mark => {
    if (mark === '!') return '#' + data.toString('hex', color, color += 3)
    if (mark === '~') return ((data[number++] * 256 + data[number++]) / 10).toFixed(1)
    const byte = data[number++]
    const change = byte >= 254 ? 254 + (byte - 254) * 256 + data[number++] : byte
    previous.push((previous.shift() + change + 385) % 512)
    return previous[1]
  }))
  return { markup, deck: deck.map(([name, svg], i) => ({ name, family: families[i], svg })) }
}

export function pack(html, deck) {
  const { markup } = unpack(html)
  const colors = [], numbers = [], previous = [0, 0]
  const json = JSON.stringify(deck.map(({ name, svg }) => [name, svg]))
  if (/[!@~|]/.test(json)) throw new Error('Names cannot use ! @ ~ or |')
  const coordinate = value => {
    const change = (Number(value) - previous.shift() + 639) % 512
    previous.push(Number(value))
    if (change >= 254) numbers.push(254 + (change - 254 >> 8), change - 254 & 255)
    else numbers.push(change)
    return '@'
  }
  const packed = json.replace(/#([0-9a-f]{6})|( r=\\")(\d+\.\d)|( d=\\")([^"\\]*)/g, (_, color, r, radius, d, points) => {
    if (color) {
      colors.push(...Buffer.from(color, 'hex'))
      return '!'
    }
    if (r) {
      const tenths = Math.round(radius * 10)
      numbers.push(tenths >> 8, tenths & 255)
      return r + '~'
    }
    return d + points.replace(/(?<![\d.-])\d+(?![\d.])/g, coordinate)
  })
  const data = deflateSync(Buffer.concat([Buffer.from(colors), Buffer.from(numbers), Buffer.from(markup + '|' + packed)]), { level: 9, memLevel: 9 })
  let text = '', value = 0, bits = 0
  const write = () => {
    for (const n of [Math.floor((value & 8191) / 91), (value & 8191) % 91]) text += String.fromCharCode(n + 35)
    value >>>= 13
    bits -= 13
  }
  for (const byte of data) {
    value |= byte << bits
    bits += 8
    if (bits >= 13) write()
  }
  if (bits > 0) write()
  text = text.replaceAll('\\', '~').replaceAll('<', ' ')
  const textAt = colors.length + numbers.length
  return html.replace(layout, (...parts) => [parts[1], text, parts[3], data.length, parts[5], colors.length,
    parts[7], textAt, parts[9], deck.map(d => d.family).join(''), parts[11]].join(''))
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const deck = drawings()
  const html = pack(readFileSync(pageFile, 'utf8'), deck)
  if (JSON.stringify(unpack(html).deck) !== JSON.stringify(deck)) throw new Error('The packed drawings do not match. The page was not changed.')
  writeFileSync(pageFile, html)
  console.log('Packed', deck.length, 'dinosaurs into', Buffer.byteLength(html), 'bytes')
}
