import test from 'node:test'
import assert from 'node:assert/strict'
import { load } from './dom.mjs'
import { checkCounter } from './analytics.mjs'
import { broker } from '../scripts/broker.mjs'

const KEY = 'static-cling-save-v1'
function seeded(seed) {
  return () => { seed = seed * 16807 % 2147483647; return seed / 2147483647 }
}
// An audio context whose nodes accept every call and count the sounds started.
function ears() {
  const heard = { count: 0 }
  const node = new Proxy({}, { get: (o, key) => ['frequency', 'gain', 'Q'].includes(key) ? node : key === 'start' ? () => { heard.count++ } : () => node, set: () => true })
  class AudioContext {
    currentTime = 0; sampleRate = 64; destination = node
    createBuffer() { return { getChannelData: () => new Float32Array(64) } }
    createOscillator() { return node } createGain() { return node } createBufferSource() { return node } createBiquadFilter() { return node }
  }
  return { heard, AudioContext }
}
function open(options = {}) {
  const g = load('static-cling', { random: seeded(options.seed ?? 5), webgl: true, ...options, extra: { TextEncoder, TextDecoder, ...options.extra } })
  g.key = (type, code, extra = {}) => g.window.emit(type, { code, ...extra })
  g.pick = (name, value) => g.$('setup').emit('change', { target: { name, value } })
  g.play = async (mode = 'spread', cycle = 'everyday') => {
    g.pick('mode', mode); g.pick('cycle', cycle); g.$('setup').emit('submit'); await g.advance(3200)
    assert.equal(g.run('G.phase'), 'play')
  }
  // Put the player somewhere without waiting to walk there.
  g.put = (p, yaw = 0, pitch = 0) => g.run(`me.p = ${JSON.stringify(p)}; me.v = [0, 0, 0]; look.yaw = ${yaw}; look.pitch = ${pitch}; for (const h of me.hands) h.on = false`)
  g.items = () => g.document.querySelectorAll('[data-item]')
  return g
}

test('Static Cling: every route spot is safe to stand on and can be reached and left', () => {
  const g = open()
  const { total, stuck, high, blocked } = g.run(`({ total: nodes.length, stuck: nodes.filter(n => !n.ok || !n.to.length).length, high: nodes.filter(n => n.p[1] > 9).length, blocked: nodes.filter(n => field(add(n.p, [0, .66, 0])) < .4).length })`)
  assert.ok(total > 250); assert.ok(high > 15)
  assert.equal(stuck, 0); assert.equal(blocked, 0)
  assert.ok(g.run('flow([0]).every(d => d < 1e5)'))
})

test('Static Cling: run, jump, grab, swing and fling with the mouse and keyboard', async () => {
  const { heard, AudioContext } = ears()
  const g = open({ visit: { window: { AudioContext } } })
  await g.play('free')
  assert.equal(g.$('timer').innerHTML, 'Free play')
  g.put([-3, 0, 6], Math.PI / 2); g.key('keydown', 'KeyW'); await g.advance(900)
  assert.ok(g.run('me.p[0]') > 1, 'runs towards the camera heading')
  g.key('keyup', 'KeyW'); await g.advance(600)
  assert.ok(g.run('len(me.v)') < .5)
  const jump = g.key('keydown', 'Space'); await g.advance(200)
  assert.ok(jump.prevented); assert.ok(g.run('me.p[1]') > .8)
  // Hold on to a washing line overhead, get pulled up, then let go and keep the speed.
  g.put([-20, 0, 9], 0, .8); await g.advance(200)
  g.$('cv').emit('pointerdown', { pointerType: 'mouse', button: 0 })
  assert.ok(g.run('me.hands[0].on')); await g.advance(300)
  assert.ok(g.run('me.p[1]') > 2)
  g.window.emit('pointerup', { pointerType: 'mouse', button: 0 })
  assert.ok(!g.run('me.hands[0].on'))
  // The right arm works too, and Space flings you off a hold.
  g.put([24, 0, -23.2], Math.PI, .7); await g.advance(200)
  g.$('cv').emit('pointerdown', { pointerType: 'mouse', button: 2 }); await g.advance(400)
  assert.ok(g.run('me.hands[1].on')); g.key('keydown', 'Space'); await g.advance(50)
  assert.ok(!g.run('me.hands[1].on')); assert.ok(g.run('me.v[1]') > 6)
  g.window.emit('pointerup', { pointerType: 'mouse', button: 2 })
  // Keys grab as well. Nothing in reach means an empty swipe.
  g.key('keydown', 'KeyQ'); g.key('keyup', 'KeyQ'); g.key('keydown', 'KeyE'); g.key('keyup', 'KeyE')
  g.put([0, 30, 0], 0, 1.3); g.run('eyeNow.view = lookTo([0, 32, 0], [0, 1, 0]); press(0)')
  assert.ok(!g.run('me.hands[0].on')); assert.ok(g.run('me.hands[0].out') > 0)
  // A wall gives you something to jump from.
  g.run('me.p = [10, 4, 0]; me.v = [0, 0, 0]; wall = [1, 0, 0]; wallAt = clock; landed = -9; jumpAt = clock; stepMe(.01)')
  assert.ok(g.run('me.v[0]') > 6)
  g.run('jumpAt = -9; wallAt = -9; landed = -9'); assert.equal(g.run('leap()'), false)
  assert.ok(heard.count > 10)
  // An anchor that is too far away lets go by itself.
  g.run('Object.assign(me.hands[0], { on: true, c: null, at: [30, 0, 20] }); me.p = [-30, 0, 0]; stepMe(.01)')
  assert.ok(!g.run('me.hands[0].on'))
})

