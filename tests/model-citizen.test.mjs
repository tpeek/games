import test from 'node:test'
import assert from 'node:assert/strict'
import { load } from './dom.mjs'
import { checkCounter } from './analytics.mjs'

const KEY = 'model-citizen-save-v1'
function seeded(seed) {
  return () => { seed = seed * 16807 % 2147483647; return seed / 2147483647 }
}
async function life(options = {}, setup = '') {
  const g = load('model-citizen', { random: seeded(7), ...options })
  await g.advance(200)
  g.$('maker').emit('submit')
  // Events are scheduled by hand so each test sees only what it asks for.
  g.run('S.seed = 11; S.evAt = 1e9;' + setup)
  await g.advance(400)
  g.at = async (place, hour, code = '') => {
    g.run(`S.t = Math.floor(S.t / DAY) * DAY + ${hour} * 60; viewT = S.t; hook.jump('${place}'); S.q = []; sel = null; ${code}; paint()`)
    await g.advance(50)
  }
  g.act = async id => {
    const button = g.document.querySelectorAll('#here [data-a]').find(el => el.dataset.a.split(':')[1] === id)
    assert.ok(button, 'No action ' + id)
    button.click()
    await g.advance(50)
  }
  g.labels = () => g.document.querySelectorAll('#here [data-a]').map(el => el.dataset.a.split(':')[1])
  g.choose = async i => { g.find(`#dlg [data-o="${i}"]`).click(); await g.advance(50) }
  g.said = () => g.$('say').textContent
  g.key = (key, target = g.find('body'), extra = {}) => target.emit('keydown', { key, ...extra })
  return g
}
const lucky = 'rnd = () => 0;'

test('Model Citizen: create a character, get hired, work and get paid', async () => {
  const g = load('model-citizen', { random: seeded(3) })
  await g.advance(300)
  assert.equal(g.$('deck').hidden, true)
  g.$('looks').emit('change', { target: { name: 'hair', value: 'curls' } })
  g.$('name').value = ' Robin '
  g.$('name').focus()
  g.$('maker').emit('submit')
  // Keys typed in a box never walk, so the hidden name box must not keep the next one.
  assert.notEqual(g.document.activeElement, g.$('name'))
  assert.equal(g.run('S.name + S.look.hair'), 'Robincurls')
  assert.match(g.run('PLACES.map(p => p.id).join()'), /^park,market,home,cafe,/)
  assert.ok(g.run(`S.x > place('home').x && S.x < place('home').x + place('home').w`), 'A new life starts at home')
  assert.match(g.$('say').textContent, /You need a job/)
  g.run('S.evAt = 1e9')
  g.find('[data-go=cafe]').click()
  await g.advance(3000)
  assert.match(g.$('here').textContent, /Rosa’s Café/)
  g.document.querySelectorAll('#here [data-a]').find(el => /barista/.test(el.textContent)).click()
  await g.advance(50)
  assert.equal(g.run('S.job.id'), 'barista')
  g.document.querySelectorAll('#here [data-a]').find(el => /Work your shift/.test(el.textContent)).click()
  await g.advance(50)
  assert.equal(g.$('dh').textContent, 'Morning rush')
  // One wrong ingredient, then every order in sequence.
  const next = () => g.document.querySelectorAll('#tk li').find(li => li.className !== 'ok').textContent
  g.document.querySelectorAll('[data-i]').find(b => b.dataset.i !== next()).click()
  for (let i = 0; i < 30 && g.run('busy'); i++) { g.find(`[data-i="${next()}"]`)?.click(); await g.advance(0) }
  await g.advance(50)
  assert.ok(g.run('S.cash') > 260)
  assert.match(g.$('say').textContent, /earned.*Goal reached/)
  const saved = JSON.parse(g.storage.get(KEY))
  const again = load('model-citizen', { storage: g.storage })
  await again.advance(100)
  assert.equal(again.run('S.name'), 'Robin')
  assert.equal(again.run('S.job.id'), saved.job.id)
})

test('Model Citizen: people never flicker at night or spin at the ends of the street', async () => {
  const g = await life()
  await g.at('park', 1)
  const result = g.run(`(() => {
    const all = [...peds, ...cops], out = new Set(), last = new Map()
    let blinks = 0, spins = 0
    all.forEach((p, i) => { p.x = i % 2 ? 62 : WORLD - 62; p.dir = i % 2 ? -1 : 1; p.wait = 0 })
    const seen = all.map(about)
    for (let f = 0; f < 1800; f++) {
      const dirs = all.map(p => p.dir)
      S.q = []; step(f % 2 ? .012 : .02)
      all.forEach((p, i) => {
        if (about(p) !== seen[i]) blinks++
        if (p.dir !== dirs[i]) { if (f - last.get(p) < 3) spins++; last.set(p, f) }
        if (about(p)) out.add(p)
      })
    }
    return { blinks, spins, out: out.size, hour: hour() }
  })()`)
  assert.ok(result.hour < 6)
  assert.ok(result.out > 1, 'Some people stay out late')
  assert.equal(result.blinks, 0)
  assert.equal(result.spins, 0)
})

