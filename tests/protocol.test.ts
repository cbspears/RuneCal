import { test } from 'node:test'
import assert from 'node:assert/strict'
import mainnet from '../data/mainnet.json' with { type: 'json' }
import {
  dayKey,
  dayStart,
  dropsForDay,
  formatUnits,
  LAST_UNLOCK,
  minimum,
  namesAt,
  ranked,
  RESERVED,
  runeName,
  runeNumber,
  shiftDay,
  unlockHeight,
  validTicker,
} from '../shared/runes.ts'
import { blockOf, canonical, FIRST_SHORT, heightOf } from '../shared/types.ts'
import { pairs, prefixMap } from '../shared/map.ts'

test('matches ord mainnet boundaries, including gaps in two-letter and one-letter releases', () => {
  const vectors: [number, string][] = [
    [839999, 'AAAAAAAAAAAAA'],
    [840000, 'ZZYZXBRKWXVA'],
    [840001, 'ZZXZUDIVTVQA'],
    [857499, 'AAAAAAAAAAAA'],
    [962500, 'ZZYZY'],
    [979999, 'AAAAA'],
    [980000, 'ZZZA'],
    [980001, 'ZZYA'],
    [997499, 'AAAA'],
    [997500, 'ZZZ'],
    [997501, 'ZZY'],
    [1014998, 'AAC'],
    [1014999, 'AAA'],
    [1015000, 'AAA'],
    [1023750, 'NA'],
    [1032498, 'AB'],
    [1032499, 'AA'],
    [1049999, 'A'],
    [1050000, 'A'],
  ]
  for (const [height, value] of vectors) assert.equal(runeName(minimum(height)), value, String(height))
  for (const [s, height] of Object.entries({
    ZZZZ: 980000,
    XMAS: 981707,
    XKCD: 981758,
    AAAA: 997499,
    ZZZ: 997500,
    AAA: 1014999,
    ZZ: 1015025,
    AA: 1032499,
    Z: 1033173,
    A: 1049999,
  })) {
    assert.equal(unlockHeight(s), height)
  }
  assert.deepEqual(namesAt(1015000), [])
  assert.deepEqual(namesAt(1049999), ['A'])
  assert.deepEqual(namesAt(1050000), [])
})

test('ticker numbers are exact through the end of the 26-letter range', () => {
  for (const name of ['A', 'Z', 'AA', 'AZ', 'BA', 'ABC', 'AAAA', 'ZZZZ', 'SATOSHINAKAMOTO', 'Z'.repeat(26)]) {
    assert.equal(runeName(runeNumber(name)), name)
  }
  assert.equal(runeNumber('Z'.repeat(26)), RESERVED - 1n)
  assert.equal(runeNumber('A.b•c'), runeNumber('ABC'))
  assert.equal(unlockHeight('A'.repeat(26)), 840000)
  for (const invalid of ['', '••', 'AB.', '.A', 'A..A', 'a•.b', 'A  B', 'A123', 'ß', 'A'.repeat(27)]) {
    assert.equal(validTicker(invalid), false)
    assert.throws(() => runeNumber(invalid))
  }
  assert.throws(() => runeName(RESERVED))
  assert.throws(() => runeName(-1n))
})

test('every one- to four-letter name unlocks exactly once, at its first valid block', () => {
  let expected = runeNumber('ZZZZ')
  for (let block = FIRST_SHORT; block <= LAST_UNLOCK; block++) {
    for (const ticker of namesAt(block)) {
      assert.equal(runeNumber(ticker), expected--)
      assert.equal(unlockHeight(ticker), block)
    }
  }
  assert.equal(expected, -1n)
})

test('UTC boundaries use each actual header even when timestamps are out of order', () => {
  const day = '2026-12-20'
  const midnight = dayStart(day, 'UTC')
  const chain = { ...mainnet, times: [midnight - 10, midnight + 1, midnight - 5, midnight + 5] }
  const prev = dropsForDay(chain, shiftDay(day, -1), 'UTC', midnight + 30)
  const current = dropsForDay(chain, day, 'UTC', midnight + 30)
  const next = dropsForDay(chain, shiftDay(day, 1), 'UTC', midnight + 30)
  assert.deepEqual(
    prev.map((b) => b.height),
    [980000, 980002],
  )
  assert.deepEqual(
    current.filter((b) => !b.estimated).map((b) => b.height),
    [980001, 980003],
  )
  assert.equal(current.at(-1)!.height + 1, next[0].height)
  assert.equal(next.length, 144)
  assert.ok(next.every((b) => b.estimated))
  assert.equal(
    new Set([...prev, ...current, ...next].flatMap((b) => b.tickers)).size,
    Number(minimum(FIRST_SHORT - 1) - minimum(next.at(-1)!.height)),
  )
  assert.equal(shiftDay('2026-12-31', 1), '2027-01-01')
})