test('Static Cling: the yard bounces, blows, tumbles and turns you', async () => {
  const g = open()
  await g.play('free')
  g.put([27.7, 9, -13.4]); await g.advance(1000)
  assert.ok(g.run('me.p[1]') > 6.5, 'towels bounce')
  g.put([-25.4, 1.1, -21.6]); await g.advance(700)
  assert.ok(g.run('me.p[1]') > 5, 'the vent lifts')
  g.put([-14, 3.4, -19.8]); await g.advance(50)
  assert.ok(g.run('me.p[0]') > 20, 'one washer leads to the other')
  g.run('bubbles[0].p = [10, 5, 0]'); g.put([10, 4.4, 0]); await g.advance(50)
  assert.ok(g.run('me.v[1]') > 8, 'bubbles pop you upwards')
  // Hang from the turning line and be carried round.
  g.put([0, 8, 8]); g.run('me.p = [...spun([0, 11.5, 8], hoist)]; me.p[1] -= 3; { const h = me.hands[0], c = turners[0]; Object.assign(h, { on: true, c, at: [0, 11.9, 6], n: [0, 1, 0] }) }')
  const before = g.run('anchor(me.hands[0]).join()'); await g.advance(500)
  assert.notEqual(g.run('anchor(me.hands[0]).join()'), before)
  g.run('me.hands[0].on = false; me.v = [0, 0, 0]; me.p = spun([0, 11.75, 7], hoist)'); const yaw = g.run('look.yaw'); await g.advance(150)
  assert.notEqual(g.run('look.yaw'), yaw)
  // Buttons are collected and come back somewhere else.
  const coins = g.run('S.coins'); g.run('coins[0].p = add(me.p, [0, .8, 0])'); await g.advance(50)
  assert.equal(g.run('S.coins'), coins + 1); await g.advance(5200)
  assert.ok(g.run('coins[0].back') <= 0)
  // The fence holds everyone in.
  g.put([35, 20, 25]); g.run('me.v = [27, 20, 27]'); await g.advance(400)
  assert.ok(g.run('me.p[0]') <= 35.6 && g.run('me.p[2]') <= 25.4)
})

test('Static Cling: Spread passes static on until time runs out or nobody is left', async () => {
  const g = open()
  await g.play('spread', 'heavy')
  assert.equal(g.run('G.monkeys.length'), 8)
  assert.equal(g.run('G.monkeys.filter(s => s.charged).length'), 1)
  assert.equal(g.run('me.charged'), false, 'you never start the first round charged')
  g.run('me.p = [...G.monkeys.find(s => s.charged).p]'); await g.advance(100)
  assert.ok(g.run('me.charged')); assert.match(g.$('say').textContent, /ripped you in half/)
  assert.ok(g.run('me.torn && me.hands.every(h => !h.on)'), 'you come apart'); assert.ok(g.run('G.sparks.length') > 60)
  await g.advance(600); assert.ok(g.run('gap(me.torn.top.p, me.torn.low.p)') > .5); assert.ok(g.run('G.splats.length') > 20)
  g.key('keydown', 'KeyE'); assert.ok(!g.run('me.hands[1].on || me.hands[1].out'), 'two halves cannot grab')
  assert.equal(g.$('state').innerHTML, 'You’ve been ripped in half')
  await g.advance(2000); assert.ok(g.run('me.torn === null && me.charge > .5'), 'and climb out as a gorilla')
  // Reach out and rip somebody with a stretched arm.
  g.run('G.monkeys.forEach((s, i) => { if (s !== me) { s.hop = null; s.wait = 99; s.p = [i * 4 - 16, 0, 9.5] } }); globalThis.prey = G.monkeys.find(s => !s.charged); prey.p = [10, 0, 0]; me.p = [10, 0, -3.4]; me.v = [0, 0, 0]; look.yaw = 0; look.pitch = -.1')
  await g.advance(50)
  assert.ok(g.run('aim().prey === prey')); g.key('keydown', 'KeyE'); await g.advance(400)
  assert.ok(g.run('prey.charged')); assert.equal(g.run('me.zaps'), 1); assert.equal(g.$('dot').className, 'on')
  const before = g.run('S.coins')
  for (let i = 0; i < 40 && g.run('G.phase') === 'play'; i++) { g.run('for (const s of G.monkeys) if (!s.charged) { me.stun = 0; me.p = [...s.p]; break }'); await g.advance(100) }
  assert.equal(g.run('G.phase'), 'over'); await g.advance(1700)
  assert.equal(g.$('result').hidden, false); assert.match(g.$('result-h').textContent, /Nothing but gorillas/)
  assert.ok(g.run('S.coins') > before + 40); assert.equal(g.run('S.rounds'), 1)
  g.$('quit').click(); assert.equal(g.$('home').hidden, false)
})

test('Static Cling: whole rounds play themselves without anyone leaving the yard', async () => {
  for (const [mode, seed] of [['spread', 11], ['hot', 23], ['spread', 31]]) {
    const g = open({ random: seeded(seed) })
    await g.play(mode); g.run('me.safe = 999')
    for (let i = 0; i < 90 && g.run('G.phase') === 'play'; i++) {
      // The same 0.7 seconds of play, drawing only the last frame. Drawing all 14 made this the slowest test.
      g.run('for (let i = 0; i < 13; i++) tick(.05)'); await g.advance(50)
      assert.ok(g.run('G.monkeys.every(s => s.p.every(Number.isFinite) && s.p[1] > -.6 && abs(s.p[0]) < 37 && abs(s.p[2]) < 27)'))
      if (mode === 'hot') assert.equal(g.run('G.monkeys.filter(s => s.charged).length'), 1)
    }
    assert.ok(g.run('G.monkeys.reduce((n, s) => n + s.zaps, 0)') >= 2, 'bots catch each other')
    g.run('G.left = .04'); await g.advance(1800)
    assert.equal(g.$('result').hidden, false); assert.match(g.$('take').textContent, /Round won/)
    g.$('again').click(); await g.advance(3200); assert.equal(g.run('G.phase'), 'play')
  }
})