test('Model Citizen: a cyclist keeps both feet on the pedals and the wheels never slip', async () => {
  const g = await life()
  const lost = g.run(`(() => {
    const lost = []
    for (let ph = 0; ph < 20; ph += .1) {
      const lines = [], numbers = []
      const c = new Proxy({}, { get: (o, key) => key in o ? o[key] : (...n) => { numbers.push(...n.filter(v => typeof v === 'number')); if (key === 'lineTo') lines.push(n) } })
      person(c, 0, 0, S.look, { bike: true, ph, box: true })
      const feet = [-1, 1].every(side => { const [x, y] = pedal(ph, side); return lines.some(([u, v]) => Math.hypot(u - x + 3, v - y + 4.4) < .01) })
      if (!feet || numbers.some(Number.isNaN)) lost.push(ph)
    }
    return lost.length
  })()`)
  assert.equal(lost, 0)
  // Pedals turn with the distance ridden and stay where they are after stopping.
  const [before, rode, after] = g.run(`(() => {
    S.ride = 'bike'; S.q = []; me.ph = 0; me.go = null; me.inp = 1; const x = S.x
    for (let i = 0; i < 20; i++) { S.q = []; step(.02) }
    const turned = me.ph; me.inp = 0; step(.02)
    return [turned, S.x - x, me.ph]
  })()`)
  assert.ok(Math.abs(before * 21 - rode) < .01)
  assert.equal(after, before)
})

test('Model Citizen: every way of travelling arrives, and police fall between walking and running', async () => {
  const g = await life()
  const trip = (ride, run, dt) => g.run(`(() => {
    S.own.licence = 1; S.ride = '${ride}'; running = ${run}; S.st.energy = 90; S.x = 800; me.inp = 0; me.go = 2807; let n = 0
    while (me.go !== null && n < 5000) { S.q = []; S.evAt = 1e9; step(${dt}); n++ }
    return [n * ${dt}, Math.abs(S.x - 2807)]
  })()`)
  // Smooth, slow and uneven screens all reach the door, each faster ride sooner than the last.
  for (const dt of [1 / 120, 1 / 60, 1 / 30, .05]) {
    const trips = [trip('walk', false, dt), trip('walk', true, dt), trip('bike', false, dt), trip('car', false, dt)]
    for (const [, miss] of trips) assert.ok(miss < 5)
    trips.reduce((slow, fast) => { assert.ok(fast[0] < slow[0]); return fast })
  }
  const speeds = g.run(`[0, 1, 2, 3, 4, 5].slice(1).map(heat => {
    S.ride = 'walk'; S.st.energy = 90; S.heat = heat; S.charges = [{ id: 'rob', v: 1 }]; S.x = 3000
    cops = [mob({ k: COP[0], cop: 1 }, 2800)]; me.go = null; S.q = []; const x = cops[0].x; step(.01)
    running = false; const walk = speed(); running = true; return [walk, (cops[0].x - x) / .01, speed()]
  })`)
  for (const [walk, police, run] of speeds) assert.ok(walk < police && police < run)
})

test('Model Citizen: pausing freezes the whole street and resuming carries on', async () => {
  const start = load('model-citizen', { random: seeded(5) })
  await start.advance(200)
  start.find('body').emit('keydown', { key: 'p' })
  assert.equal(start.$('dlg').open, false, 'There is nothing to pause before a life starts')
  assert.equal(start.$('pause').hidden, true)

  const g = await life()
  const street = () => g.run('JSON.stringify([S.t, S.x, S.st, age, holdMsg, me, pet, peds, cops, cars])')
  g.find('[data-go=office]').click()
  await g.advance(500)
  const buttons = ['p', 'P', 'Escape']
  for (const key of ['button', ...buttons]) {
    if (key === 'button') g.$('pause').click()
    else g.key(key)
    assert.equal(g.$('dh').textContent, 'Paused')
    const before = street()
    g.key('ArrowLeft'); g.run('paint()')
    await g.advance(5000)
    assert.equal(street(), before, key + ' left something moving')
    assert.equal(g.$('dlg').open, true)
    // Resume with the button, P, or the cancel event that Escape and the Android back button send.
    if (key === 'button') g.find('[data-on]').click()
    else if (key === 'Escape') g.$('dlg').emit('cancel')
    else g.key('p')
    assert.equal(g.$('dlg').open, false)
    await g.advance(200)
    assert.notEqual(street(), before)
  }
  g.key('p', undefined, { repeat: true })
  assert.equal(g.$('dlg').open, false, 'Holding P must not flicker')
  await g.advance(12000)
  assert.equal(g.run('placeAt(S.x).id'), 'office', 'The trip carries on after pausing')

  // Pausing never replaces a decision or a mini-game.
  g.run("next('arrest'); wanted('rob', 900); paint()")
  const title = g.$('dh').textContent
  g.key('p'); g.key('Escape'); g.$('pause').click(); g.$('dlg').emit('cancel')
  assert.equal(g.$('dh').textContent, title)
  assert.equal(g.$('dlg').open, true)
})

