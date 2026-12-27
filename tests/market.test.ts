import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readMarkets, readOffers } from '../shared/market.ts'
import api from '../api/market.ts'
import { parseOrdJson } from '../shared/sources.ts'
const offer = {
  nftType: 'runes',
  tick: 'DOG•GO•TO•THE•MOON',
  marketType: 'fixedPrice',
  status: 'onSaleConfirm',
  price: 101,
  unitPrice: 1.01,
  amount: 100,
  address: 'example-seller',
  auctionId: 'example-order',
}
const market = {
  tick: offer.tick,
  runeId: '840000:3',
  timeType: 'day1',
  btcVolume: 562,
  holders: 21,
  curPrice: 1.011,
  updatedAt: 1798343933514,
  additional: 'hidden-data',
}
function mocked(fn: (url: string, opts?: RequestInit) => Response) {
  const prev = globalThis.fetch
  globalThis.fetch = async (input, opts) => fn(String(input), opts)
  return () => {
    globalThis.fetch = prev
  }
}
const result = (list: unknown[]) =>
  Response.json({ code: 0, data: { list, total: list.length, timestamp: 1798343933514 } })

test('selects only fixed, confirmed offers for this Rune and strips seller data', async (t) => {
  t.after(
    mocked((url, opts) => {
      assert.ok(url.endsWith('/auction/list'))
      const body = JSON.parse(String(opts?.body))
      assert.deepEqual(body.filter, { nftType: 'runes', tick: offer.tick, isEnd: false })
      assert.equal(body.limit, 8)
      assert.equal(body.sort.unitPrice, 1)
      return result([
        offer,
        { ...offer, tick: 'MOON' },
        { ...offer, status: 'closed' },
        { ...offer, amount: 101, unitPrice: 1 },
      ])
    }),
  )
  const offers = await readOffers(offer.tick)
  assert.deepEqual(offers.offers, [
    { amount: '101', rate: 1, total: 101 },
    { amount: '100', rate: 1.01, total: 101 },
  ])
  assert.equal(offers.asOf, 1798343933)
  assert.doesNotMatch(JSON.stringify(offers), /example-seller|example-order|address|auctionId/)
})

test('zero listings are different from a rate limit, bad response or mismatched ticker', async (t) => {
  let response = result([])
  t.after(mocked(() => response))
  assert.equal((await readOffers('XMAS')).count, 0)
  for (response of [
    new Response(null, { status: 429 }),
    Response.json({ code: -1 }),
    result([offer]),
    result([{ ...offer, price: -5 }]),
  ]) {
    await assert.rejects(readOffers('XMAS'))
  }
})

test('market volume uses the one day period, excludes warnings, and strips provider metadata', async (t) => {
  t.after(
    mocked((url, opts) => {
      assert.ok(url.endsWith('/auction/runes_types'))
      assert.equal(JSON.parse(String(opts?.body)).timeType, 'day1')
      return result([
        market,
        { ...market, tick: 'OTHER', warning: true },
        { ...market, timeType: 'day7' },
        { ...market, btcVolume: 0 },
      ])
    }),
  )
  const data = await readMarkets()
  assert.deepEqual(data.rows, [
    { name: market.tick, id: market.runeId, volume: 562, holders: 21, price: 1.011, updated: 1798343933 },
  ])
  assert.doesNotMatch(JSON.stringify(data), /hidden-data/)
})

test('market proxy restricts parameters and never echoes credentials or external errors', async (t) => {
  t.after(mocked(() => new Response('provider failure', { status: 503 })))
  const run = (query: string, method = 'GET') =>
    api.fetch(new Request('https://example.org/api/market' + query, { method }))
  for (const query of [
    '?ticker=ABC&ticker=A',
    '?key=value',
    '?ticker=',
    '?ticker=AB.C',
    '?ticker=..%2F',
    '?ticker=123',
    '?ticker=' + 'A'.repeat(27),
  ]) {
    assert.equal((await run(query)).status, 400)
  }
  assert.equal((await run('', 'POST')).status, 405)
  const res = await run('?ticker=XMAS')
  assert.equal(res.status, 503)
  assert.equal(await res.text(), '')
})

test('large JSON integers stay exact without modifying quoted strings', () => {
  const data = parseOrdJson(
    '{"note":"text \\"1234567890123456789\\"","amount":340282366920938463463374607431768211455,"supply":"12345678901234567890","fee":170,"fraction":1.01}',
  )
  assert.equal(data.note, 'text "1234567890123456789"')
  assert.equal(data.amount, '340282366920938463463374607431768211455')
  assert.equal(data.supply, '12345678901234567890')
  assert.equal(data.fee, 170)
  assert.equal(data.fraction, 1.01)
})

test('parallel visitors share a request and one retry after a short rate limit', async (t) => {
  let calls = 0
  t.after(
    mocked(() =>
      ++calls === 1 ? new Response(null, { status: 429, headers: { 'Retry-After': '1' } }) : result([]),
    ),
  )
  const read = () => api.fetch(new Request('https://example.org/api/market?ticker=ZZZZ'))
  const responses = await Promise.all([read(), read(), read()])
  assert.deepEqual(
    responses.map((r) => r.status),
    [200, 200, 200],
  )
  assert.equal(calls, 2)
  assert.equal((await read()).status, 200)
  assert.equal(calls, 2)
})

test('cached market records carry their original timestamp and expire after an outage', async (t) => {
  let clock = Date.now()
  t.mock.method(Date, 'now', () => clock)
  let online = true
  t.after(
    mocked(() =>
      online ? result([offer]) : new Response(null, { status: 429, headers: { 'Retry-After': '120' } }),
    ),
  )
  const read = () =>
    api.fetch(new Request('https://example.org/api/market?ticker=' + encodeURIComponent(offer.tick)))
  const fresh = await (await read()).json()
  online = false
  clock += 60_000
  const fallback = await (await read()).json()
  assert.equal(fallback.stale, true)
  assert.equal(fallback.checked, fresh.checked)
  assert.deepEqual(fallback.offers, fresh.offers)
  clock += 900_000
  assert.equal((await read()).status, 503)
})