test('Static Cling: One gorilla swaps places with whoever it catches', async () => {
  const g = open({ random: seeded(9) })
  await g.play('hot')
  g.run('globalThis.it = G.monkeys.find(s => s.charged); it.p = [...me.p]; it.hop = null'); await g.advance(100)
  assert.ok(g.run('me.charged && !it.charged')); assert.ok(g.run('it.safe') > 2, 'no instant tag back')
  g.run('G.monkeys.forEach((s, i) => { if (s !== me) { s.p = [i * 4 - 16, 0, 9.5]; s.hop = null; s.wait = 99 } }); me.p = [30, 0, -8]; G.left = 4.5')
  await g.advance(6200)
  assert.match(g.$('result-h').textContent, /the gorilla/); assert.match(g.$('take').textContent, /Round lost/)
  // Blood dries up in the end, and never settles on washing that moves.
  g.run('G.splats.length = G.sparks.length = 0; bleed([0, 1, -14], 30, [0, 0, 0])'); g.run('for (let i = 0; i < 60; i++) tick(.05)')
  assert.ok(g.run('G.splats.length') > 20); g.run('for (let i = 0; i < 180; i++) splat([0, 0, 0], [0, 1, 0], 1)'); assert.equal(g.run('G.splats.length'), 170)
  g.run('for (let i = 0; i < 340; i++) tick(.05)'); assert.equal(g.run('G.splats.length'), 0)
  g.run('G.sparks.push({ p: [-28, 6, 12.4], v: [0, 0, 0], life: 3, wet: .1, col: GORE }); tick(.05)'); assert.equal(g.run('G.splats.length'), 0)
  // The other endings each have their own words.
  for (const [code, words] of [["G.mode = 'hot'; me.charged = false; G.monkeys[1].charged = true", /got away/], ["G.mode = 'spread'; me.charged = true; G.monkeys[1].charged = false; me.zaps = 1", /Some monkeys got away/]]) { g.run(code + '; finish()'); assert.match(g.run('G.title'), words) }
})

test('Static Cling: buy an outfit, mix its pieces and keep them after a reload', async () => {
  const g = open()
  g.$('dress').click(); await g.advance(400)
  assert.equal(g.items().length, 11)
  g.items()[0].click()
  assert.match(g.$('note').textContent, /Trying on Rainy day. You need 15 more/); assert.equal(g.$('buy').disabled, true)
  g.run('buy()'); assert.equal(g.run('S.own.length'), 0, 'you cannot buy what you cannot afford')
  g.$('done').click(); assert.equal(g.run('me.look.hat'), 'none', 'trying on is not keeping')
  g.run('S.coins = 200'); g.$('dress').click(); g.items()[0].click()
  assert.equal(g.$('buy').textContent, 'Buy for 45'); g.$('buy').click()
  assert.equal(g.run('S.coins'), 155); assert.match(g.$('note').textContent, /Rainy day is yours/)
  assert.equal(g.items()[0].querySelector('span').textContent, 'Wearing')
  g.find('[data-rack=hat]').click(); g.items()[0].click(); assert.equal(g.run('S.look.hat'), 'none')
  assert.equal(g.items()[1].querySelector('span').textContent, 'Yours')
  g.$('racks').emit('keydown', { key: 'ArrowRight' }); assert.equal(g.run('rack'), 'face')
  g.$('racks').emit('keydown', { key: 'ArrowLeft' }); g.$('racks').emit('keydown', { key: 'Tab' }); assert.equal(g.run('rack'), 'hat')
  g.$('racks').emit('click'); g.$('items').emit('click'); assert.equal(g.run('rack'), 'hat')
  for (const rack of ['layer', 'shoe', 'yarn', 'knit']) { g.find(`[data-rack=${rack}]`).click(); await g.advance(300); assert.ok(g.items().length >= 7) }
  g.key('keydown', 'Escape'); assert.equal(g.$('home').hidden, false)
  const again = open({ storage: g.storage })
  assert.deepEqual([...again.run('[S.look.hat, S.look.layer, S.look.shoe, S.coins]')], ['none', 'scarf', 'wellies', 155])
})

for (const [id, name, start] of [['bath', 'bathroom', [-8, 0, 7]], ['city', 'cardboard city', [10, 0, 2.5]]]) test('Static Cling: the ' + name + ' can be picked, climbed and played', async () => {
  const g = open(); g.pick('map', id)
  assert.equal(g.run('where'), id); assert.match(g.$('cv').getAttribute('aria-label'), new RegExp(name)); assert.deepEqual([...g.run('me.p')], start, 'your monkey moves to the new map')
  // The same promises as the yard: every spot can be reached and left, and nobody starts inside something.
  const { total, stuck, high, blocked } = g.run('({ total: nodes.length, stuck: nodes.filter(n => !n.ok || !n.to.length).length, high: nodes.filter(n => n.p[1] > 9).length, blocked: nodes.filter(n => field(add(n.p, [0, .66, 0])) < .4).length })')
  assert.ok(total > 250); assert.ok(high > 15); assert.equal(stuck, 0); assert.equal(blocked, 0)
  assert.ok(g.run('[8, 7, 5, 2].every(n => Array.from({ length: n }, (_, i) => field([sin(i / n * TAU) * 7.5, .8, 2 + cos(i / n * TAU) * 7.5])).every(d => d > .5))'), 'room to start')
  await g.play()
  // Warm air lifts you, bubbles rise where they should, and the two washing machines lead to each other.
  g.run('for (const s of G.monkeys) if (s !== me) { s.charged = false; s.wait = 99; s.hop = null } me.safe = 1e9; me.v = [0, 0, 0]; me.p = [map.vent[0], 2.2, map.vent[1]]'); await g.advance(400); assert.ok(g.run('me.p[1]') > 4, 'warm air')
  assert.ok(g.run('bubbles.every(b => hypot(b.p[0] - map.tub[0], b.p[2] - map.tub[2]) < 6)'))
  assert.equal(g.run('DOORS.length'), 2)
  // A whole round with nobody at the controls stays inside the map.
  g.$('leave').click(); await g.play(); g.run('me.safe = 1e9'); let out = 0
  for (let i = 0; i < 60; i++) { await g.advance(1000); out += g.run('G.monkeys.filter(s => abs(s.p[0]) > LIMX || abs(s.p[2]) > LIMZ || s.p[1] < -.1 || !s.p.every(Number.isFinite)).length') }
  assert.equal(out, 0); assert.ok(g.run('G.monkeys.filter(s => s.charged).length') > 1, 'the gorilla gets around')
  // The choice is kept. A map that doesn't exist becomes the yard.
  const again = open({ storage: g.storage }); assert.equal(again.run('where'), id)
  const saved = JSON.parse(g.storage.get(KEY)); g.storage.set(KEY, JSON.stringify({ ...saved, map: 'constructor' })); assert.equal(open({ storage: g.storage }).run('where'), 'yard')
})

