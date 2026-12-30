import { test } from 'node:test'
import assert from 'node:assert/strict'
import data from '../data/mainnet.json' with { type: 'json' }
import { checkBlocks, checkEtches, validChain, updateFee, withKnownFees } from '../shared/feed.ts'
import { collectEtches, fetchRune, loadHeaders, withFee } from '../shared/sources.ts'
import { blockOf, FIRST_SHORT, heightOf } from '../shared/types.ts'

const h = heightOf(data)
const fake = (height: number, digit: string, previous: string) => ({
  height,
  id: digit.repeat(64),
  previousblockhash: previous.repeat(64),
  timestamp: data.checked + height - h,
})
const entry = {
  block: h,
  etching: '5'.repeat(64),
  spaced_rune: 'XYZ•A',
  number: 9998,
  timestamp: data.times.at(-1),
  divisibility: 8,
  premine: 100,
  terms: null,
  symbol: null,
  mints: 0,
  burned: 0,
}
const stub = (handler: (url: string) => Response | Promise<Response>) => {
  const old = globalThis.fetch
  globalThis.fetch = async (input) => handler(String(input))
  return () => {
    globalThis.fetch = old
  }
}

test('current cache is valid and malformed responses are rejected', () => {
  assert.ok(validChain(data))
  assert.equal(validChain({ ...data, indexed: h + 1 }), false)
  assert.equal(validChain({ ...data, etches: [{ ...data.etches[0], time: 2 }] }), false)
  assert.equal(validChain({ ...data, tipHash: 'invalid' }), false)
})

test('a newer snapshot inherits only missing fees from the same confirmed transactions', () => {
  const original = data.etches[0]
  const missing = { ...original, fee: null, vsize: null, number: original.number + 10 }
  const other = { ...data.etches[1], fee: 0, vsize: 50 }
  const next = { ...data, checked: data.checked + 1, etches: [other, missing] }
  const merged = withKnownFees(next, data)
  assert.equal(merged.checked, next.checked)
  assert.deepEqual(merged.etches, [other, { ...missing, fee: original.fee, vsize: original.vsize }])
  assert.equal(next.etches[1].fee, null)
  for (const different of [{ id: '1:0' }, { tx: 'f'.repeat(64) }, { time: original.time + 1 }]) {
    const fork = { ...next, etches: [{ ...missing, ...different }] }
    assert.equal(withKnownFees(fork, data), fork)
  }
  assert.equal(withKnownFees(merged, data), merged)
})

test('a new block updates the schedule while ord is lagging', async (t) => {
  t.after(stub(() => Response.json({ height: h, rune_index: true, runes: 10000, chain: 'mainnet' })))
  const headers = await checkBlocks(data, { ...fake(h + 1, '1', '0'), previousblockhash: data.tipHash })
  assert.equal(heightOf(headers), h + 1)
  assert.equal(headers.indexed, h)
  assert.deepEqual(headers.times.slice(0, -1), data.times)
  assert.equal(await checkEtches(headers), headers)
})

test('restoring several missing blocks checks continuity and deduplicates the existing tip', async (t) => {
  const base = { ...data, tipHash: '0'.repeat(64) }
  t.after(stub(() => Response.json([fake(h + 2, '2', '1'), fake(h + 1, '1', '0'), fake(h, '0', '9')])))
  const patch = await loadHeaders(base)
  assert.equal(patch.reorganized, false)
  assert.equal(patch.times.length, data.times.length + 2)
  assert.equal(patch.tipHash, '2'.repeat(64))
})

test('same-height reorg drops stale etches until ord has caught up', async (t) => {
  const base = { ...data, times: [12, 24], indexed: FIRST_SHORT + 1 }
  t.after(stub(() => Response.json([fake(FIRST_SHORT + 1, '2', '1'), fake(FIRST_SHORT, '1', '0')])))
  const patch = await checkBlocks(base)
  assert.equal(patch.indexed, FIRST_SHORT - 1)
  assert.deepEqual(patch.etches, [])
  assert.equal(patch.tipHash, '2'.repeat(64))
})

test('inconsistent Bitcoin data cannot replace a valid snapshot', async (t) => {
  t.after(stub(() => Response.json([fake(h + 2, '2', '1'), fake(h + 1, '3', '0')])))
  await assert.rejects(loadHeaders(data), /do not connect/)
})

test('paged Rune index ignores reserved names and adjacent duplicates', async (t) => {
  const e0 = [h + ':88', entry]
  const reserved = [h + ':89', { ...entry, number: 9999, spaced_rune: 'A'.repeat(27) }]
  t.after(
    stub((url) =>
      Response.json(
        url.endsWith('/1')
          ? {
              entries: [e0, [h + ':72', { ...entry, number: 9997, spaced_rune: 'ZZAA' }]],
              more: false,
              next: null,
            }
          : { entries: [reserved, e0], more: true, next: 1 },
      ),
    ),
  )
  const result = await collectEtches(h, h)
  assert.deepEqual(
    result.etches.map((e) => e.name),
    ['XYZ•A', 'ZZAA'],
  )
  assert.equal(result.runeCount, 10000)
})

test('truncated pagination does not silently report an incomplete index', async (t) => {
  t.after(
    stub(() =>
      Response.json({
        entries: [
          [h + ':88', entry],
          [h + ':72', { ...entry, number: 9996 }],
        ],
        more: false,
        next: null,
      }),
    ),
  )
  await assert.rejects(collectEtches(h, h), /Gap/)
})

test('direct ticker lookup preserves 128-bit supply and distinguishes HTTP 404', async (t) => {
  const record = JSON.stringify({ id: h + ':88', entry, mintable: false }).replace(
    '"premine":100',
    '"premine":12345678901234567890123456789',
  )
  t.after(stub((url) => (url.endsWith('XYZA') ? new Response(record) : new Response(null, { status: 404 }))))
  const result = await fetchRune('XYZA')
  assert.equal(result?.issued, '12345678901234567890123456789')
  assert.equal(result?.fixed, true)
  assert.equal(await fetchRune('ABCD'), null)
})

test('fee lookup validates confirmation, block and transaction identity, and falls back on outage', async (t) => {
  const e = data.etches[0]
  let right = true
  t.after(
    stub((url) =>
      url.includes('mempool.space')
        ? new Response(null, { status: 503 })
        : Response.json({
            txid: e.tx,
            fee: 721,
            weight: 405,
            status: { confirmed: true, block_height: blockOf(e) + Number(!right) },
          }),
    ),
  )
  const result = await withFee(e)
  assert.equal(result.vsize, 102)
  assert.equal(updateFee(data, result).etches[0].fee, 721)
  right = false
  await assert.rejects(withFee(e), /confirm/)
})

test('an ord fork or stale first page cannot advance the index', async (t) => {
  const base = { ...data, indexed: h - 1 }
  let sameBlock = false
  t.after(
    stub((url) => {
      if (url.includes('/status'))
        return Response.json({
          chain: 'mainnet',
          rune_index: true,
          height: h,
          runes: sameBlock ? 10000 : 9999,
        })
      if (url.includes('/blockhash/')) return new Response(sameBlock ? data.tipHash : 'f'.repeat(64))
      return Response.json({ entries: [[h + ':88', entry]], more: false, next: null })
    }),
  )
  await assert.rejects(checkEtches(base), /block hash/)
  sameBlock = true
  await assert.rejects(checkEtches(base), /Stale ord page/)
  assert.equal(base.indexed, h - 1)
})