test('Model Citizen: sorting and timing games score play, mistakes and running out of time', async () => {
  const g = await life()
  const finish = async (kind, set, rounds) => {
    g.run(`globalThis.score = null; game('${kind}', '${set}', ${rounds}).then(v => { globalThis.score = v })`)
    await g.advance(50)
  }
  const score = async () => { await g.advance(50); return g.run('score') }
  const answer = () => g.run(`SORT.licence[3].find(q => q[0] === $('it').textContent)[1]`)
  await finish('sort', 'licence')
  for (let i = 0; i < 10; i++) g.key(answer() ? 'ArrowRight' : 'ArrowLeft')
  assert.equal(await score(), 1)
  await finish('sort', 'licence')
  for (let i = 0; i < 10; i++) g.find(`[data-s="${1 - answer()}"]`).click()
  assert.equal(await score(), 0)
  await finish('sort', 'clerk')
  g.key('x')
  g.document.hidden = true
  await g.advance(2000)
  assert.equal(g.$('left').textContent, '26 s')
  g.document.hidden = false
  g.find('[data-s="0"]').click()
  await g.advance(27000)
  assert.ok(await score() <= .1)
  await finish('sort', 'nurse')
  g.find('[data-skip]').click()
  assert.equal(await score(), .5)
  await finish('orders')
  g.$('dlg').emit('click')
  g.find('[data-skip]').click()
  assert.equal(await score(), .5)
  await finish('time', 'crime', 1)
  g.find('[data-skip]').click()
  assert.equal(await score(), .4)
  for (const [offset, expected] of [[0, 1], [.7, .75], [1.4, .3], [3, 0]]) {
    await finish('time', 'gym', 1)
    const mark = () => parseFloat(g.$('mk').style.left)
    const zone = g.$('zn').style.cssText.match(/[\d.]+/g).map(Number)
    let hit = false
    for (let i = 0; i < 400 && !hit; i++) {
      await g.advance(50)
      const off = Math.abs(mark() - zone[0] - zone[1] / 2) / (zone[1] / 2)
      hit = offset === 0 ? off < .34 : offset === .7 ? off >= .34 && off < 1 : offset === 1.4 ? off >= 1 && off < 1.7 : off > 1.8
    }
    if (offset) g.find('[data-hit]').click()
    else { g.key('Enter', undefined, { repeat: true }); g.key('q'); g.key(' '); g.key(' ') }
    await g.advance(600)
    assert.equal(await score(), expected)
  }
  await finish('time', 'mechanic', 2)
  g.find('[data-hit]').click()
  g.find('[data-skip]').click()
  await g.advance(600)
  assert.equal(await score(), .4)
})

test('Model Citizen: rent, eviction, fines, payment plans and warrants follow the calendar', async () => {
  const g = await life()
  const day = n => g.run(`S.t = ${n - 1} * DAY - 1; pass(2)`)
  g.run('S.cash = 500')
  day(8)
  assert.equal(g.run('S.cash'), 360)
  g.run('S.cash = 0'); day(15)
  assert.equal(g.run('S.owed'), 140)
  g.run('S.cash = 150')
  await g.at('home', 12)
  await g.act('owed')
  assert.equal(g.run('S.owed + S.evictOn'), 0)
  g.run('S.cash = 0'); day(22); day(25)
  assert.equal(g.run('S.home'), null)
  assert.equal(g.run('view().h'), 'Evicted')
  await g.at('park', 23, 'S.cash = 100')
  assert.ok(g.labels().includes('bench'))
  g.run(lucky)
  await g.act('bench')
  assert.equal(g.run('S.cash'), 65)
  await g.at('home', 12, 'S.cash = 200')
  await g.act('room')
  assert.equal(g.run('S.home'), 'room')
  g.run('S.cash = 0; settle(300)')
  assert.equal(g.run('S.fines'), 300)
  await g.at('hall', 10, 'S.cash = 400; S.fineBy = day() + 3')
  await g.act('plan')
  assert.equal(g.run('S.fines'), 270)
  await g.act('plan')
  assert.match(g.said(), /paid this week/)
  await g.act('fine')
  assert.equal(g.run('S.fines'), 0)
  g.run('S.fines = 90; S.fineBy = day() - 1'); day(g.run('day()') + 1)
  assert.equal(g.run('S.charges[0].c'), 'skip')
  await g.at('police', 10, 'S.cash = 400; S.heat = 0; S.charges = []')
  await g.act('fine')
  assert.equal(g.run('S.fines'), 0)
})

test('Model Citizen: jobs check qualifications, promote good work and drop absent staff', async () => {
  const g = await life()
  g.run(`globalThis.why = id => jobWhy(id)`)
  assert.match(g.run(`why('mechanic')`), /trade certificate/)
  assert.match(g.run(`why('officer')`), /fitness 25/)
  g.run(`S.sk.fitness = 40; S.edu = { biz: 'real', nursing: 'real', trade: 'real' }; S.record = [{ d: 1, x: 'Fraud', fine: 1, days: 0 }, { d: 1, x: 'Fraud', fine: 1, days: 0 }]`)
  assert.match(g.run(`why('officer')`), /clean record/)
  assert.match(g.run(`why('analyst')`), /Too many/)
  g.run('S.record = []')
  assert.equal(g.run(`why('officer') + why('nurse') + why('barista')`), '')
  g.run(`S.job = { id: 'clerk', lvl: 0, perf: 4.8, last: 1 }`)
  await g.at('garage', 9)
  await g.act('apply')
  assert.match(g.said(), /You leave your old job. You are hired as an apprentice mechanic/)
  g.run(`S.job.perf = 4.8; S.st.energy = 100; S.st.mood = 90; S.st.hygiene = 90`)
  assert.match(g.run('shift(1)'), /promoted to mechanic/)
  assert.match(g.run('S.st.energy = 100; S.did = {}; shift(1)'), /Great shift/)
  assert.match(g.run('S.st.energy = 10; shift(.6)'), /worn out/)
  assert.match(g.run('S.st.energy = 100; S.st.hygiene = 80; S.st.mood = 80; shift(.6)'), /earned\.$/)
  g.run(`S.job.lvl = 2; S.job.perf = 50; S.st.energy = 90`)
  assert.doesNotMatch(g.run('shift(.6)'), /promoted/)
  await g.at('garage', 9, 'S.did = {}; S.st.energy = 5')
  assert.match(g.$('here').textContent, /too tired to work/)
  await g.at('garage', 15, 'S.did = {}; S.st.energy = 90')
  assert.match(g.$('here').textContent, /Shifts start between 7:00 and 12:00/)
  g.run('S.job.last = day() - 3; S.t = day() * DAY - 1; pass(2)')
  assert.equal(g.run('S.job'), null)
  g.run(`S.edu.biz = 'fake'; S.job = { id: 'analyst', lvl: 0, perf: 0, last: 1 }; rnd = () => 0`)
  assert.match(g.run('shift(1)'), /asked about your diploma/)
  assert.equal(g.run('S.charges[0].c + S.job'), 'fakenull')
})