test('Static Cling: monkeys have longer arms than gorillas', async () => {
  const g = open(); await g.play('free')
  // The same look at the same thing, about 9 away. Only a monkey can grab it.
  const grab = gorilla => { g.run(`me.charged = ${gorilla}; me.p = [-28, 0, 0]; me.v = [0, 0, 0]; S.first = true; look.yaw = PI / 2; look.pitch = .5; Object.assign(eyeNow, camera(.016))`); return g.run('(t => t?.p ? gap(t.p, add(me.p, [0, 1, 0])) : 0)(aim())') }
  assert.ok(grab(false) > g.run('REACH')); assert.ok(grab(false) <= g.run('LONG')); assert.equal(grab(true), 0)
  // A swipe at nothing stretches further too.
  const swipe = gorilla => g.run(`me.charged = ${gorilla}; me.p = [0, 30, 0]; look.pitch = 1.3; eyeNow.view = lookTo([0, 32, 0], [0, 1, 0]); press(0); gap(me.hands[0].tip, add(me.p, [0, 1, 0]))`)
  assert.ok(swipe(false) > swipe(true) + 2)
  // Computer monkeys use climbs that gorillas can't.
  const far = gorilla => g.run(`(() => { const b = makeMonkey('', PLAINLOOK); b.charged = ${gorilla}; let n = 0; for (let i = 0; i < 600; i++) { b.node = nodes.findIndex(n => n.to.filter(e => e.far).length > 3); b.p = nodes[b.node].p; b.hop = null; b.last = []; const from = nodes[b.node]; think(b); if (b.hop && !b.hop.dive && from.to.find(e => e.to === b.node)?.far) n++ } return n })()`)
  assert.ok(far(false) > 0); assert.equal(far(true), 0)
})

test('Static Cling: the gorilla is bloody with red and the monkeys bleed purple', () => {
  const g = open(), red = '[...rgb(BLOOD)].map(Math.fround).join()', painted = who => g.run(`(() => { wipe(live); wipe(glass); out = live; const s = makeMonkey('', PLAINLOOK); s.charged = ${who === 'gorilla'}; s.charge = +s.charged; ${who === 'torn' ? 's.torn = { top: flying(s.p, 2, [0, 0, 0], [0, 0, 0]), low: flying(s.p, .5, [0, 0, 0], [0, 0, 0]) };' : ''} drawMonkey(s, 1); let n = 0; for (const k of KINDS) for (let i = 0; i < live[k].n; i++) { const d = live[k].d, o = i * STRIDE; if ([[12, 15], [16, 19]].some(([a, b]) => [...d.slice(o + a, o + b)].join() === ${red})) n++ } return n })()`)
  assert.ok(painted('gorilla') > 40); assert.equal(painted('monkey'), 0); assert.equal(painted('torn'), 0)
  const [r, , b] = g.run('rgb(BLOOD)'), [r2, , b2] = g.run('rgb(GORE)'); assert.ok(r > b * 5); assert.ok(b2 > r2)
})

test('Static Cling: every piece of clothing draws in both themes', async () => {
  const g = open()
  for (const slot of ['hat', 'face', 'layer', 'shoe', 'yarn', 'knit']) {
    const drawn = g.run(`Object.keys(STOCK.${slot}).map(id => { wipe(live); wipe(glass); out = live; const s = makeMonkey('', { ...PLAINLOOK, ${slot}: id }); s.wind = 1; const count = () => KINDS.reduce((n, k) => n + live[k].n, 0); drawMonkey(s, 1); const monkey = count(); s.torn = { top: flying(s.p, 2, [0, 0, 0], [0, 0, 0]), low: flying(s.p, .5, [0, 0, 0], [0, 0, 0]) }; drawMonkey(s, 1); const torn = count() - monkey; s.torn = null; s.charge = 1; s.charged = true; drawMonkey(s, 1); return [monkey, torn, count() - monkey - torn] })`)
    assert.ok(drawn.every(([monkey, torn, gorilla]) => monkey > 14 && torn > 30 && gorilla > 80))
  }
  assert.ok(g.run('Object.values(OUTFITS).every(([, look]) => Object.entries(look).every(([slot, id]) => id in STOCK[slot]))'))
  g.$('theme').onclick(); g.$('dress').click(); await g.advance(2500)
  assert.ok(g.run('night') > .9)
})

test('Static Cling: pause by key, button, blur or leaving the tab, then change settings', async () => {
  const g = open()
  g.window.emit('blur'); assert.equal(g.$('rest').hidden, true, 'nothing to pause on the menu')
  await g.play()
  g.key('keydown', 'KeyP'); assert.equal(g.$('rest').hidden, false)
  const left = g.run('G.left'); await g.advance(500); assert.equal(g.run('G.left'), left)
  g.key('keydown', 'KeyW'); g.key('keydown', 'Escape'); assert.equal(g.$('rest').hidden, true)
  g.$('stop').click(); g.$('view').click(); assert.match(g.$('view').textContent, /your eyes/)
  g.$('sens').emit('input', { target: { value: '2' } }); assert.equal(g.run('S.sens'), 2)
  g.$('resume').click(); await g.advance(200); assert.equal(g.run('boom'), 0)
  g.key('keydown', 'KeyV'); assert.equal(g.run('S.first'), false)
  g.key('keydown', 'KeyV', { repeat: true }); g.key('keydown', 'KeyV', { ctrlKey: true }); assert.equal(g.run('S.first'), false)
  const yaw = g.run('look.yaw'); g.window.emit('mousemove', { movementX: 100, movementY: 20 }); assert.ok(g.run('look.yaw') < yaw)
  const pitch = g.run('look.pitch'); g.key('keydown', 'ArrowUp'); await g.advance(200); g.key('keyup', 'ArrowUp'); assert.ok(g.run('look.pitch') > pitch)
  g.document.emit('visibilitychange'); assert.equal(g.run('G.paused'), false)
  g.document.hidden = true; g.document.emit('visibilitychange'); assert.equal(g.run('G.paused'), true); g.document.hidden = false
  g.$('resume').click(); g.document.emit('pointerlockchange'); assert.equal(g.run('G.paused'), true)
  g.$('leave').click(); assert.equal(g.run('G.phase'), 'menu')
  g.$('sound').click(); assert.equal(g.$('sound').getAttribute('aria-pressed'), 'false')
  assert.ok(g.$('cv').emit('contextmenu').prevented)
  g.$('cv').emit('pointerdown', { pointerType: 'mouse', button: 0 }); assert.ok(!g.run('me.hands[0].on'))
  g.$('cv').emit('webglcontextlost'); assert.match(g.$('say').textContent, /Reload/)
})

