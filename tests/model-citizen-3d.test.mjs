import test from 'node:test'
import assert from 'node:assert/strict'
import { load } from './dom.mjs'
import { checkCounter } from './analytics.mjs'

const KEY = 'model-citizen-3d-save-v1'
function seeded(seed) {
  return () => { seed = seed * 16807 % 2147483647; return seed / 2147483647 }
}
function open(options = {}) {
  const g = load('model-citizen-3d', { random: seeded(7), ...options })
  g.at = async (place, hour, code = '') => {
    g.run(`S.t = Math.floor(S.t / DAY) * DAY + ${hour} * 60; viewT = S.t; hook.jump('${place}'); S.q = []; sel = null; ${code}; paint()`)
    await g.advance(50)
  }
  g.said = () => g.$('say').textContent
  g.act = async id => {
    const button = g.document.querySelectorAll('#here [data-a]').find(el => el.dataset.a.split(':')[1] === id)
    assert.ok(button, 'No action ' + id)
    button.click()
    await g.advance(50)
  }
  return g
}
async function life(options = {}, setup = '') {
  const g = open(options)
  await g.advance(200)
  g.$('maker').emit('submit')
  // Events are scheduled by hand so each test sees only what it asks for.
  g.run('S.seed = 11; S.evAt = 1e9;' + setup)
  await g.advance(400)
  g.labels = () => g.document.querySelectorAll('#here [data-a]').map(el => el.dataset.a.split(':')[1])
  g.choose = async i => { g.find(`#dlg [data-o="${i}"]`).click(); await g.advance(50) }
  g.key = (key, target = g.find('body'), extra = {}) => target.emit('keydown', { key, ...extra })
  return g
}
const lucky = 'rnd = () => 0;'

test('Model Citizen 3D: create a character, walk to a job, work and get paid', async () => {
  const g = open({ random: seeded(3) })
  await g.advance(300)
  assert.equal(g.$('deck').hidden, true)
  g.$('looks').emit('change', { target: { name: 'hair', value: 'curls' } })
  g.$('name').value = ' Robin '
  g.$('maker').emit('submit')
  assert.equal(g.run('S.name + S.look.hair'), 'Robincurls')
  assert.match(g.said(), /Welcome to Harbour, Robin/)
  g.run('S.evAt = 1e9')
  g.find('[data-tab=map]').click()
  g.find('#panel [data-go=cafe]').click()
  assert.match(g.said(), /Heading to Rosa’s Café/)
  await g.advance(12000)
  // Arriving opens the list of things to do there.
  assert.equal(g.run('here'), 'cafe')
  assert.equal(g.$('deck').dataset.v, 'here')
  await g.act('apply')
  assert.equal(g.run('S.job.id'), 'barista')
  g.act('work')
  await g.advance(100)
  // Fill each order in the right sequence, after one wrong ingredient.
  g.find('#dlg [data-i="' + g.run(`Object.values(DRINKS).flat().find(x => x !== $('tk').querySelectorAll('li').find(li => li.className !== 'ok').textContent)`) + '"]').click()
  for (let i = 0; i < 40 && g.run('busy'); i++) {
    const next = g.document.querySelectorAll('#tk li').find(li => li.className !== 'ok')
    g.find(`#dlg [data-i="${next.textContent}"]`).click()
    await g.advance(50)
  }
  assert.match(g.said(), /earned/)
  assert.ok(g.run('S.cash') > 180)
  g.window.emit('pagehide')
  const again = load('model-citizen-3d', { storage: g.storage })
  await again.advance(100)
  assert.deepEqual(JSON.parse(again.run('JSON.stringify([S.name, S.job.id, S.sum.shifts])')), ['Robin', 'barista', 1])
})

test('Model Citizen 3D: every place and garden gnome can be reached on foot, by bike or by car', async () => {
  const g = await life({}, 'S.own = { bike: 1, car: 1, licence: 1 };')
  const travel = code => g.run(`${code}; { let n = 0; while (me.go && n++ < 6000) { S.q = []; S.evAt = 1e9; for (const k in S.st) S.st[k] = 80; step(1 / 30) } }`)
  for (const [ride, near] of [['walk', 2], ['bike', 2], ['car', 9]]) {
    g.run(`hook.jump('home'); S.ride = '${ride}'; [S.x, S.z] = nearest(-47, 1, ${ride === 'car' ? 'DRIVE' : 'WALK'})`)
    for (const id of g.run('PLACES.map(p => p.id).join()').split(',')) {
      travel(`go('${id}')`)
      assert.ok(g.run(`hypot(DOORS['${id}'][0] - S.x, DOORS['${id}'][1] - S.z)`) < near, ride + ' to ' + id)
    }
  }
  g.run(`hook.jump('home')`)
  for (let i = 0; i < 5; i++) travel(`travel(...GNOMES[${i}])`)
  assert.equal(g.run('Object.keys(S.gnomes).length'), 5)
  // Streets, yards and the edge of town are all somewhere.
  for (const [x, z] of [[0, 0], [-37, 30], [0, 60], [-60, 25], [0, 30], [-125, -80], [0, 100]]) assert.ok(g.run(`street(${x}, ${z})`))
})

