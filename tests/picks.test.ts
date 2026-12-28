import { test } from 'node:test'
import assert from 'node:assert/strict'
import data from '../data/mainnet.json' with { type: 'json' }
import { crypto, culture, notable } from '../shared/pick-notes.ts'
import {
  horizons,
  picks,
  trackRecord,
  windowFor,
  OBSERVATION,
  similarEndings,
  upcomingPreview,
} from '../shared/picks.ts'
import { words, pattern } from '../shared/map.ts'
import { FIRST_SHORT, blockOf, canonical } from '../shared/types.ts'
import { LAST_UNLOCK, minimum, unlockHeight, namesAt } from '../shared/runes.ts'

test('editorial picks use real names, include a rationale, and cover all four horizons', () => {
  const keys = new Set<string>()
  for (const dict of [crypto, culture, notable]) {
    for (const [ticker, [weight, why]] of Object.entries(dict)) {
      assert.match(ticker, /^[A-Z]{1,4}$/)
      assert.ok(weight > 0 && why.length > 20, ticker)
      assert.ok(!keys.has(ticker), ticker)
      keys.add(ticker)
    }
  }
  const tip = 981927
  const report = trackRecord(tip, data.etches)
  const rows = horizons.map((h) => picks(tip, h, report))
  assert.deepEqual(
    rows.map((x) => x.end),
    [982071, 982935, 986247, 1049999],
  )
  assert.deepEqual(
    rows.map((x) => x.list[0].name),
    ['XBTC', 'WOOF', 'SATS', 'BTC'],
  )
  assert.deepEqual(rows[0].list[0].matches?.names, ['ZBTC', 'YBTC'])
  const all = new Set(rows[3].list.map((c) => c.name))
  for (const key of keys) if (unlockHeight(key) > tip) assert.ok(all.has(key), key)
  for (const window of rows) {
    assert.equal(window.quantity, Number(minimum(tip) - minimum(window.end)))
    assert.equal(new Set(window.list.map((c) => c.name)).size, window.list.length)
    assert.ok(
      window.list.every(
        (c, i) =>
          c.height > tip &&
          c.height <= window.end &&
          c.height === unlockHeight(c.name) &&
          c.reason &&
          c.score > 0 &&
          (!i || window.list[i - 1].score >= c.score),
      ),
    )
  }
})

test('a newly unlocked pick falls out immediately, even with a lagging Rune index', () => {
  const stale = trackRecord(981926, data.etches)
  const h = unlockHeight('XBTC')
  assert.ok(picks(h - 1, horizons[0], stale).list.some((c) => c.name === 'XBTC'))
  assert.ok(!picks(h, horizons[0], stale).list.some((c) => c.name === 'XBTC'))
  assert.deepEqual(
    picks(LAST_UNLOCK - 1, horizons[0], stale).list.map((c) => c.name),
    ['A'],
  )
  assert.equal(windowFor(LAST_UNLOCK - 144, horizons[1]).quantity, 1)
  assert.equal(windowFor(LAST_UNLOCK - 500, horizons[0]).quantity, 0)
  assert.deepEqual(picks(LAST_UNLOCK + 10, horizons[3], stale).list, [])
})

test('signal denominators match every individual name with a full 144-block observation window', () => {
  const indexed = 981927
  const record = trackRecord(indexed, data.etches)
  const cutoff = indexed - OBSERVATION + 1
  const reference = new Set(
    data.etches
      .filter((e) => {
        const earliest = unlockHeight(e.name)
        return earliest <= cutoff && blockOf(e) >= earliest && blockOf(e) < earliest + OBSERVATION
      })
      .map((e) => canonical(e.name)),
  )
  const totals = record.rows.map(() => ({ hits: 0, total: 0 }))
  const endings = new Set(similarEndings.split(', '))
  for (let h = FIRST_SHORT; h <= cutoff; h++)
    for (const name of namesAt(h)) {
      const flags = [
        true,
        words.has(name),
        endings.has(name.slice(1)),
        ['Repeat', 'Palindrome', 'Twin pairs'].includes(pattern(name)),
        new Set(name).size === 1,
      ]
      flags.forEach((flag, i) => {
        if (flag) {
          totals[i].total++
          if (reference.has(name)) totals[i].hits++
        }
      })
    }
  assert.deepEqual(
    record.rows.map(({ hits, total }) => ({ hits, total })),
    totals,
  )
  assert.deepEqual(totals[0], { hits: 107, total: 46611 })
  assert.equal(record.families.get('BTC')?.hits, 2)
  assert.equal(record.families.get('USD')?.hits, 2)
  assert.equal(record.families.get('USD')?.total, 3)
})

test('no lookahead, early or late etches, duplicate names or repeated segments can inflate the sample', () => {
  const start = unlockHeight('ZBTC')
  const entry = (name: string, h: number) => ({ ...data.etches[0], name, id: h + ':1' })
  const boundary = start + 143
  for (const [observed, confirmed, hits] of [
    [boundary - 1, start, 0],
    [boundary, boundary, 1],
    [boundary + 1, boundary + 1, 0],
    [boundary + 1, start - 1, 0],
  ]) {
    const report = trackRecord(observed, [
      entry('Z•BTC', confirmed),
      entry('ZBTC', confirmed),
      entry('ZBTC', observed + 1),
    ])
    assert.equal(report.rows[0].hits, hits)
  }
  const report = trackRecord(boundary, [
    entry('BTC•BTC•BTC', start),
    entry('A•BTC', boundary + 1),
    entry('Z•BTC', start),
  ])
  assert.deepEqual(report.fragments.get('BTC'), ['BTC•BTC•BTC', 'Z•BTC'])
  assert.equal(trackRecord(FIRST_SHORT + 142, data.etches).rows[0].total, 0)
  assert.equal(trackRecord(LAST_UNLOCK, []).rows[0].total, 26 ** 4)
})

test('calendar preview agrees with full rankings across length transitions, empty blocks and schedule end', () => {
  for (const tip of [981927, 997498, 997499, 1014980, 1015000, 1032499, 1032500, 1049998, 1049999, 1050000]) {
    const view = upcomingPreview(tip, data.indexed, data.etches)
    const evidence = trackRecord(data.indexed, data.etches)
    const upcoming = picks(tip, horizons[3], evidence).list
    for (const row of upcoming) assert.ok(row.height > tip && row.height <= LAST_UNLOCK)
    let expected = null
    for (const h of horizons) {
      const set = upcoming.filter((row) => row.height <= tip + h.blocks)
      if (set.length) {
        expected = { id: h.id, list: set.slice(0, 3) }
        break
      }
    }
    assert.deepEqual(view, expected, 'tip ' + tip)
  }
  const r = trackRecord(data.indexed, data.etches)
  for (const name of ['ZZZ', 'AAA', 'ZZ', 'AA', 'Z', 'A']) {
    const start = unlockHeight(name)
    const exact = picks(start - 1, horizons[0], r).list.map((row) => row.name)
    assert.ok(exact.includes(name), name)
    assert.ok(!picks(start, horizons[0], r).list.some((row) => row.name === name))
  }
})