test('Static Cling: a phone gets a stick, a grab button that swaps arms and drag to look', async () => {
  const g = open({ narrow: true, coarse: true, calm: true })
  await g.advance(200); await g.play()
  assert.equal(g.$('touch').hidden, false)
  g.put([-3, 0, 6], 0)
  g.$('stick').emit('pointermove', { clientX: 9, clientY: 9 }); assert.equal(g.run('stick[1]'), 0)
  g.$('stick').emit('pointerdown', { pointerId: 1, clientX: 550, clientY: 0 }); await g.advance(400)
  assert.ok(g.run('me.p[2]') > 7, 'the stick runs forward')
  g.$('stick').emit('pointermove', { clientX: 600, clientY: 210 }); assert.ok(g.run('stick[0]') > .9)
  g.$('stick').emit('pointerup'); assert.equal(g.run('stick[0]'), 0)
  g.put([-20, 0, 9], 0, .8); await g.advance(200)
  g.$('grab').emit('pointerdown'); assert.ok(g.run('me.hands[1].on')); g.$('grab').emit('pointerup')
  g.$('grab').emit('pointerdown'); assert.ok(g.run('me.hands[0].on')); g.$('grab').emit('pointercancel')
  await g.advance(1500); g.$('jump').emit('pointerdown'); await g.advance(100); assert.ok(g.run('me.v[1]') > 2)
  const yaw = g.run('look.yaw')
  g.$('cv').emit('pointerdown', { pointerType: 'touch', pointerId: 4, clientX: 10, clientY: 10 }); g.window.emit('pointermove', { pointerId: 4, clientX: 60, clientY: 10 })
  assert.ok(g.run('look.yaw') < yaw); g.window.emit('pointerup', { pointerId: 4 }); g.window.emit('pointercancel'); assert.equal(g.run('finger'), null)
  // A laptop with a touch screen switches over on the first touch.
  const laptop = open(); await laptop.play(); assert.equal(laptop.$('touch').hidden, true)
  laptop.$('cv').emit('pointerdown', { pointerType: 'touch', pointerId: 1, clientX: 0, clientY: 0 }); assert.equal(laptop.$('touch').hidden, false)
})

test('Static Cling: damaged, blocked and hand-edited saves stay playable', () => {
  const read = text => open({ storage: new Map([[KEY, text]]) }).run('JSON.stringify(S)')
  assert.equal(JSON.parse(read('{oops')).coins, 30)
  const odd = JSON.parse(read(JSON.stringify({ coins: -5, rounds: 2.5, sound: 'loud', sens: 99, mode: 'constructor', cycle: 'x', own: ['hat:crown', 'hat:toString', 'x:y', 7], look: { hat: 'crown', shoe: 'skates', yarn: 'nope' } })))
  assert.deepEqual([odd.coins, odd.rounds, odd.sound, odd.sens, odd.mode, odd.cycle], [30, 0, true, 1, 'spread', 'everyday'])
  assert.deepEqual(odd.own, ['hat:crown']); assert.deepEqual([odd.look.hat, odd.look.shoe, odd.look.yarn], ['crown', 'none', 'cocoa'])
  const kept = JSON.parse(read(JSON.stringify({ coins: 9, sound: false, first: true, sens: 1.5, mode: 'hot', cycle: 'heavy', own: [], look: {} })))
  assert.deepEqual([kept.coins, kept.sound, kept.first, kept.sens, kept.mode, kept.cycle], [9, false, true, 1.5, 'hot', 'heavy'])
  const g = open({ blocked: true }); g.$('sound').click(); assert.equal(g.run('S.sound'), false)
})

test('Static Cling: without WebGL 2 the page explains itself', async () => {
  const g = open({ webgl: false })
  await g.advance(100)
  assert.equal(g.$('nogl').hidden, false); assert.equal(g.$('play').disabled, true)
  g.$('setup').emit('submit'); assert.equal(g.run('G.phase'), 'menu')
})

test('Static Cling counts only eligible visits', () => {
  checkCounter(visit => load('static-cling', { visit }), '/static-cling.html')
})

// Stand-ins for the internet: one broker, and connections that pass messages between copies of the game.
function internet({ brokers = true, route = true } = {}) {
  const hub = broker(), calls = [], sockets = []
  class WebSocket {
    constructor(url) { this.url = url; sockets.push(this); setImmediate(() => { if (brokers) this.onopen(); else this.onclose?.() }) }
    send(data) {
      const whole = Buffer.from(data)
      // Deliver replies in two pieces, as a real network may.
      hub.take(whole, reply => { const b = new Uint8Array(reply); for (const part of [b.slice(0, 1), b.slice(1)]) setImmediate(() => { if (!this.closed) this.onmessage({ data: part.buffer }) }) })
    }
    close() { this.closed = true; this.onclose?.() }
  }
  class Channel {
    readyState = 'connecting'; bufferedAmount = 0
    send(data) { const { other } = this; setImmediate(() => { if (other.readyState === 'open') other.onmessage({ data }) }) }
    open() { this.readyState = 'open'; this.onopen?.() }
    shut() { if (this.readyState !== 'closed') { this.readyState = 'closed'; setImmediate(() => this.onclose?.()) } }
  }
  class RTCPeerConnection {
    iceGatheringState = 'new'; signalingState = 'stable'; channels = []
    constructor() { calls.push(this) }
    createDataChannel() { const c = new Channel(); this.channels.push(c); return c }
    async setLocalDescription() {
      this.localDescription = { sdp: String(calls.indexOf(this)) }; if (this.signalingState === 'stable') this.signalingState = 'have-local-offer'
      setImmediate(() => { this.onicegatheringstatechange?.(); this.iceGatheringState = 'complete'; this.onicegatheringstatechange?.() })
    }
    async setRemoteDescription({ type, sdp }) {
      if (!calls[sdp]) throw new Error('bad description'); this.far = calls[sdp]; this.signalingState = type === 'offer' ? 'have-remote-offer' : 'stable'
      if (type === 'answer' && route) this.channels.forEach((c, i) => { c.other = this.far.channels[i]; c.other.other = c; c.other.open(); c.open() })
    }
    close() { for (const c of this.channels) { c.shut(); c.other?.shut() } }
  }
  return { hub, calls, sockets, extra: { WebSocket, RTCPeerConnection, crypto: globalThis.crypto } }
}
// Move several copies of the game forward together, leaving time for messages to arrive.
async function together(games, ms) {
  for (let t = 0; t < ms; t += 50) { for (const g of games) await g.advance(50); for (let i = 0; i < 4; i++) await new Promise(setImmediate) }
}
async function until(games, ready, what) {
  for (let i = 0; i < 400 && !ready(); i++) { await together(games, 50); await new Promise(done => { setTimeout(done, 2) }) }
  assert.ok(ready(), what)
}
const status = g => g.$('status').textContent
const crew = g => g.run('room.crew.join()')
async function host(net, name = 'Ada', options = {}) {
  const g = open({ ...options, extra: { ...net.extra, ...options.extra } }); g.$('friends').click(); g.$('nick').value = name; g.$('make').click()
  await until([g], () => g.run('room?.open'), 'room opens'); return g
}
async function visit(net, code, name, others, options = {}) {
  const g = open({ seed: 11, ...options, extra: net.extra }); g.$('friends').click(); g.$('nick').value = name; g.$('code').value = code.toLowerCase(); g.$('knock').emit('submit')
  await until([g, ...others], () => g.run('room === null || room.open'), 'gets an answer'); return g
}

