import assert from 'node:assert/strict'

export function checkCounter(load, path) {
  const pixels = []
  const window = {}
  window.top = window
  const visit = {
    window, location: new URL('https://tpeek.github.io/games/?private=1'), navigator: {},
    Image: class { constructor() { pixels.push(this) } }
  }
  load(visit)
  visit.navigator.doNotTrack = '1'
  load(visit)
  visit.navigator = { globalPrivacyControl: true }
  load(visit)
  assert.equal(pixels.length, 1)
  const url = new URL(pixels[0].src)
  assert.equal(url.origin + url.pathname, 'https://tpeek-games.goatcounter.com/count')
  assert.equal(url.searchParams.get('p'), path)
  assert.deepEqual([...url.searchParams.keys()], ['p', 'rnd'])
  assert.equal(pixels[0].referrerPolicy, 'no-referrer')
}