test('Model Citizen: arrest, court and sentencing choices have the stated results', async () => {
  const g = await life()
  const charge = code => g.run(`S.q = []; S.record = []; S.jail = null; S.prob = 0; S.cash = 900; S.job = null; S.st = { health: 90, energy: 90, food: 90, hygiene: 90, mood: 90 }; S.charges = [{ c: 'pick', v: 20 }]; S.heat = 1; ${code}; next('arrest'); view()`)
  const luck = v => g.run(`rnd = () => ${v}`)
  const pick = i => g.run(`answer(${i})`)
  luck(0); charge(''); assert.match(pick(1), /warning/); assert.equal(g.run('S.charges.length'), 0)
  luck(.99); charge(''); assert.match(pick(1), /judge/); assert.equal(g.run('view().h'), 'In court')
  luck(0); charge(''); assert.match(pick(2), /walk away/)
  luck(.99); charge(''); pick(2); assert.equal(g.run('S.charges[1].c'), 'bribe')
  luck(0); charge(`S.ride = 'car'`); assert.match(pick(3), /twist free/); assert.ok(g.run('S.heat') === 2)
  luck(.99); charge(`S.ride = 'bike'; S.st.energy = 10; S.cash = 0`); assert.match(pick(3), /four steps/); assert.match(g.run('view().o[2].no'), /afford/)
  luck(.99); charge(`S.ride = 'walk'; S.cash = 5`); assert.match(g.run('view().o[2].no'), /that much/)
  // A first minor offence can be worked off.
  charge(''); pick(0); pick(0)
  assert.equal(g.run('view().o.length'), 2)
  assert.match(pick(1), /orange vest/)
  assert.equal(g.run('S.record.length'), 1)
  charge(''); pick(0); pick(0); assert.match(pick(0), /side door/)
  luck(0); charge(''); pick(0); assert.match(pick(1), /Not guilty/)
  luck(.99); charge(''); pick(0); assert.equal(pick(1), undefined); assert.equal(g.run('view().h'), 'Guilty')
  luck(0); charge(''); pick(0); assert.match(pick(2), /Not guilty/)
  // A nearly cold case still reaches a verdict.
  charge('S.heat = .05'); pick(0); pick(0); assert.equal(g.run('S.record[0].x'), 'Pickpocketing')
  // Repeat offences, probation, a police job and stolen property all add weight.
  luck(.99)
  charge(`S.record = [1, 2].map(d => ({ d, x: 'Fraud', fine: 1, days: 0 })); S.prob = 99; S.inv.stolen = 50; S.own.car = S.own.hot = 1; S.rel = { rosa: { v: 50, last: 1 }, sam: { v: 90, last: 1 } }; S.partner = 'sam'; S.job = { id: 'officer', lvl: 0, perf: 0, last: 1 }`)
  pick(0); assert.match(g.run('view().p'), /2 convictions.\nYou were on probation/); pick(2)
  assert.ok(g.run('view().o[0].l').startsWith('Serve'))
  assert.equal(g.run('S.job'), null)
  assert.equal(g.run('S.inv.stolen + S.own.car'), 0)
  assert.equal(g.run('S.rel.rosa.v'), 42)
  pick(0); assert.ok(g.run('S.jail.left') > 1)
  charge(`S.charges = [{ c: 'shop', v: 0 }]; S.job = { id: 'nurse', lvl: 0, perf: 0, last: 1 }; S.cash = 0`); pick(0); pick(0)
  assert.equal(g.run('S.job'), null)
  assert.match(g.run('view().o[0].s'), /due within 7 days/)
})

test('Model Citizen: jail passes a day at a time and always ends', async () => {
  const g = await life()
  g.run(`rnd = () => .99; S.rel = { rosa: { v: 10, last: 1 } }; chased = true; S.job = { id: 'barista', lvl: 0, perf: 0, last: 1 }; goJail(12); paint()`)
  await g.advance(100)
  assert.match(g.$('here').textContent, /Harbour Jail/)
  assert.equal(g.$('pad').hidden, true)
  g.find('[data-go=cafe]').click()
  g.$('cv').emit('click', { clientX: 5, clientY: 5 })
  g.key('e')
  g.find('[data-tab=folk]').click(); g.find('[data-find=rosa]').click()
  assert.match(g.said(), /You are in here/)
  for (const id of ['j1', 'j2', 'j3', 'j4', 'j5', 'j6']) { await g.act(id); if (g.$('dlg').open) await g.choose(0) }
  assert.ok(g.run('S.jail.n') === 16)
  for (let i = 0; i < 40 && g.run('!!S.jail'); i++) { await g.act('j1'); while (g.$('dlg').open) await g.choose(0) }
  assert.equal(g.run('S.jail'), null)
  assert.ok(g.run('S.freed') > 10)
  g.run('goJail(3); rnd = () => 0; paint()')
  await g.act('j6')
  assert.equal(g.run('S.jail === null && S.charges[0].c'), 'flee')
  g.run(`S.home = 'room'; S.owed = 0; S.job = { id: 'barista' }; S.q = []; release('Out')`)
  assert.match(g.run('view().p'), /still have somewhere/)
  g.run(`S.owed = 90; S.q = []; release()`)
  assert.match(g.run('view().p'), /owe \$90/)
})