test('Model Citizen 3D: police follow what they can see, arrest on contact and lose the trail', async () => {
  const g = await life({}, 'rnd = () => .5;')
  const steps = (n, code = '') => g.run(`for (let i = 0; i < ${n}; i++) { S.evAt = 1e9; for (const k in S.st) S.st[k] = 80; step(1 / 30); ${code} }`)
  await g.at('bank', 13, `wanted('rob', 900); cops[0].x = S.x + 9; cops[0].z = S.z; cops[0].stun = 0; S.gig = { to: 'elm', pay: 5, by: 1e9 }`)
  await g.advance(200)
  assert.equal(g.run('chased'), true)
  assert.equal(g.$('wanted').hidden, false)
  await g.act('dep50')
  assert.match(g.said(), /Run/)
  await g.advance(4000)
  assert.equal(g.$('dh').textContent, 'Stopped by the police')
  assert.equal(g.run('S.q.length'), 1)
  g.run('rnd = () => 0; paint()')
  await g.choose(3)
  assert.ok(g.run('cops[0].stun') > 2)
  await g.at('pawn', 13, 'for (const c of cops) { c.stun = 0; c.x = S.x + 12; c.z = S.z }')
  await g.advance(50)
  await g.act('hide'); assert.match(g.said(), /Lose them first/)
  // A wall between you and an officer hides you from them.
  assert.equal(g.run('sees(0, 5, 0, -40)'), false)
  assert.equal(g.run('sees(-20, 2, 20, 2)'), true)
  // Out of sight, the search fades and the case goes cold.
  await g.at('elm', 23, `S.charges = [{ c: 'pick', v: 9 }]; S.heat = .4; for (const c of cops) { c.x = 100; c.z = 60 }`)
  steps(500, 'for (const c of cops) if (gap(c, S) < 60) { c.x = 100; c.z = 60 }')
  assert.equal(g.run('S.charges.length'), 0)
  // Serious crimes bring patrol cars, which drop officers near you and then leave.
  await g.at('park', 13, `S.charges = [{ c: 'rob', v: 9 }]; S.heat = 5; alarm = 0; S.q = []`)
  steps(1500, 'S.q = []; S.heat = 5; for (const c of cops) if (!c.car && !c.chase) c.stun = 1')
  assert.ok(g.run('cops.some(c => c.car)'))
  assert.ok(g.run('cops.length') > 3)
  steps(3, 'S.heat = 0; S.charges = []; cops.forEach((c, i) => { if (i > 1) c.x = -110 })')
  assert.equal(g.run('cops.length'), 2)
  // Driving: no licence, a stolen car, being boxed in, and people diving clear.
  const drive = code => `S.charges = []; S.heat = 0; S.q = []; hook.jump('garage'); S.own = { car: 1 }; S.ride = 'car'; S.x = 60; S.z = 0; S.a = -PI / 2; me.v = 9; rideSeen = -999; for (const c of cars) c.x = 500; for (const p of peds) p.z = 60; cops = cops.slice(0, 2); cops[0].stun = 0; cops[0].x = 50; cops[0].z = 5; ${code}`
  g.run(drive('')); steps(3)
  assert.equal(g.run('S.charges[0].c'), 'drive')
  g.run(drive('S.own.hot = 1')); steps(3)
  assert.equal(g.run('S.charges[0].c'), 'hot')
  g.run(drive(`wanted('car', 5); cops.push({ car: 1, x: 63, z: 0, a: -PI / 2, v: 0 })`)); steps(200, 'me.v = 0; cops[0].stun = 1; if (S.q.length) break')
  assert.equal(g.run('S.q[0].k'), 'arrest')
  g.run(drive('S.own.licence = 1; me.v = 12; reckless = -99; const p = peds[0]; p.x = 55; p.z = 0; p.wait = 9; rnd = () => 0')); steps(3)
  assert.ok(g.run('peds[0].dive') > 0)
  assert.equal(g.run('S.charges[0].c'), 'reckless')
  g.run(`rnd = () => 0; S.charges = []; S.heat = 4; S.q = []; S.ride = 'walk'; perform({ t: 60, m: 'x' })`)
  assert.equal(g.run('S.q[0].k'), 'arrest')
  // A conviction takes a stolen car and leaves you on foot.
  g.run(`S.q = []; S.jail = null; S.own = { car: 1, hot: 1 }; S.ride = 'car'; S.charges = [{ c: 'hot', v: 0 }]; convict(1)`)
  assert.equal(g.run('S.ride + S.own.car'), 'walk0')
})

