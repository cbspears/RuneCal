import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseSupply, planSupply, mintState, portion, shareLabel, issuance } from '../shared/supply.ts'
import { formatUnits } from '../shared/runes.ts'
import { fetchRune } from '../shared/sources.ts'

const base = {
  block: 981758,
  premine: 63000000,
  mints: 0,
  burned: 0,
  terms: { amount: 21000, cap: 97000 },
}
const max = (1n << 128n) - 1n

test('XKCD quantities respect divisibility, separate minted units and subtract burns only once', () => {
  const s = parseSupply({ ...base, mints: 50, burned: 505 })
  assert.equal(s.mints, '50')
  assert.equal(formatUnits(s.maxSupply, 2), '21,000,000')
  assert.equal(formatUnits(s.issued, 2), '640,500')
  assert.equal(formatUnits(String(BigInt(s.issued) - BigInt(s.burned)), 2), '640,494.95')
  assert.equal(shareLabel(BigInt(base.premine), BigInt(s.maxSupply)), '3%')
  assert.equal(portion(1n, 4n), 25)
  assert.equal(s.fixed, false)
})

test('the Rune endpoint preserves exact numeric amounts and resolves overlapping absolute and relative windows', async (t) => {
  const original = globalThis.fetch
  t.after(() => {
    globalThis.fetch = original
  })
  const entry = {
    ...base,
    number: 224565,
    etching: '1'.repeat(64),
    timestamp: 1798330132,
    spaced_rune: 'XKCD',
    symbol: '🎨',
    divisibility: 2,
    terms: { ...base.terms, height: [981800, 990000], offset: [100, 20000] },
  }
  globalThis.fetch = async () => Response.json({ entry, id: '981758:3591', mintable: false })
  const s = await fetchRune('XKCD')
  assert.ok(s)
  assert.deepEqual(s.terms, { amount: '21000', cap: '97000', start: '981858', end: '990000' })
  assert.equal(mintState(s, 981856), 'Scheduled')
  assert.equal(mintState({ ...s, mintable: true }, 981857), 'Open mint')
  assert.equal(mintState(s, 989999), 'Mint closed')
  assert.equal(mintState({ ...s, mints: '97000' }, 989999), 'Mint complete')
  assert.equal(mintState({ ...s, terms: null }, 989999), 'Fixed supply')
  assert.equal(mintState({ ...s, terms: null, maxSupply: '0' }, 989999), 'No units')
})

test('tiny ratios, the genesis cap and a saturated height stay exact', () => {
  const top64 = (1n << 64n) - 1n
  const s = parseSupply({
    ...base,
    premine: 0,
    mints: 189626368,
    burned: 24289,
    terms: { amount: 1, cap: String(max), height: [840000, 1050000], offset: [null, String(top64)] },
  })
  assert.equal(s.maxSupply, String(max))
  assert.equal(s.terms?.end, '1050000')
  assert.equal(shareLabel(1n, max), '<0.01%')
  assert.equal(shareLabel(max - 1n, max), '>99.99%')
  assert.equal(shareLabel(0n, 0n), '—')
  assert.equal(shareLabel(0n, max), '0%')
  assert.equal(shareLabel(max, max), '100%')
  assert.equal(
    parseSupply({ ...base, terms: { ...base.terms, offset: [null, String(top64)] } }).terms?.end,
    String(top64),
  )
  assert.equal(parseSupply({ ...base, terms: null }).fixed, true)
  assert.equal(parseSupply({ ...base, terms: { cap: null, amount: null } }).maxSupply, '63000000')
})

test('impossible supply records fail closed', () => {
  for (const v of [-1, 1.8, 2 ** 60, '', '-1', '23x', String(max + 1n)]) {
    assert.throws(() => parseSupply({ ...base, premine: v }))
    assert.throws(() => parseSupply({ ...base, terms: { ...base.terms, amount: v } }))
  }
  assert.throws(() => parseSupply({ ...base, burned: base.premine + 1 }), /Burned/)
  assert.throws(() => parseSupply({ ...base, mints: 97001 }), /cap/)
  assert.throws(() =>
    parseSupply({ ...base, terms: { cap: 0, amount: 0, height: [null, '18446744073709551616'] } }),
  )
  assert.throws(() => issuance(1n, max, 1n))
})

test('the guide models whole mints and decimal quantities without rounding', () => {
  const sample = { premine: '630,000', amount: '210', cap: '97,000' }
  assert.equal(planSupply(sample).maximum, 21_000_000n)
  const fractional = planSupply({ premine: '0.001', amount: '0.25', cap: '3' })
  assert.equal(fractional.maximum, 751n)
  assert.equal(fractional.decimals, 3)
  assert.equal(planSupply({ premine: '.5', amount: '.25', cap: '2' }).maximum, 100n)
  assert.equal(planSupply({ ...sample, premine: '.' }).field, 'premine')
  assert.equal(planSupply({ ...sample, cap: '0' }).maximum, 630000n)
  assert.equal(planSupply({ premine: '0', amount: '0', cap: '0' }).maximum, 0n)
  assert.equal(planSupply({ ...sample, cap: '0.1' }).field, 'cap')
  assert.equal(planSupply({ ...sample, premine: '2,15' }).field, 'premine')
  assert.equal(planSupply({ ...sample, amount: '-1' }).field, 'amount')
  assert.equal(planSupply({ ...sample, amount: '1e8' }).field, 'amount')
  assert.equal(planSupply({ ...sample, premine: '1.' + '1'.repeat(39) }).field, 'premine')
  assert.equal(planSupply({ ...sample, premine: '9'.repeat(39) }).field, 'all')
})