test('Model Citizen: crimes can be seen, go cold, reach a detective or expire', async () => {
  const g = await life()
  g.run(`rnd = () => 0; hook.world = () => ({ eyes: 3, cop: true }); S.job = { id: 'clerk', lvl: 0, perf: 0, last: 1 }`)
  g.run(`S.t = 12 * 60; commit('shop', 0, 40, 'market')`)
  assert.equal(g.run('S.q[0].k + S.job'), 'arrestnull')
  await g.at('market', 12)
  assert.match(g.$('here').textContent, /banned until day/)
  assert.ok(g.run(`riskOf('rob', { eyes: 9, cop: true })`) === .96)
  assert.ok(g.run(`S.sk.stealth = 100; S.heat = 0; riskOf('found', { eyes: 0, cop: false })`) === .04)
  g.run(`S.q = []; hook.world = () => ({ eyes: 0, cop: false }); S.charges = []; S.bans = {}`)
  for (const id of ['rob', 'burgle', 'car', 'smuggle']) assert.equal(g.run(`S.head = null; commit('${id}', 1, 5)`), true)
  g.run(`S.heat = .1; pass(120, { hidden: 1 })`)
  assert.equal(g.run('S.charges.length'), 0)
  assert.equal(g.run('S.cold.length'), 4)
  g.run(`rnd = () => .99`)
  for (const id of ['rob', 'burgle', 'tag']) assert.equal(g.run(`commit('${id}', 1, 5)`), false)
  g.run('S.cold.forEach(c => { c.d = -20 }); S.t = day() * DAY - 1; pass(2)')
  assert.equal(g.run('S.cold.length'), 0)
  const caught = code => g.run(`rnd = () => .99; S.q = []; S.charges = []; S.heat = 0; S.cold = [{ c: 'tax', v: 9, d: day(), seen: 1 }]; S.t = day() * DAY - 1; rnd = () => 0; pass(2); S.q = S.q.filter(q => q.k === 'detective'); view(); ${code}`)
  assert.equal(caught('answer(0); view().h'), 'In court')
  assert.match(caught('answer(1)'), /never are/)
  assert.match(caught('rnd = () => .99; answer(1)'), /photographs/)
  assert.match(caught('answer(2)'), /radio/)
  await g.at('police', 10, `S.cold = [{ c: 'pick', v: 3, d: 1 }]`)
  await g.act('confess')
  assert.equal(g.$('dh').textContent, 'In court')
})

test('Model Citizen: every place offers working actions, honest and otherwise', async () => {
  const g = await life()
  const rich = `S.cash = 20000; S.bank = 400; S.loan = 0; S.st = { health: 80, energy: 95, food: 90, hygiene: 90, mood: 80 }; S.heat = 0; S.charges = []; S.bans = {}; S.did = {}; S.own = {}; S.edu = {}; S.course = null; S.home = 'room'; S.owed = 0; S.fines = 0; S.record = []; S.jail = null; S.gig = null; S.job = null; S.rep = 80; S.sk = { fitness: 40, smarts: 60, charm: 60, stealth: 10 }; S.inv = { groceries: 1, flowers: 1, stolen: 90 }; S.rain = false`
  const variants = [rich, rich + `; S.own = { dog: 1, guitar: 1, bike: 1, car: 1, licence: 1 }; S.job = { id: 'analyst', lvl: 0, perf: 0, last: 1 }; S.loan = 900; S.course = { id: 'biz', n: 9 }; S.home = 'house'; S.heat = 1; S.gig = { to: 'elm', pay: 20, by: 0 }`,
    rich + `; S.own = { car: 1, hot: 1 }; S.course = { id: 'trade', n: 1 }; S.home = null; S.record = [{ d: -30, x: 'Fraud', fine: 1, days: 0 }]; S.lastCrime = -30; S.loan = 100; S.gig = { to: 'park', pay: 20, by: 1e9 }; S.st.energy = 20`]
  const seen = new Set()
  for (const random of [0, .6, .99]) for (const setup of variants) {
    for (const place of g.run('PLACES.map(p => p.id).join()').split(',')) for (const hour of [13, 23]) {
      await g.at(place, hour, setup + `; rnd = () => ${random}`)
      const count = g.run(`actsAt('${place}').length`)
      for (let i = 0; i < count; i++) {
        g.run(`${setup}; S.q = []; S.t = 3 * DAY + ${hour} * 60; globalThis.one = actsAt('${place}')[${i}]; globalThis.was = one.why`)
        const id = g.run('one?.id'), message = g.run(`one && perform(one, ${random})`)
        if (id) seen.add(id)
        if (id && !g.run('was')) assert.equal(typeof message, 'string', place + ' ' + id)
        assert.ok(g.run(`Object.values(S.st).every(v => v >= 0 && v <= 100) && Number.isFinite(S.cash + S.bank)`), place + ' ' + id)
      }
    }
  }
  for (const id of ['work', 'mayor', 'rob', 'burg', 'keep', 'deliver', 'busk', 'walk', 'house', 'study', 'emb', 'fence', 'stealcar', 'clear']) assert.ok(seen.has(id), id)
})