test('Model Citizen 3D: driving steers, crashes, parks and can start with someone else’s car', async () => {
  const g = await life({}, `S.own = { car: 1, bike: 1, licence: 1 }; for (const c of cars) c.x = 500;`)
  const hold = async (key, ms) => { g.key(key); await g.advance(ms); g.find('body').emit('keyup', { key }) }
  g.run(`S.at = { car: [-50, 0, PI / 2], bike: [-20, 5, 0] }; S.x = -49; S.z = 2`); await g.advance(150)
  assert.equal(g.$('ride').textContent, 'Drive')
  g.$('ride').click(); assert.equal(g.run('S.ride'), 'car')
  g.run('for (const p of peds) p.z = 60')
  await hold('w', 1500); assert.ok(g.run('me.v') > 8); assert.ok(g.run('S.x') > -45)
  const a = g.run('S.a'); g.key('w'); await hold('d', 400); assert.ok(g.run('S.a') < a); g.find('body').emit('keyup', { key: 'w' })
  g.key('s'); await g.advance(2500); assert.ok(g.run('me.v') < 0); g.window.emit('blur')
  await g.advance(3000); assert.equal(g.run('me.v'), 0)
  g.run('S.x = 0; S.z = -9.5; S.a = PI; me.v = 20; S.st.health = 90'); await g.advance(600)
  assert.ok(g.run('S.st.health') < 90); assert.match(g.said(), /bonnet/)
  g.run('S.x = 0; S.z = 30; S.a = 0; me.v = 10'); await g.advance(200); assert.ok(g.run('me.v') < 10)
  g.run('S.x = 20; S.z = 0; S.a = PI / 2; me.v = 0; cars[0].x = 21; cars[0].z = 0; cars[0].v = 0'); await g.advance(100)
  g.key('r'); assert.equal(g.run('S.ride'), 'walk'); assert.ok(g.run('S.at.car.length') === 3)
  g.run('hook.jump("hospital")'); await g.advance(150)
  assert.match(g.$('ride').textContent, /Find car/); g.$('ride').click(); assert.match(g.said(), /Your car is on/)
  g.run(`S.x = -20; S.z = 4; me.go = null`); g.$('ride').click(); assert.equal(g.run('S.ride'), 'bike')
  await hold('d', 600); assert.ok(g.run('me.ph') > 0); g.$('ride').click(); assert.equal(g.run('S.ride'), 'walk')
  // Take a parked car from the promenade.
  g.run(`S.own = {}; S.at = {}; S.x = BAYS[0][0] + 2; S.z = BAYS[0][1]; rnd = () => .99; sel = null; here = ''; paint()`)
  await g.advance(400); await g.act('joy'); g.find('[data-skip]')?.click(); await g.advance(900)
  assert.equal(g.run('S.ride + S.own.hot'), 'car1')
  g.$('ride').click(); g.run('S.at.car = [S.x, S.z, 0]'); g.$('ride').click(); assert.match(g.said(), /Officers know/)
  g.$('ride').click(); g.run('S.own.hot = 0; S.own.licence = 0; S.at.car = [S.x, S.z, 0]'); g.$('ride').click(); assert.match(g.said(), /no licence/)
})

