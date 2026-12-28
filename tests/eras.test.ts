import assert from 'node:assert/strict'
import { test } from 'node:test'
import snapshot from '../data/mainnet.json' with { type: 'json' }
import ledger from '../data/eras.json' with { type: 'json' }
import openings from '../data/openings.json' with { type: 'json' }
import { eraAt, eraHistory, rankedEras, schedule, SCHEDULE } from '../shared/eras.ts'
import { GENESIS, INTERVAL, QUARTER, LAST_UNLOCK, minimum, unlockHeight } from '../shared/runes.ts'
import { blockOf, FIRST_SHORT, heightOf } from '../shared/types.ts'
import { collectEtches } from '../shared/sources.ts'
import { validChain } from '../shared/feed.ts'

test('the twelve equal block eras each unlock exactly 26^n names without rounding', () => {
  assert.equal(SCHEDULE, 210000)
  for (let n = 12; n >= 1; n--) {
    const start = GENESIS + (12 - n) * INTERVAL
    const e = eraAt(n, start + INTERVAL - 1)
    assert.equal(e.total, 26n ** BigInt(n))
    assert.equal(e.unlocked, e.total)
    assert.equal(e.blocks, INTERVAL)
    assert.equal(e.end, unlockHeight(e.last))
    assert.equal(eraAt(n, start - 1).unlocked, 0n)
    assert.equal(eraAt(n, e.firstBlock - 1).unlocked, 0n)
    assert.ok(eraAt(n, e.firstBlock).unlocked >= 1n)
    assert.equal(eraAt(n, start).blocks, 1)
    assert.equal(eraAt(n, start).unlocked, minimum(start - 1) - minimum(start))
  }
  assert.equal(eraAt(2, 1015000).firstBlock, 1015025)
  assert.equal(eraAt(1, 1032500).firstBlock, 1033173)
  assert.deepEqual(schedule(FIRST_SHORT), { index: 8, completed: 8, done: 140001, remaining: 69999 })
  assert.equal(schedule(LAST_UNLOCK).completed, 12)
  assert.equal(schedule(GENESIS - 1).done, 0)
  assert.equal(schedule(LAST_UNLOCK + 200).done, SCHEDULE)
  assert.throws(() => eraAt(13, GENESIS), RangeError)
})

test('historical checkpoints bracket the exact boundary, including gaps without etches', () => {
  for (const [i, entry] of ledger.entries()) {
    assert.equal(entry.start, GENESIS + i * QUARTER)
    assert.ok(entry.number > 0 && entry.time > 0)
    if (i) assert.ok(entry.number >= ledger[i - 1].number)
  }
  for (const entry of [...ledger, ...openings]) {
    assert.ok(Number(entry.previous.split(':')[0]) < entry.start)
    assert.ok(Number(entry.first.split(':')[0]) >= entry.start)
  }
  for (const [i, entry] of openings.entries()) {
    assert.equal(entry.start, GENESIS + i * INTERVAL + 144)
    if (entry.z) {
      assert.equal(entry.z.name, 'Z'.repeat(12 - i))
      assert.ok(blockOf(entry.z) >= unlockHeight(entry.z.name))
      assert.ok(entry.z.fee >= 0)
    }
  }
})

test('era totals include reserved entries, separate first name fees and reconcile with ord', () => {
  const rows = eraHistory(snapshot)
  assert.deepEqual(
    rows.slice(0, 8).map((e) => e.etches),
    [95522, 58452, 23237, 4401, 27427, 1464, 3309, 7183],
  )
  assert.deepEqual(
    rows.slice(0, 9).map((e) => e.opening),
    [3340, 559, 314, 63, 377, 34, 4, 7, 637],
  )
  assert.equal(rows[8].z?.id, '980000:292')
  assert.equal(rows[8].z?.fee, 1580)
  assert.equal(rows[0].z?.fee, 327191)
  assert.deepEqual(
    rankedEras(rows, 'All etches')
      .filter((e) => e.length >= 5)
      .slice(0, 3)
      .map((e) => e.length),
    [12, 11, 8],
  )
  for (const e of rows) {
    if (e.future) assert.equal(e.etches, null)
    if (e.etches !== null)
      assert.equal(
        e.etches,
        e.quarters.reduce((sum, q) => sum + (q.count ?? 0), 0),
      )
  }
  if (snapshot.indexed <= LAST_UNLOCK)
    assert.equal(
      rows.reduce((sum, e) => sum + (e.etches ?? 0), 0),
      snapshot.runeCount - 1,
    )
  assert.equal(rows[0].feeLeader, null)
  assert.equal(rows[0].named, 0)
  assert.ok(rows[8].feeLeader)
  const lag = eraHistory({ ...snapshot, indexed: FIRST_SHORT - 1, runeCount: undefined, etches: [] })
  assert.equal(lag[8].etches, null)
  assert.equal(lag[8].opening, null)
  assert.equal(lag[8].z, null)
  assert.equal(lag[7].etches, 7183)
  assert.ok(lag[8].blocks > 0)
})

test('a live scan captures exact cutoffs even when the provider is ahead or only reserved names appear', async (t) => {
  const original = globalThis.fetch
  t.after(() => {
    globalThis.fetch = original
  })
  const heights = [
    FIRST_SHORT + QUARTER + 10,
    FIRST_SHORT + QUARTER,
    FIRST_SHORT + 143,
    FIRST_SHORT + 5,
    FIRST_SHORT - 2,
  ]
  globalThis.fetch = async () =>
    Response.json({
      entries: heights.map((block, i) => [
        block + ':1',
        { block, number: 221000 - i, spaced_rune: 'A'.repeat(27) },
      ]),
      more: false,
      next: null,
    })
  const batch = await collectEtches(FIRST_SHORT, FIRST_SHORT + QUARTER, undefined, 221001)
  assert.equal(batch.runeCount, 221000)
  assert.deepEqual(batch.etches, [])
  assert.deepEqual(batch.boundaries, {
    [FIRST_SHORT]: 220997,
    [FIRST_SHORT + 144]: 220999,
    [FIRST_SHORT + QUARTER]: 220999,
  })
  assert.ok(!validChain({ ...snapshot, boundaries: { [FIRST_SHORT + 4]: 221111 } }))
  assert.ok(!validChain({ ...snapshot, runeCount: -2 }))
  assert.ok(!validChain({ ...snapshot, boundaries: { [heightOf(snapshot) + 80000]: 1 } }))
})