test('Model Citizen: friendship grows into marriage, and neglect ends it', async () => {
  const g = await life({}, 'rnd = () => 0; S.cash = 5000; S.home = "flat";')
  const visit = async (hour = 12) => { await g.at('cinema', hour, `S.st = { health: 90, energy: 90, food: 90, hygiene: 90, mood: 50 }; { const p = peds.find(p => p.id === 'ada'); p.x = S.x + 30; meet(p) }`); await g.advance(200) }
  await visit()
  assert.match(g.$('here').textContent, /Adaeze.*Stranger/)
  await g.act('chat'); assert.match(g.said(), /Adaeze: “/)
  await g.act('chat'); assert.match(g.said(), /talked today/)
  g.run('S.inv.flowers = 1; paint()'); await g.act('gift')
  assert.ok(g.run(`rel('ada').v`) > 15)
  g.run(`rel('ada').v = 50; paint()`); await g.act('askout')
  assert.equal(g.run('S.partner'), 'ada')
  await visit(); await g.act('date'); assert.match(g.said(), /last bite/)
  await g.act('marry'); assert.match(g.said(), /too soon/)
  g.run(`rel('ada').v = 95; paint()`); await g.act('marry')
  assert.equal(g.run('S.married'), true)
  for (const tab of ['folk', 'goals', 'news', 'life']) g.find(`[data-tab=${tab}]`).click()
  g.find('[data-bye]').click()
  assert.equal(g.run('sel'), null)
  g.run(`rnd = () => .99; rel('ada').v = 41; rel('ada').last = 0; S.t = 9 * DAY - 1; pass(2)`)
  assert.equal(g.run('S.partner'), null)
  assert.ok(g.run(`S.q.some(q => q.d.h === 'Adaeze leaves')`))
  g.run(`S.q = []; S.rep = -40; S.did = {}`)
  assert.match(g.run(`personActs(PEOPLE[0]).find(a => a.id === 'chat').run()`), /read about you/)
  assert.match(g.run(`S.st.hygiene = 5; personActs(PEOPLE[0]).find(a => a.id === 'chat').run()`), /shower/)
  assert.match(g.run(`rel('sam').v = 40; rnd = () => .99; personActs(PEOPLE[7]).find(a => a.id === 'askout').run()`), /good friend/)
  for (const who of ['PEOPLE[4]', 'PEOPLE[1]', 'mkStranger()']) for (const r of [0, .99]) assert.equal(typeof g.run(`rnd = () => ${r}; personActs(${who}).find(a => a.crime).run(.5)`), 'string')
  g.run(`rel('theo').v = -30`)
  assert.match(g.run(`personActs(PEOPLE[1]).find(a => a.id === 'chat').why`), /walks away/)
  assert.equal(g.run(`[90, 60, 40, 15, 0, -5].map(relName).join()`), 'Very close,Good friend,Friend,Acquaintance,Stranger,Avoids you')
  assert.equal(g.run(`[80, 40, 20, 0, -20, -90].map(r => (S.rep = r, standing())).join()`), 'Model citizen,Well liked,Good neighbour,Unknown,Distrusted,Notorious')
})

test('Model Citizen: every street event and tax choice resolves', async () => {
  const g = await life()
  for (const luck of [0, .6, .99]) for (const cash of [0, 500]) for (const name of [...g.run('Object.keys(EVENTS).join()').split(','), 'tax', 'detective']) {
    for (let i = 0; i < 4; i++) {
      g.run(`rnd = () => ${luck}; S.cash = ${cash}; S.bank = 200; S.home = ${cash ? '"room"' : 'null'}; S.charges = []; S.heat = 0; S.q = []; S.own.dog = 0; ask('${name}', { w: 900, c: { c: 'burgle', v: 5, d: 1 } }); globalThis.v = view()`)
      if (!g.run(`v.o[${i}] && !v.o[${i}].no`)) continue
      const message = g.run(`answer(${i})`)
      assert.ok(typeof message === 'string' || name === 'detective', name)
    }
  }
  g.run('S.q = []; S.heat = 0; S.charges = []; S.jail = null; S.evAt = 0; S.bank = 500; maybeEvent()')
  assert.equal(g.run('S.q.length'), 1)
  g.run('S.evAt = 0; maybeEvent()')
  assert.equal(g.run('S.q.length'), 1)
  g.run('S.q = []; S.wages = 400; S.jail = null; S.t = 14 * DAY - 1; pass(2)')
  assert.ok(g.run(`S.q.some(q => q.k === 'tax')`))
})

test('Model Citizen: hunger, exhaustion and illness have limits', async () => {
  const g = await life()
  g.run('S.st.food = 0; pass(120)')
  assert.ok(g.run('S.st.health') < 90)
  g.run('S.st.health = 0; after()')
  assert.equal(g.run('view().h'), 'You wake up in hospital')
  g.run('S.q = []; S.cash = 100; S.st.energy = 0; after()')
  assert.match(g.run('view().p'), /\$30 short/)
  g.run('S.q = []; S.cash = 0; S.st.energy = 0; after()')
  assert.doesNotMatch(g.run('view().p'), /short/)
  g.run('S.q = []; rnd = () => 0; S.st.hygiene = 1; S.own.dog = 1; S.cash = 50; S.t = day() * DAY - 1; pass(2)')
  assert.ok(g.run(`S.log.some(l => /fever/.test(l.x))`))
})