test('local calendar boundaries handle daylight saving transitions', () => {
  const before = process.env.TZ
  process.env.TZ = 'America/Chicago'
  try {
    for (const [date, hours] of [
      ['2027-03-14', 23],
      ['2027-11-07', 25],
    ] as const) {
      const start = dayStart(date, 'Local')
      const end = dayStart(shiftDay(date, 1), 'Local')
      assert.equal(end - start, hours * 3600)
      assert.equal(dayKey(end - 1, 'Local'), date)
      assert.equal(dayKey(end, 'Local'), shiftDay(date, 1))
    }
  } finally {
    if (before) process.env.TZ = before
    else delete process.env.TZ
  }
})

test('first and last day of the four-letter era and prefix map agree', () => {
  const first = prefixMap(980000, [])
  assert.equal(first.unlocked, 26)
  assert.equal(first.cells.at(-1)?.unlocked, 26)
  assert.equal(first.total, 456976)
  assert.equal(prefixMap(997499, []).unlocked, first.total)
  const map = prefixMap(heightOf(mainnet), mainnet.etches)
  assert.equal(
    map.cells.reduce((s, c) => s + c.unlocked, 0),
    map.unlocked,
  )
  assert.equal(map.cells.length, 676)
  assert.equal(new Set(pairs).size, 676)
  assert.equal(map.etched, mainnet.etches.filter((e) => canonical(e.name).length === 4).length)
  for (const c of map.cells) {
    assert.ok(c.first <= c.last)
    assert.ok(c.etched <= c.unlocked)
  }
})

test('mainnet snapshot is consistent with block times, fees, and protocol eligibility', () => {
  const txs = new Set<string>()
  const names = new Set<string>()
  for (const e of mainnet.etches) {
    const name = canonical(e.name)
    assert.equal(txs.has(e.tx), false)
    assert.equal(names.has(name), false)
    assert.ok(unlockHeight(name) <= blockOf(e))
    assert.ok(blockOf(e) <= mainnet.indexed)
    assert.equal(e.time, mainnet.times[blockOf(e) - FIRST_SHORT])
    assert.match(e.premine, /^\d+$/)
    assert.ok(Number.isSafeInteger(e.fee) && e.fee >= 0 && e.vsize > 0)
    txs.add(e.tx)
    names.add(name)
  }
  const first = mainnet.etches.find((e) => e.name === 'ZZZZ')
  assert.equal(first?.id, '980000:292')
  assert.equal(first?.fee, 1580)
  assert.equal(mainnet.etches.find((e) => e.name === 'XMAS')?.fee, 240198)
})

test('fee ranking excludes pending fees and applies inclusive rolling time windows', () => {
  const sample = mainnet.etches[0]
  const data = [
    { ...sample, fee: 1, time: 86400, name: 'ABCD' },
    { ...sample, fee: 2, time: 86399, name: 'ABCDE' },
    { ...sample, fee: 0, time: 86401, name: 'WXYZ' },
    { ...sample, fee: null, time: 86400 },
  ]
  assert.deepEqual(
    ranked(data, '24h', 172800, false).map((e) => e.fee),
    [1, 0],
  )
  assert.deepEqual(
    ranked(data, '7d', 172800, false).map((e) => e.fee),
    [2, 1, 0],
  )
  assert.deepEqual(
    ranked(data, 'Era', 172800, true).map((e) => e.fee),
    [1, 0],
  )
  assert.equal(data[0].fee, 1)
})

test('supply formatting never passes through floating point', () => {
  assert.equal(formatUnits('63000000', 2), '630,000')
  assert.equal(formatUnits('1234', 6), '0.001234')
  assert.equal(
    formatUnits('100000000000000000000000000000000001', 12),
    '100,000,000,000,000,000,000,000.000000000001',
  )
})