test('Static Cling online: friends share a room, a round, a rip and the result', async () => {
  const net = internet(), copied = [], a = await host(net, 'Ada', { extra: { navigator: { clipboard: { writeText: async t => { copied.push(t) } } } } }), code = a.$('key').textContent
  assert.match(code, /^[A-HJ-NP-Z2-9]{6}$/); assert.ok(!a.$('rules').hidden); assert.match(a.$('plan').textContent, /start now/)
  a.$('invite').click(); await together([a], 50); assert.deepEqual(copied, [code]); assert.match(status(a), /Code copied/)
  a.$('rules').emit('change', { target: { name: 'fill', checked: false } }); assert.ok(a.$('begin').disabled, 'nobody to play with yet')
  const b = await visit(net, code, 'Ada', [a]); const both = [a, b]
  await together(both, 200); assert.equal(crew(a), 'Ada,Ada 2'); assert.equal(crew(b), crew(a)); assert.ok(b.$('rules').hidden)
  assert.equal(b.run('room.posts.length'), 0, 'guests hang up on the brokers once they are in')
  a.$('rules').emit('change', { target: { name: 'mode', value: 'hot' } }); await together(both, 100); assert.match(b.$('plan').textContent, /One gorilla in the laundry yard is next/)
  a.$('rules').emit('change', { target: { name: 'mode', value: 'spread' } })
  // The host picks the map. Guests see it straight away, and nobody's own choice is overwritten.
  a.$('rules').emit('change', { target: { name: 'map', value: 'city' } }); await together(both, 100); assert.match(b.$('plan').textContent, /cardboard city is next/); assert.equal(b.run('where'), 'city'); assert.equal(b.run('S.map'), 'yard')
  a.$('rules').emit('change', { target: { name: 'map', value: 'yard' } }); await together(both, 100); assert.equal(b.run('where'), 'yard')
  // What a guest wears travels to everyone.
  b.run('S.coins = 500'); b.$('wear').click(); b.run('wear(0); buy()'); b.$('done').click(); assert.ok(!b.$('online').hidden); await together(both, 100)
  assert.ok(!a.$('begin').disabled); a.$('begin').click(); await together(both, 3400)
  for (const g of both) { assert.equal(g.run('G.phase'), 'play'); assert.equal(g.run('G.monkeys.length'), 2); assert.ok(g.$('online').hidden) }
  assert.equal(a.run('G.monkeys[1].look.hat'), 'bobble'); assert.equal(b.run('G.monkeys[1] === me && G.monkeys[0].name'), 'Ada'); assert.equal(b.run('me.name'), 'You')
  // Each sees the other move. The gorilla is whoever we say it is from here.
  for (const g of both) g.run('G.monkeys[0].charged = false; G.monkeys[1].charged = true; for (const s of G.monkeys) s.stun = s.safe = 0')
  a.put([-1, 0, 10], Math.PI / 2); b.put([12, 0, 10], -Math.PI / 2); await together(both, 600)
  assert.ok(a.run('gap(G.monkeys[1].p, [12, 0, 10])') < .5); assert.ok(b.run('gap(G.monkeys[0].p, [-1, 0, 10])') < .5)
  // Too far away for the claim to be true, so the host ignores it.
  b.run('claim(G.monkeys[0])'); await together(both, 100); assert.ok(!a.run('me.charged'))
  b.key('keydown', 'KeyW'); await together(both, 500); assert.ok(a.run('G.monkeys[1].p[0]') < 10, 'the host sees the guest run'); assert.ok(a.run('G.monkeys[1].v[0]') < -2)
  await until(both, () => a.run('me.charged') && b.run('G.monkeys[0].charged'), 'the guest catches the host'); b.key('keyup', 'KeyW')
  assert.match(a.run('G.feed.at(-1).text'), /Ada 2 ripped you in half/); assert.match(b.run('G.feed.at(-1).text'), /You ripped Ada in half/); assert.equal(b.run('me.zaps'), 1)
  await until(both, () => both.every(g => g.run('panel') === 'result'), 'everyone was caught, so the round ends'); assert.match(b.$('result-h').textContent, /Nothing but gorillas/)
  assert.ok(b.$('again').hidden); assert.match(b.$('wait').textContent, /Ada starts it/); assert.equal(a.$('again').textContent, 'Next round')
  b.$('quit').click(); assert.ok(!b.$('online').hidden)
  // Next round, in the other direction: the host catches the guest.
  a.$('again').click(); await together(both, 3400); assert.equal(b.run('panel'), null)
  for (const g of both) g.run('G.monkeys[0].charged = true; G.monkeys[1].charged = false; for (const s of G.monkeys) s.stun = s.safe = 0'); a.put([0, 0, 14]); b.put([.6, 0, 14])
  await until(both, () => b.run('me.torn !== null'), 'the guest comes apart on their own screen')
  await until(both, () => b.run('panel') === 'result', 'the end reaches the guest')
  // The menu doesn't stop anyone else, and the host can call a round off.
  a.$('again').click(); await together(both, 3400); a.window.emit('blur'); assert.equal(a.run('panel'), null); a.key('keydown', 'KeyP')
  assert.ok(!a.run('G.paused')); assert.ok(!a.$('halt').hidden); const left = b.run('G.left'); await together(both, 500); assert.ok(b.run('G.left') < left)
  a.$('halt').click(); await together(both, 100); assert.equal(b.run('panel'), 'online'); assert.equal(b.run('G.phase'), 'menu')
  a.$('out').click(); await together(both, 200); assert.equal(b.run('room'), null); assert.match(status(b), /host closed the room/); assert.ok(!a.$('door').hidden)
  a.$('out').click(); assert.ok(!a.$('home').hidden)
})