test('Model Citizen: police chase a wanted player until they are caught or lost', async () => {
  const g = await life({}, 'rnd = () => .5;')
  await g.at('bank', 13, `wanted('rob', 900); cops[0].x = S.x + 280; cops[0].stun = 0`)
  await g.advance(200)
  assert.equal(g.run('chased'), true)
  assert.equal(g.$('wanted').hidden, false)
  await g.act('dep50')
  assert.match(g.said(), /Run/)
  await g.advance(4000)
  assert.equal(g.$('dh').textContent, 'Stopped by the police')
  g.run('rnd = () => 0; paint()')
  await g.choose(3)
  assert.ok(g.run('cops[0].stun') > 2)
  await g.at('pawn', 13, 'for (const c of cops) { c.stun = 0; c.x = S.x + 200 }')
  await g.advance(50)
  await g.act('hide'); assert.match(g.said(), /Lose them first/)
  g.run('cops.forEach((c, i) => { c.x = i % 2 ? 30 : WORLD - 30; c.stun = 0; c.dir = i % 2 ? -1 : 1 }); S.x = 3000')
  await g.advance(1500)
  await g.at('pawn', 23, 'S.heat = .5; for (const c of cops) c.x = 200')
  await g.advance(100)
  g.run('chased = false')
  await g.act('hide'); assert.match(g.said(), /Nobody is looking/)
  await g.advance(200)
  assert.equal(g.run('cops.length'), 1)
  await g.at('garage', 13, `S.own = { car: 1 }; S.ride = 'car'; rideSeen = -999; cops[0].x = S.x + 60`)
  g.key('ArrowRight'); await g.advance(300); g.find('body').emit('keyup', { key: 'ArrowRight' })
  assert.equal(g.run('S.charges[0].c'), 'drive')
  await g.at('garage', 13, `S.charges = []; S.heat = 0; S.own = { car: 1, hot: 1 }; rideSeen = -999; cops[0].stun = 0; cops[0].x = S.x - 60; me.go = S.x - 300`)
  await g.advance(300)
  assert.equal(g.run('S.charges[0].c'), 'hot')
  g.run(`rnd = () => 0; S.charges = []; S.heat = 4; S.q = []; S.ride = 'walk'; perform({ t: 60, m: 'x' })`)
  assert.equal(g.run('S.q[0].k'), 'arrest')
})

test('Model Citizen: controls, scenes and settings respond', async () => {
  const g = await life({ narrow: true })
  g.media['(max-width:760px)'].matches = false; g.media['(max-width:760px)'].emit('change')
  g.media['(max-width:760px)'].matches = true; g.media['(max-width:760px)'].emit('change')
  const x = () => g.run('S.x')
  for (const [key, sign] of [['ArrowLeft', -1], ['d', 1], ['A', -1]]) {
    const before = x(); g.key(key); await g.advance(300); g.find('body').emit('keyup', { key })
    assert.equal(Math.sign(x() - before), sign)
  }
  g.key('ArrowLeft'); g.key('ArrowRight'); g.find('body').emit('keyup', { key: 'ArrowRight' })
  assert.equal(g.run('me.inp'), -1)
  g.window.emit('blur'); assert.equal(g.run('me.inp'), 0)
  g.key('Shift'); assert.equal(g.run('running'), true)
  g.key('ArrowRight'); await g.advance(200); g.find('body').emit('keyup', { key: 'ArrowRight' })
  g.find('body').emit('keyup', { key: 'Shift' }); assert.equal(g.run('running'), false)
  g.key('ArrowRight', undefined, { metaKey: true }); g.key('ArrowRight', g.$('name')); g.key('Tab')
  assert.equal(g.run('me.inp'), 0)
  g.$('run').click(); assert.equal(g.$('run').getAttribute('aria-pressed'), 'true')
  // Tap the street, then a person.
  await g.at('market', 12, 'for (const p of peds) p.x = 60; cam = S.x - 400')
  g.$('talk').click(); assert.match(g.said(), /Nobody is close/)
  g.$('cv').emit('click', { clientX: 200, clientY: 100 }); assert.ok(g.run('me.go') < x())
  g.run('peds[0].x = S.x + 40; peds[3].x = S.x + 46; me.go = null')
  g.$('cv').emit('click', { clientX: 440 + (g.run('S.x - cam') - 400), clientY: 320 })
  assert.ok(g.run('sel !== null'))
  g.$('cv').emit('click', { clientX: 900, clientY: 100 }); assert.equal(g.run('sel'), null)
  g.run('me.go = null; peds[0].x = S.x + 40'); g.key('e'); assert.equal(g.run('sel.id'), 'rosa')
  g.run('S.x += 400; me.go = null'); await g.advance(100); assert.equal(g.run('sel'), null)
  await g.at('park', 3); g.find('[data-tab=folk]').click(); g.find('[data-find=rosa]').click(); assert.match(g.said(), /at home/)
  await g.at('park', 12); g.find('[data-find=rosa]').click(); assert.equal(g.run('sel.id'), 'rosa')
  // Travel modes.
  g.run('S.own = { bike: 1, car: 1, dog: 1 }; S.gig = { to: "bank", pay: 5, by: 9 }; S.job = { id: "barista", lvl: 0, perf: 0, last: 1 }; sel = null')
  await g.advance(200)
  for (const mode of ['bike', 'car', 'walk']) { g.$('ride').click(); assert.equal(g.run('S.ride'), mode); g.run('me.go = S.x + 200'); await g.advance(200) }
  g.run('S.own.licence = 1'); g.$('ride').click(); g.$('ride').click()
  assert.match(g.find('#stops .parcel').textContent, /Bank/)
  // Every scene, by day, at night, in the rain and with each haircut.
  for (const place of g.run('PLACES.map(p => p.id).join()').split(',')) for (const hour of [2, 6, 12, 19, 23]) await g.at(place, hour, `S.rain = ${hour === 19}; S.look.hair = LOOK.hair[1][${hour} % 6]; S.own.hot = ${hour === 2 ? 1 : 0}; peds.slice(0, 6).forEach((p, i) => { p.x = S.x + i * 20 })`)
  g.run('viewT = S.t - 3 * DAY'); await g.advance(100)
  g.run('cars[0].x = WORLD + 600; cars[1].x = -600; peds[0].x = 10; peds[1].x = WORLD; pet.x = S.x + 2000'); await g.advance(200)
  // Arrow keys move between tabs without walking.
  g.find('[data-tab=here]').focus(); g.key('ArrowRight', g.find('[data-tab=here]')); assert.equal(g.$('deck').dataset.v, 'life')
  g.key('ArrowLeft', g.find('[data-tab=life]')); g.key('Home', g.find('[data-tab=life]')); assert.equal(g.$('deck').dataset.v, 'here')
  // Sound, panels and starting again.
  g.find('[data-tab=life]').click()
  g.run(`S.record = [{ d: 1, x: 'Fraud', fine: 9, days: 2 }, { d: 1, x: 'Fraud', fine: 9, days: 0 }]; S.fines = 40; S.prob = 99; S.edu = { biz: 'fake', trade: 'real' }; S.course = { id: 'nursing', n: 1 }; S.inv = { groceries: 1, flowers: 2, stolen: 5 }; S.owed = 5; S.loan = 50; S.own.guitar = 1; paint()`)
  assert.match(g.$('panel').textContent, /\(fake\).*On probation/)
  g.run('S.home = null; html = {}; paint()'); assert.match(g.$('panel').textContent, /sleep in the park/)
  g.find('[data-do=mute]').click(); assert.match(g.$('panel').textContent, /sound on/); g.find('[data-do=mute]').click()
  g.$('panel').click(); g.$('tabs').click(); g.$('stops').click(); g.$('here').click(); g.$('dlg').click(); g.$('dlg').emit('cancel')
  g.document.hidden = true; g.document.emit('visibilitychange'); g.window.emit('pagehide'); g.document.hidden = false; g.document.emit('visibilitychange')
  g.find('[data-do=reset]').click(); assert.match(g.find('[data-do=reset]').textContent, /Press again/)
  assert.ok(g.storage.has(KEY))
  g.find('[data-do=reset]').click(); await g.advance(200)
  assert.equal(g.$('start').hidden, false)
  assert.equal(g.storage.has(KEY), false)
  assert.equal(await g.run('doAct(999)'), undefined)
})

