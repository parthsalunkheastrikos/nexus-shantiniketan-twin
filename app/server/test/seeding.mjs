import assert from 'node:assert/strict'
import { test } from 'node:test'
import { existsSync } from 'node:fs'
import { seedAssets } from '../../../data/assets.seed.mjs'
import { inPoly } from '../lib/geo.mjs'
import { FIXTURE, loadMall, mallErrors } from '../mall/load.mjs'

const REAL = new URL('../../../data/mall.json', import.meta.url)
const malls = [['fixture', loadMall(FIXTURE).mall]]
if (existsSync(REAL)) malls.push(['mall.json', loadMall().mall])

for (const [name, mall] of malls) {
  const assets = seedAssets(mall)
  const of = (type) => assets.filter((a) => a.type === type)

  test(`${name}: client counts are exact`, () => {
    assert.equal(of('camera').length, 517)
    assert.equal(of('nvr').length, 9)
    assert.equal(of('lift').length, 12)
    assert.equal(of('escalator').length, 18)
    assert.equal(of('parkingZone').reduce((s, a) => s + a.meta.cars, 0), 1385)
    assert.equal(of('parkingZone').reduce((s, a) => s + a.meta.twoWheelers, 0), 1000)
    assert.equal(of('washroom').length, mall.areas.filter((a) => a.kind === 'toilet').length)
  })

  test(`${name}: NVR channels match the cameras recorded on them`, () => {
    for (const nvr of of('nvr')) {
      const cams = of('camera').filter((c) => c.meta.nvr === nvr.id)
      assert.equal(cams.length, nvr.meta.cameras)
      assert.ok(cams.length <= 64)
      assert.equal(new Set(cams.map((c) => c.meta.channel)).size, cams.length)
    }
  })

  test(`${name}: every asset is inside its level outline`, () => {
    const levels = new Map(mall.levels.map((l) => [l.id, l]))
    for (const a of assets) assert.ok(inPoly(a.at, levels.get(a.level).outline), `${a.id} at ${a.at}`)
  })

  test(`${name}: no camera is inside a tenant unit`, () => {
    for (const c of of('camera')) {
      const unit = mall.units.find((u) => u.level === c.level && inPoly(c.at, u.polygon))
      assert.equal(unit, undefined, `${c.id} is inside ${unit?.id}`)
    }
  })

  test(`${name}: ids are unique and seeding is deterministic`, () => {
    assert.equal(new Set(assets.map((a) => a.id)).size, assets.length)
    assert.deepEqual(seedAssets(mall), assets)
  })

  test(`${name}: the four entrances are near their own side of the building`, () => {
    const at = Object.fromEntries(assets.filter((a) => a.meta?.kind === 'pedestrian').map((a) => [a.meta.side, a.at]))
    assert.ok(at.W[0] < Math.min(at.S[0], at.N[0], at.E[0]))
    assert.ok(at.E[0] > Math.max(at.S[0], at.N[0], at.W[0]))
    assert.ok(at.S[1] < Math.min(at.N[1], at.E[1], at.W[1]) || name === 'mall.json' && at.S[1] < at.N[1] - 40)
    assert.ok(at.N[1] > Math.max(at.S[1], at.E[1], at.W[1]))
  })
}

test('mall.json: lifts and escalators follow the plan', { skip: malls.length < 2 }, () => {
  const mall = malls[1][1]
  const assets = seedAssets(mall)
  const drawn = mall.areas.filter((a) => a.kind === 'escalator' && !/internal/i.test(a.label))
  assert.deepEqual(assets.filter((a) => a.type === 'escalator').map((a) => a.meta.areaId).sort(), drawn.map((a) => a.id).sort())
  const inShaft = (label) => assets.filter((a) => a.type === 'lift' && mall.areas.find((x) => x.id === a.meta.areaId).label === label).length
  assert.equal(inShaft('Main passenger lifts (3)'), 3)
  assert.equal(inShaft('East passenger lifts (2)'), 2)
})

test('schema errors are reported, not swallowed', () => {
  const broken = structuredClone(malls[0][1])
  broken.units[0].level = 'ZZ'
  broken.units[1].polygon = [[0, 0]]
  broken.levels[0].outline = null
  assert.equal(mallErrors(broken).length, 3)
  assert.equal(mallErrors(null).length, 1)
  assert.throws(() => loadMall('no-such-file.json'), /Cannot read/)
})