test('Model Citizen 3D: keys, touch, camera, map and settings respond', async () => {
  const g = await life({ narrow: true, coarse: true, webgl: true })
  assert.match(g.said(), /Use the stick/)
  const cv = g.$('cv'), point = (el, type, x, y, extra = {}) => el.emit(type, { pointerId: 1, clientX: x, clientY: y, ...extra })
  const where = () => g.run('[S.x, S.z]').map(Number)
  // Movement follows the camera, so the same key goes a different way after turning.
  await g.at('park', 12, 'S.x = 0; S.z = 0; for (const p of peds) p.z = -60; cam.yaw = 0; cam.hold = 99')
  for (const [key, axis, sign] of [['ArrowUp', 1, 1], ['s', 1, -1], ['A', 0, 1], ['ArrowRight', 0, -1]]) {
    const before = where()[axis]; g.key(key); await g.advance(300); g.find('body').emit('keyup', { key })
    assert.equal(Math.sign(where()[axis] - before), sign, key)
  }
  const yaw = g.run('cam.yaw'); g.key('q'); await g.advance(200); g.find('body').emit('keyup', { key: 'q' }); assert.ok(g.run('cam.yaw') > yaw)
  g.key('e'); await g.advance(400); g.find('body').emit('keyup', { key: 'e' }); assert.ok(g.run('cam.yaw') < yaw)
  g.key('Shift'); assert.equal(g.run('running'), true); g.key('ArrowUp'); await g.advance(400); assert.ok(g.run('me.v') > 6)
  g.find('body').emit('keyup', { key: 'Shift' }); g.window.emit('blur'); assert.equal(g.run('running || me.iy'), 0)
  g.key(' '); await g.advance(100); assert.ok(g.run('me.y') > 0); await g.advance(1000); assert.equal(g.run('me.y'), 0)
  g.key('w', undefined, { metaKey: true }); g.key('w', g.$('name')); g.key('Tab'); g.key('t', undefined, { repeat: true }); assert.equal(g.run('me.iy'), 0)
  g.$('run').click(); assert.equal(g.$('run').getAttribute('aria-pressed'), 'true')
  // The stick, dragging, zooming and tapping.
  const stick = g.$('stick'), before = where()
  point(stick, 'pointermove', 0, 0); point(stick, 'pointerdown', 550, 10); point(stick, 'pointermove', 550, 0); await g.advance(300); point(stick, 'pointerup', 0, 0)
  assert.notDeepEqual(where(), before); assert.equal(g.run('me.iy'), 0)
  point(cv, 'pointermove', 5, 5); point(cv, 'pointerdown', 100, 100); point(cv, 'pointermove', 200, 130); const turned = g.run('cam.yaw'); point(cv, 'pointermove', 300, 130); point(cv, 'pointerup', 9, 9, { pointerId: 2 }); point(cv, 'pointerup', 300, 130)
  assert.ok(g.run('cam.yaw') < turned); assert.equal(g.run('me.go'), null)
  point(cv, 'pointerdown', 1, 1); cv.emit('pointercancel'); cv.emit('wheel', { deltaY: 200 }); assert.ok(g.run('cam.dist') > 7.5)
  const press = async (x, y) => { point(cv, 'pointerdown', x, y); point(cv, 'pointerup', x, y); await g.advance(50) }
  const look = async code => { g.run(`S.x = 0; S.z = 0; S.a = 0; me.go = null; sel = null; cam.pitch = .26; cam.dist = cam.d = 7.5; cam.hold = 99; for (const p of peds) { p.x = 0; p.z = -60 } ${code}`); await g.advance(50) }
  const onto = (x, y, z) => g.run(`(([a, b]) => [a * W, b * H])(project(${x}, ${y}, ${z}))`)
  await look('cam.yaw = PI; S.z = 0'); await press(...onto(2, 0, -3)); assert.ok(g.run('hypot(me.go.x - 2, me.go.z + 3)') < 1.5)
  await look('cam.yaw = PI; S.z = -4'); await press(...onto(...g.run('[DOORS.hall[0], 3, -10.5]'))); assert.equal(g.run('me.dest'), 'hall')
  await look('cam.yaw = PI / 2; S.z = 2; Object.assign(peds[0], { x: 6, z: 2, wait: 99 })'); await press(...onto(6, 1, 2)); assert.equal(g.run('sel.id'), 'rosa')
  await g.advance(3000); assert.ok(g.run('gap(sel, S)') < 3); await g.advance(200)
  g.find('[data-bye]').click(); assert.equal(g.run('sel'), null)
  await look('cam.yaw = PI / 2'); await press(550, 1); assert.equal(g.run('me.go'), null)
  // Talking, finding people and the map.
  g.key('t'); assert.match(g.said(), /Nobody is close/); g.run('Object.assign(peds[0], { x: S.x + 5, z: S.z })'); g.$('talk').click(); assert.equal(g.run('sel.id'), 'rosa')
  g.run('peds[0].x += 60; me.go = null'); await g.advance(100); assert.equal(g.run('sel'), null)
  await g.at('park', 3); g.find('[data-tab=folk]').click(); g.find('[data-find=rosa]').click(); assert.match(g.said(), /at home/)
  await g.at('park', 12); g.find('[data-find=rosa]').click(); assert.equal(g.run('sel.id'), 'rosa')
  g.key('m'); assert.equal(g.$('deck').dataset.v, 'map'); await g.advance(200)
  const map = g.find('[data-map]'); g.run('me.go = null'); g.$('panel').emit('click', { target: map, clientX: 330, clientY: 290 }); assert.ok(g.run('me.go !== null && sel === null'))
  g.run('[S.x, S.z] = DOORS.home; here = "home"'); g.$('panel').emit('click', { target: map, clientX: g.run('(DOORS.bank[0] - X0) / NX') * 1100, clientY: g.run('(DOORS.bank[1] - Z0) / NZ') * 420 }); assert.equal(g.run('me.dest'), 'bank')
  g.key('m'); assert.equal(g.$('deck').dataset.v, 'here'); g.key('f'); assert.ok(g.document.activeElement); g.key('Escape')
  g.run('here = "bank"; go("bank")'); assert.equal(g.$('deck').dataset.v, 'here')
  // Every place by day, at night and in the rain, with each haircut and vehicle.
  g.run(`S.own = { bike: 1, car: 1, dog: 1, hot: 0 }; S.job = { id: 'barista', lvl: 0, perf: 0, last: 1 }`)
  for (const place of g.run('PLACES.map(p => p.id).join()').split(',')) for (const hour of [2, 6, 12, 19, 23]) await g.at(place, hour, `S.rain = ${hour === 19}; S.look.hair = LOOK.hair[1][${hour} % 6]; S.gig = { to: 'bank', pay: 5, by: 1e9, fare: ${hour === 12 ? 1 : 0} }; S.ride = ['walk', 'bike', 'car'][${hour} % 3]; S.at = { car: [S.x + 4, S.z, 0], bike: [S.x, S.z + 1, 0] }; cam.hold = ${hour % 2}; me.v = ${hour % 3 ? 0 : 3}; peds.slice(0, 8).forEach((p, i) => { p.x = S.x + i; p.z = S.z + 2 }); if (${hour === 23}) { wanted('pick', 1); cops[0].x = S.x + 6; cops[0].z = S.z; cops.push({ car: 1, x: S.x + 20, z: 0, a: 0, v: 0 }) } else { S.charges = []; S.heat = 0 }`)
  g.run('viewT = S.t - 3 * DAY; inside = true; pet.x = S.x + 200; peds[9].x = S.x + 100; S.ride = "walk"'); await g.advance(200)
  // Slow frames lower the quality in steps instead of stuttering.
  g.run('for (let i = 0; i < 200; i++) pace(60)'); assert.equal(g.run('level'), 0); await g.advance(100)
  cv.emit('webglcontextlost'); cv.emit('webglcontextrestored')
  // Arrow keys move between tabs without walking.
  g.find('[data-tab=here]').focus(); g.key('ArrowRight', g.find('[data-tab=here]')); assert.equal(g.$('deck').dataset.v, 'map')
  g.key('ArrowLeft', g.find('[data-tab=map]')); g.key('Home', g.find('[data-tab=map]')); assert.equal(g.$('deck').dataset.v, 'here')
  // Sound, panels and starting again.
  g.find('[data-tab=life]').click()
  g.run(`S.q = []; S.record = [{ d: 1, x: 'Fraud', fine: 9, days: 2 }, { d: 1, x: 'Fraud', fine: 9, days: 0 }]; S.fines = 40; S.prob = 99; S.edu = { biz: 'fake', trade: 'real' }; S.course = { id: 'nursing', n: 1 }; S.inv = { groceries: 1, flowers: 2, stolen: 5 }; S.owed = 5; S.loan = 50; S.own.guitar = 1; paint()`)
  assert.match(g.$('panel').textContent, /\(fake\).*On probation/)
  g.run('S.home = null; html = {}; paint()'); assert.match(g.$('panel').textContent, /sleep in the park/)
  g.find('[data-do=mute]').click(); assert.match(g.$('panel').textContent, /sound on/); g.find('[data-do=mute]').click()
  g.$('panel').click(); g.$('tabs').click(); g.$('here').click(); g.$('dlg').click(); g.$('dlg').emit('cancel')
  g.document.hidden = true; g.document.emit('visibilitychange'); g.window.emit('pagehide'); g.document.hidden = false; g.document.emit('visibilitychange')
  g.find('[data-do=reset]').click(); assert.match(g.find('[data-do=reset]').textContent, /Press again/)
  assert.ok(g.storage.has(KEY))
  g.find('[data-do=reset]').click(); await g.advance(200)
  assert.equal(g.$('start').hidden, false)
  assert.equal(g.storage.has(KEY), false)
  assert.equal(await g.run('doAct(999)'), undefined)
})