test('Model Citizen: sounds play when audio is available and never block play', async () => {
  const played = []
  class AudioContext {
    currentTime = 0; state = 'suspended'
    resume() { this.state = 'running' }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: x => x } }
    createOscillator() { return { frequency: {}, connect: x => x, start() { played.push(this.type) }, stop() {} } }
  }
  const g = await life({ extra: { AudioContext }, calm: true })
  g.run(`hook.sfx('door'); hook.sfx('win'); hook.sfx('none'); wake()`)
  assert.ok(played.includes('square') && played.includes('triangle'))
  g.run(`globalThis.score = null; game('time', 'crime', 1).then(v => { score = v })`)
  await g.advance(200); g.find('[data-skip]').click()
  const silent = await life()
  silent.run(`hook.sfx('click')`)
})

test('Model Citizen: random lives never crash or get stuck', async () => {
  for (let seed = 1; seed <= 6; seed++) {
    const random = seeded(seed * 977)
    const g = await life({ random, narrow: seed % 2 === 0 }, `S.seed = ${seed * 31}; S.evAt = 0; S.cash = ${seed * 300};`)
    let stuck = 0, last = -1
    for (let i = 0; i < 260; i++) {
      const open = g.$('dlg').open
      const buttons = g.document.querySelectorAll(open ? '#dlg button' : '#here [data-a]').filter(b => !b.disabled && b.getAttribute('aria-disabled') !== 'true')
      if (open || random() < .6) { if (buttons.length) buttons[Math.floor(random() * buttons.length)].click(); else assert.ok(!open, 'dialog without a way out') }
      else g.document.querySelectorAll('[data-go]')[Math.floor(random() * 15)].click()
      await g.advance(open ? 50 : 400)
      const t = g.run('S.t')
      stuck = t === last ? stuck + 1 : 0; last = t
      assert.ok(stuck < 60, 'time stopped on day ' + g.run('day()'))
      assert.ok(g.run('Object.values(S.st).concat(Object.values(S.sk)).every(v => v >= 0 && v <= 100) && Number.isFinite(S.cash) && S.cash >= -1 && S.bank >= -1 && Math.abs(S.rep) <= 100'))
    }
    JSON.parse(g.storage.get(KEY))
  }
})

test('Model Citizen: theme, blocked storage and visit counting match the other games', async () => {
  const g = load('model-citizen')
  const dark = () => g.document.documentElement.getAttribute('data-dark') !== undefined
  g.$('theme').click(); assert.equal(dark(), true)
  g.$('theme').click(); assert.equal(dark(), false)
  const system = g.media['(prefers-color-scheme: dark)']
  system.matches = true; system.emit('change'); assert.equal(dark(), true)
  g.$('theme').click(); assert.equal(g.storage.get('games-theme'), 'light')
  g.window.emit('storage', { key: 'other' }); assert.equal(dark(), false)
  g.storage.set('games-theme', 'dark'); g.window.emit('storage', { key: 'games-theme' }); assert.equal(dark(), true)
  g.storage.clear(); g.window.emit('storage', {}); g.window.emit('pageshow')
  const blocked = await life({ blocked: true })
  blocked.$('theme').click()
  assert.equal(blocked.run('S.name'), 'Alex')
  checkCounter(visit => load('model-citizen', { visit }), '/model-citizen.html')
})