test('Static Cling online: late friends take over computer monkeys and hand them back', async () => {
  const net = internet(), a = await host(net), code = a.$('key').textContent; a.$('rules').emit('change', { target: { name: 'map', value: 'bath' } }); a.$('begin').click(); await together([a], 3500)
  assert.equal(a.run('G.monkeys.length'), 8); const b = await visit(net, code, 'Ben', [a]); await together([a, b], 300)
  assert.equal(b.run('G.phase'), 'play'); assert.equal(b.run('where'), 'bath'); assert.equal(a.run('G.monkeys.length'), 8); assert.equal(a.run('G.monkeys.filter(s => s.link).length'), 1)
  assert.ok(Math.abs(a.run('G.left') - b.run('G.left')) < .6); assert.ok(b.run('me.held') > 0, 'no reward for time before they came')
  const c = await visit(net, code, 'Cy', [a, b], { seed: 23 }); const all = [a, b, c]; await together(all, 300)
  assert.ok(b.run('G.monkeys.some(s => s.name === "Cy" && s.real)')); assert.equal(c.run('G.monkeys.filter(s => s.real || s === me).length'), 3)
  // Computer monkeys run on the host and show up in the same places for everyone else.
  await together(all, 600); const apart = b.run('G.monkeys.map(s => [...s.p])').map((p, i) => a.run(`gap(G.monkeys[${i}].p, ${JSON.stringify([...p])})`)); assert.ok(Math.max(...apart) < 3.5)
  // A hidden host stops drawing, but the round goes on.
  const before = a.run('clock'); a.run('before = stamp() - 400; pulse()'); assert.ok(a.run('clock') > before + .3)
  c.$('cv').emit('pointerdown', { pointerType: 'mouse', button: 0 }); c.key('keydown', 'KeyP'); assert.equal(c.$('leave').textContent, 'Leave room'); assert.ok(c.$('halt').hidden); c.$('leave').click(); await together(all, 300); assert.equal(c.run('where'), 'yard', 'back to their own map')
  assert.equal(crew(a), 'Ada,Ben'); assert.ok(b.run('G.feed.some(n => n.text === "Cy left")')); assert.ok(a.run('G.monkeys.some(s => s.name === "Cy" && !s.link)'))
  const at = a.run('[...G.monkeys.find(s => s.name === "Cy").p]'); await together([a, b], 4000); assert.ok(a.run(`gap(G.monkeys.find(s => s.name === "Cy").p, ${JSON.stringify(at)})`) > .5, 'the computer carries on')
  a.run('G.left = .2'); await until([a, b], () => b.run('panel') === 'result', 'the host calls time for everyone')
  // Free play has room to grow, and nobody is waiting for a clock.
  a.$('quit').click(); a.$('rules').emit('change', { target: { name: 'mode', value: 'free' } }); a.$('rules').emit('change', { target: { name: 'fill', checked: false } }); a.$('begin').click(); await together([a, b], 3500)
  const d = await visit(net, code, 'Di', [a, b], { seed: 31 }); await together([a, b, d], 300); assert.equal(b.run('G.monkeys.length'), 3); assert.equal(d.$('timer').innerHTML, 'Free play')
  // A guest who goes silent is let go.
  a.run('for (const l of room.links.values()) if (l.name === "Di") l.heard = -1e6'); await together([a, b], 100); assert.equal(crew(a), 'Ada,Ben')
})

test('Static Cling online: strange messages cannot break the page or cheat the round', async () => {
  const net = internet(), a = await host(net), code = a.$('key').textContent, b = await visit(net, code, '<img src=x onerror=alert(1)>', [a]); const both = [a, b]; await together(both, 100)
  assert.equal(crew(a), 'Ada,img srcx one'); assert.ok(!a.$('crew').innerHTML.includes('<img'))
  const say = m => { b.run(`room.links.get('host').sure.send(${JSON.stringify(typeof m === 'string' ? m : JSON.stringify(m))})`); return together(both, 50) }
  await say({ t: 'hi', name: 'Eve', look: { hat: 'constructor', yarn: 'plum', shoe: 7 } }); assert.deepEqual({ ...a.run('[...room.links.values()][0].look') }, { yarn: 'plum', knit: 'plain', hat: 'none', face: 'none', layer: 'none', shoe: 'none' }); assert.equal(crew(a), 'Ada,img srcx one')
  a.$('begin').click(); await together(both, 3500); a.run('for (const s of G.monkeys) { s.charged = false; s.wait = 99; s.hop = null } G.monkeys[1].charged = true; me.safe = 0'); a.put([-30, 0, 20]); b.put([30, 0, -20]); await together(both, 500)
  const r = a.run('room.round'), was = a.run('G.monkeys[1].past.at(-1).at')
  for (const m of ['{', 'null', { t: 'constructor' }, { t: 'hit', to: 0 }, { t: 'hit', to: 99 }, { t: 'hit', to: 'map' }, { t: 'me', r, at: was + 1e6, s: ['x'] }, { t: 'me', r: r + 1, at: was + 1e6, s: Array(13).fill(0) }, { t: 'me', r, at: null, s: Array(13).fill(1) }, { t: 'rip', by: 1, to: 0 }]) await say(m)
  assert.ok(!a.run('me.charged')); assert.ok(a.run('G.monkeys[1].past.at(-1).at') < was + 1e5); assert.equal(a.run('G.phase'), 'play')
  await say({ t: 'me', r, at: was + 9000, s: [1e9, -1e9, 1e9, ...Array(10).fill(0)] }); assert.ok(a.run('G.monkeys[1].past.at(-1).p[0]') < 36)
  // The same goes for a badly behaved host.
  const order = m => { a.run(`[...room.links.values()][0].sure.send(${JSON.stringify(JSON.stringify(m))})`); return together(both, 50) }
  const monkey = { name: '<b>', look: null, p: 'here', yaw: 'left', charged: 'yes' }
  for (const m of [{ t: 'go', mode: 'nope', monkeys: [monkey], you: 0 }, { t: 'go', mode: 'hot', map: 'yard', monkeys: [monkey], you: 4 }, { t: 'go', mode: 'hot', map: 'constructor', monkeys: [monkey], you: 0 }, { t: 'room', crew: 7 }, { t: 'room', crew: ['Ada', 'Ben'], mode: 'nope', cycle: 'nope', map: 'nope' }, { t: 'who', k: 40, monkey }, { t: 'who', k: 1, monkey }, { t: 'rip', by: 50, to: 0 }, { t: 's', r: -5, s: [] }, { t: 'bye', k: 70 }]) await order(m)
  assert.equal(b.run('G.phase'), 'play'); assert.equal(b.run('G.monkeys.length'), 8); assert.equal(b.run('room.mode'), 'spread'); assert.equal(b.run('room.map'), 'yard')
  await order({ t: 'who', k: 7, monkey }); assert.equal(b.run('G.monkeys[7].name'), 'b'); assert.ok(b.run('G.monkeys[7].p.every(Number.isFinite) && !G.monkeys[7].charged'))
  // Post that isn't locked with the room's key is ignored, as are odd knocks.
  const topic = a.run('room.topic') + '/host', size = [topic.length >> 8, topic.length & 255]; net.hub.take(a.run('packet')(48, [...size, ...Buffer.from(topic), ...Array(40).fill(7)]), () => {})
  a.run('answer(room, { id: "nope" }); answer(room, { id: "0123456789abcdef", v: EDITION, sdp: "none" })'); await together(both, 100); assert.equal(a.run('room.links.size'), 1)
})