test('Model Citizen 3D: the town, its people and the cell are built from finished shapes', async () => {
  const tall = { width: 390, height: 440, left: 0, top: 0 }
  const g = open({ webgl: true, calm: true })
  g.$('scene').getBoundingClientRect = () => tall; g.run('size()')
  await g.advance(200)
  assert.ok(g.run('parts.tube.i') > 10, 'the character screen shows a figure')
  g.$('name').value = '  '; g.$('maker').emit('submit'); g.run('S.evAt = 1e9'); assert.equal(g.run('S.name'), 'Alex')
  // Every corner of every shape has a place, a direction and a colour, and stays near the ground.
  assert.ok(g.run(`[M => town(M), ...Object.values(SHAPE)].every(fn => { const M = mesh(); fn(M); return M.v.length && M.v.length % 42 === 0 && M.v.every(Number.isFinite) })`))
  const count = k => g.run(`parts.${k}.i`)
  await g.at('park', 13, `S.own = { car: 1, dog: 1, bike: 1, hot: 1 }; S.ride = 'car'; me.v = 5; me.go = null; S.gig = { to: 'elm', pay: 9, by: 1e9, fare: 1 }; S.at.bike = [S.x + 3, S.z, 0]; peds.forEach((p, i) => { p.x = S.x + i - 9; p.z = S.z + 6 })`)
  assert.ok(count('car') > 5 && count('ring') > 1 && count('gnome') > 0)
  g.run('S.gnomes = { 0: 1, 1: 1, 2: 1, 3: 1, 4: 1 }; S.ride = "walk"; S.at.car = [S.x + 5, S.z, 0]; S.rain = 1; paint()'); await g.advance(100)
  assert.equal(count('gnome'), 0); assert.ok(count('drop') > 100)
  g.run('S.q = []; sel = peds[0]; html = {}; paint(); portraits($("panel"))'); assert.ok(count('ball') > 5)
  g.run(`goJail(12); S.jail.left = 2; paint()`); await g.advance(200)
  assert.ok(count('cube') >= 10, 'days served are scratched on the wall'); assert.equal(count('car'), 0)
  g.run('go("cafe"); S.jail = null; S.q = []; ask("nothing", {})'.replace('ask("nothing", {})', '0')); await g.advance(100)
  // A shader that fails to compile says why.
  const broken = open({ webgl: true }), said = []
  broken.run('globalThis.note = null'); broken.run('gl.getProgramParameter = () => false; gl.getProgramInfoLog = () => ""; gl.getAttachedShaders = () => [1]; gl.getShaderInfoLog = () => "line 3"')
  broken.run('console = { error: x => { note = x } }; program("", "")'); assert.equal(broken.run('note'), 'line 3'); assert.deepEqual(said, [])
})

test('Model Citizen 3D: walls, crowds and small choices behave at the edges', async () => {
  const g = await life({}, 'rnd = () => .99;')
  // Anything pushed inside a wall comes out of its nearest side.
  const [a, b, c, d] = JSON.parse(g.run('JSON.stringify(WALLS.find(s => s[2] - s[0] > 8 && s[3] - s[1] > 8))'))
  for (const [x, z] of [[a + 1, (b + d) / 2], [c - 1, (b + d) / 2], [(a + c) / 2, b + 1], [(a + c) / 2, d - 1]]) {
    const o = JSON.parse(g.run(`{ const o = { x: ${x}, z: ${z} }; push(o, .4); JSON.stringify(o) }`))
    assert.ok(o.x <= a || o.x >= c || o.z <= b || o.z >= d)
  }
  assert.equal(g.run('push({ x: 900, z: 900 }, 1)'), false)
  assert.deepEqual(JSON.parse(g.run('JSON.stringify([-104, -36, 36, 104].map(x => street(x, 30)))')), ['West Street', 'Chapel Lane', 'Tanner Lane', 'East Street'])
  assert.equal(g.run('usd(-5)'), '-$5')
  // People who dived out of the way carry on, and a second scare soon after is not a second offence.
  g.run(`S.own = { car: 1, licence: 1 }; S.ride = 'car'; S.x = 0; S.z = 0; S.a = 0; me.v = -10; reckless = -99; peds.forEach((p, i) => Object.assign(p, { x: i < 9 ? .4 * (i % 2 ? 1 : -1) : 60, z: i < 9 ? -3 - i % 2 : 60, wait: 9, dive: 0 })); peds.push({ ...mob(mkStranger(), [0, -3]), wait: 9 }); crowd(.05)`)
  assert.ok(g.run('peds.filter(p => p.dive > 0).length') > 3)
  assert.equal(g.run('S.charges.length'), 0)
  g.run('reckless = -99; me.v = 0; for (let i = 0; i < 30; i++) crowd(.05)'); assert.equal(g.run('peds.filter(p => p.dive > 0).length'), 0)
  // Enough officers is enough, and a patrol car waits when it reaches the last place you were seen.
  g.run(`S.ride = 'walk'; S.q = []; hook.jump('hall'); wanted('rob', 1); alarm = 99; last = { x: S.x, z: S.z }; cops = [...Array.from({ length: 6 }, () => ({ ...mob({ k: COP[0], cop: 1 }, [90, 60]), stun: 9 })), { car: 1, x: S.x + 8, z: 0, a: -PI / 2, v: 0 }]; police(.05)`)
  assert.equal(g.run('cops.filter(c => !c.car).length'), 6)
  g.run(`[S.x, S.z] = DOORS.elm; last = { x: 0, z: 0 }; trails = {}; Object.assign(cops[6], { x: .5, z: .5, v: 5 }); const v0 = cops[6].v; police(.05)`)
  assert.ok(g.run('cops[6].v') < 5)
  // Picking a pocket, buying a home, and arriving by keyboard.
  g.run(`S.q = []; S.charges = []; S.heat = 0; cops = cops.slice(0, 2); hook.jump('park'); sel = peds[0]; peds[0].x = S.x + 1; peds[0].z = S.z; S.st.energy = 90; paint()`)
  await g.at('park', 12, 'sel = peds[0]; peds[0].x = S.x + 1; peds[0].z = S.z'); g.act('pick'); await g.advance(50); g.find('[data-skip]')?.click(); await g.advance(900)
  assert.equal(g.run('sel'), null)
  g.run(`S.q = []; S.charges = []; S.heat = 0; S.home = 'house'; hook.jump('hall')`); assert.equal(g.run('homeAt()'), 'elm')
  g.find('[data-tab=map]').click(); g.find('#panel [data-go=bank]').focus(); g.find('#panel [data-go=bank]').click()
  for (let i = 0; i < 200 && g.run('here') !== 'bank'; i++) await g.advance(100)
  assert.equal(g.document.activeElement, g.find('[data-tab=here]'))
  g.run(`S.gig = { to: 'elm', pay: 5, by: 1e9 }`); g.run(`go('elm')`); assert.match(g.said(), /On your way to/)
  await g.at('park', 12, 'S.x = 0; S.z = 0; me.go = null'); g.find('#here [data-go]')?.click(); assert.ok(g.run('me.go !== null'))
})