test('Static Cling online: every way of not getting in is explained', async () => {
  const plain = open(); plain.$('friends').click(); plain.$('make').click(); assert.match(status(plain), /can’t go online/); assert.equal(plain.run('room'), null)
  const net = internet(), linked = open({ extra: net.extra, visit: { location: { hash: '#ABC234' } } }); assert.equal(linked.$('code').value, 'ABC234'); assert.ok(!linked.$('online').hidden)
  linked.$('code').value = 'AB'; linked.$('knock').emit('submit'); assert.match(status(linked), /six letters/)
  // Nobody has this code. The game knocks a few times, then says so.
  linked.$('code').value = 'ABC234'; linked.$('knock').emit('submit'); await until([linked], () => linked.run('room.posts.some(p => p.up)'), 'reaches a broker'); await together([linked], 26000); assert.match(status(linked), /Nobody answered/)
  linked.$('make').click(); assert.equal(linked.$('out').textContent, 'Cancel'); linked.$('out').click(); await together([linked], 100); assert.equal(linked.run('room'), null)
  const off = internet({ brokers: false }), alone = open({ extra: off.extra }); alone.$('friends').click(); alone.$('make').click(); await until([alone], () => alone.run('room.posts.length'), 'tries'); await together([alone], 16000)
  assert.match(status(alone), /Couldn’t get online/); assert.ok(off.sockets.length > 3, 'keeps redialling')
  // A room is found, but the two networks can't reach each other.
  const wall = internet({ route: false }), a = await host(wall), code = a.$('key').textContent, b = open({ seed: 11, extra: wall.extra }); b.$('friends').click(); b.$('code').value = code; b.$('knock').emit('submit')
  await until([a, b], () => b.run('room.found'), 'finds the room'); await together([a, b], 27000); assert.match(status(b), /wouldn’t connect directly/); assert.equal(a.run('room.links.size'), 0)
  // Full rooms and old copies of the game.
  const busy = internet(), h = await host(busy), door = h.$('key').textContent; h.run('for (let i = 0; i < 7; i++) room.links.set(i, { open: true, heard: 1e9, fast: {}, sure: {}, pc: { close() {} } })')
  const late = await visit(busy, door, 'Lee', [h]); assert.match(status(late), /room is full/)
  const old = open({ seed: 3, extra: busy.extra }); old.$('friends').click(); old.$('code').value = door; old.$('knock').emit('submit'); await until([old, h], () => old.run('room?.offer'), 'ready'); old.run('answered(room, { no: "old" })'); assert.match(status(old), /different versions/)
  // Brokers are pinged, connections can fail, and a real web address can be shared.
  h.run('room.links.clear(); room.pinged = -1e6; pulse()'); assert.ok(h.run('room.pinged') > 0)
  const web = internet(), w = await host(web, '', { visit: { location: { protocol: 'https:', origin: 'https://x.test', pathname: '/s.html' } } }); assert.equal(w.$('invite').textContent, 'Copy invite link'); w.$('invite').click(); await together([w], 50); assert.match(status(w), /^https:\/\/x\.test\/s\.html#[A-Z2-9]{6}$/)
  const g = await visit(web, w.$('key').textContent, 'Gus', [w]); w.run('{ const l = [...room.links.values()][0]; l.pc.connectionState = "failed"; l.pc.onconnectionstatechange() }'); assert.equal(w.run('room.links.size'), 0); await together([w, g], 200); assert.match(status(g), /connection was lost/)
  // Leaving the page hangs up.
  w.window.emit('pagehide'); assert.equal(w.run('room'), null)
})

test('Static Cling online: a worker keeps time where there is one', async () => {
  const net = internet(), made = []; class Worker { constructor(url) { this.url = url; made.push(this) } terminate() { this.over = true } }
  const URL = { createObjectURL: () => 'blob:beat', revokeObjectURL: url => { made.gone = url } }, g = open({ extra: { ...net.extra, Worker, URL, Blob: class {} } })
  g.$('friends').click(); g.$('make').click(); assert.equal(made.length, 1); await until([g], () => { made[0].onmessage(); return g.run('room.open') }, 'room opens')
  g.$('out').click(); assert.ok(made[0].over); assert.equal(made.gone, 'blob:beat')
})