test('Model Citizen 3D: without WebGL the same life plays on a map', async () => {
  const g = open({ random: seeded(5) })
  await g.advance(100)
  assert.match(g.said(), /can’t show 3D/)
  g.$('maker').emit('submit'); g.run('S.evAt = 1e9; for (const p of peds) p.x = 90'); await g.advance(200)
  g.$('cv').emit('pointerdown', { pointerId: 1, clientX: 700, clientY: 200 }); g.$('cv').emit('pointerup', { pointerId: 1, clientX: 700, clientY: 200 })
  const x = g.run('S.x'); await g.advance(600); assert.ok(g.run('S.x') > x)
  g.run('sel = PEOPLE[0]; paint(); goJail(2); paint()'); await g.advance(200); assert.match(g.$('here').textContent, /Harbour Jail/)
})

test('Model Citizen 3D: sorting and timing games score play, mistakes and running out of time', async () => {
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

test('Model Citizen 3D: rent, eviction, fines, payment plans and warrants follow the calendar', async () => {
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

test('Model Citizen 3D: jobs check qualifications, promote good work and drop absent staff', async () => {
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

test('Model Citizen 3D: arrest, court and sentencing choices have the stated results', async () => {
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

test('Model Citizen 3D: jail passes a day at a time and always ends', async () => {
  const g = await life()
  g.run(`rnd = () => .99; S.rel = { rosa: { v: 10, last: 1 } }; chased = true; S.job = { id: 'barista', lvl: 0, perf: 0, last: 1 }; goJail(12); paint()`)
  await g.advance(100)
  assert.match(g.$('here').textContent, /Harbour Jail/)
  assert.equal(g.$('pad').hidden, true)
  g.find('[data-tab=map]').click(); g.find('[data-go=cafe]').click(); assert.match(g.said(), /Not for a while/)
  for (const type of ['pointerdown', 'pointerup']) g.$('cv').emit(type, { pointerId: 1, clientX: 5, clientY: 5 })
  g.key('t'); g.key('r'); g.key(' '); g.run(`go('cafe')`)
  assert.equal(g.run('me.go'), null)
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

test('Model Citizen 3D: crimes can be seen, go cold, reach a detective or expire', async () => {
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

test('Model Citizen 3D: every place offers working actions, honest and otherwise', async () => {
  const g = await life()
  const rich = `S.cash = 20000; S.bank = 400; S.loan = 0; S.st = { health: 80, energy: 95, food: 90, hygiene: 90, mood: 80 }; S.heat = 0; S.charges = []; S.bans = {}; S.did = {}; S.own = {}; S.edu = {}; S.course = null; S.home = 'room'; S.owed = 0; S.fines = 0; S.record = []; S.jail = null; S.gig = null; S.job = null; S.rep = 80; S.sk = { fitness: 40, smarts: 60, charm: 60, stealth: 10 }; S.inv = { groceries: 1, flowers: 1, stolen: 90 }; S.rain = false`
  const variants = [rich, rich + `; S.own = { dog: 1, guitar: 1, bike: 1, car: 1, licence: 1 }; S.job = { id: 'analyst', lvl: 0, perf: 0, last: 1 }; S.loan = 900; S.course = { id: 'biz', n: 9 }; S.home = 'house'; S.heat = 1; S.gig = { to: 'elm', pay: 20, by: 0 }`,
    rich + `; S.own = { car: 1, hot: 1 }; S.course = { id: 'trade', n: 1 }; S.home = null; S.record = [{ d: -30, x: 'Fraud', fine: 1, days: 0 }]; S.lastCrime = -30; S.loan = 100; S.gig = { to: 'park', pay: 20, by: 1e9 }; S.st.energy = 20`,
    rich + `; S.st.energy = 3; S.own = { car: 1, bike: 1, guitar: 1, licence: 1 }; S.at = { car: [500, 0, 0], bike: [500, 0, 0] }; S.course = { id: 'biz', n: 3 }; S.gig = { to: 'elm', pay: 20, by: 1e9, fare: 1 }; S.did = new Proxy({}, { get: () => day(), ownKeys: () => [] })`,
    rich + `; S.rep = -60; S.rain = true; S.home = 'room'; S.st.health = 40; S.own = { car: 1 }; S.sk = { fitness: 0, smarts: 0, charm: 0, stealth: 0 }; S.job = { id: 'clerk', lvl: 0, perf: 0, last: 1 }; S.edu = { biz: 'real' }; S.record = [1, 2, 3].map(d => ({ d, x: 'Fraud', fine: 1, days: 0 })); S.lastCrime = 3; S.did = { gym1: day(), study1: day() }; S.course = { id: 'biz', n: 3 }`,
    rich + `; S.job = { id: 'clerk', lvl: 0, perf: 0, last: 1 }; S.own = { car: 1, bike: 1, licence: 1 }; S.ride = 'car'; S.sk.charm = 5`]
  const seen = new Set()
  for (const random of [0, .6, .99]) for (const setup of variants) {
    for (const place of g.run('PLACES.map(p => p.id).join()').split(',')) for (const hour of [13, 23]) {
      await g.at(place, hour, setup + `; rnd = () => ${random}`)
      const count = g.run(`actsAt('${place}').length`)
      for (let i = 0; i < count; i++) {
        g.run(`${setup}; S.q = []; S.t = 3 * DAY + ${hour} * 60; globalThis.one = actsAt('${place}')[${i}]; globalThis.was = one?.why`)
        const id = g.run('one?.id'), message = g.run(`one && perform(one, ${random})`)
        if (id) seen.add(id)
        if (id && !g.run('was')) assert.equal(typeof message, 'string', place + ' ' + id)
        assert.ok(g.run(`Object.values(S.st).every(v => v >= 0 && v <= 100) && Number.isFinite(S.cash + S.bank)`), place + ' ' + id)
      }
    }
  }
  for (const id of ['work', 'mayor', 'rob', 'burg', 'keep', 'deliver', 'busk', 'walk', 'house', 'study', 'emb', 'fence', 'stealcar', 'clear']) assert.ok(seen.has(id), id)
})

test('Model Citizen 3D: friendship grows into marriage, and neglect ends it', async () => {
  const g = await life({}, 'rnd = () => 0; S.cash = 5000; S.home = "flat";')
  const visit = async (hour = 12) => { await g.at('cinema', hour, `S.st = { health: 90, energy: 90, food: 90, hygiene: 90, mood: 50 }; { const p = peds.find(p => p.id === 'ada'); p.x = S.x + 3; p.z = S.z; meet(p) }`); await g.advance(200) }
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

test('Model Citizen 3D: every street event and tax choice resolves', async () => {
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

test('Model Citizen 3D: hunger, exhaustion and illness have limits', async () => {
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

test('Model Citizen 3D: sounds play when audio is available and never block play', async () => {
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

test('Model Citizen 3D: random lives never crash or get stuck', async () => {
  for (let seed = 1; seed <= 4; seed++) {
    const random = seeded(seed * 977)
    const g = await life({ random, narrow: seed % 2 === 0 }, `S.seed = ${seed * 31}; S.evAt = 0; S.cash = ${seed * 300};`)
    let stuck = 0, last = -1
    for (let i = 0; i < 260; i++) {
      const open = g.$('dlg').open
      const buttons = g.document.querySelectorAll(open ? '#dlg button' : '#here [data-a]').filter(b => !b.disabled && b.getAttribute('aria-disabled') !== 'true')
      if (open || random() < .6) { if (buttons.length) buttons[Math.floor(random() * buttons.length)].click(); else assert.ok(!open, 'dialog without a way out') }
      else { const places = g.run('PLACES.map(p => p.id)'); g.run(`go('${places[Math.floor(random() * places.length)]}')`) }
      await g.advance(open ? 50 : 400)
      const t = g.run('S.t')
      stuck = t === last ? stuck + 1 : 0; last = t
      assert.ok(stuck < 60, 'time stopped on day ' + g.run('day()'))
      assert.ok(g.run('Object.values(S.st).concat(Object.values(S.sk)).every(v => v >= 0 && v <= 100) && Number.isFinite(S.cash) && S.cash >= -1 && S.bank >= -1 && Math.abs(S.rep) <= 100'))
    }
    JSON.parse(g.storage.get(KEY))
  }
})

test('Model Citizen 3D: theme, blocked storage and visit counting match the other games', async () => {
  const g = load('model-citizen-3d')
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
  checkCounter(visit => load('model-citizen-3d', { visit }), '/model-citizen-3d.html')
})
