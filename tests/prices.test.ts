import { test } from 'node:test'
import assert from 'node:assert/strict'
import { btcQuote, readQuote, usdValue } from '../shared/prices.ts'

test('fee dollars are scaled from sats, including zero, sub-cent fees and the half-sat median', () => {
  assert.equal(usdValue(100_000_000, 64_297.23), '$64,297.23')
  assert.equal(usdValue(240_198, 49_000), '$117.70')
  assert.equal(usdValue(20.5, 50_000), '$0.01')
  assert.equal(usdValue(0, 80_000), '$0.00')
  assert.equal(usdValue(1, 80_000), '<$0.01')
})

test('a missing, stale, invalid or out-of-window price has no USD equivalent', () => {
  const now = 1800000000
  const hour = now - 3600
  const record = { time: hour, USD: 65433 }
  assert.deepEqual(readQuote({ prices: [record] }, hour, now), record)
  assert.equal(readQuote(record, null, now), null)
  assert.equal(readQuote({ prices: [{ ...record, time: now }] }, hour, now), null)
  assert.equal(readQuote({ prices: [{ ...record, time: hour - 7200 }] }, hour, now), null)
  assert.equal(readQuote({ prices: [] }, hour, now), null)
  assert.equal(readQuote({ time: now + 3600, USD: 123 }, null, now), null)
  for (const USD of [0, -1, Infinity, '64321', null, undefined])
    assert.equal(readQuote({ time: now, USD }, null, now), null)
})

test('fee hovers share in-flight requests by hour and send no ticker or account data', async (t) => {
  const urls: string[] = []
  const time = Math.floor(Date.now() / 1000)
  const hour = Math.floor(time / 3600) * 3600 - 7200
  const restore = globalThis.fetch
  t.after(() => {
    globalThis.fetch = restore
  })
  globalThis.fetch = async (input, options) => {
    assert.equal(options?.credentials, 'omit')
    assert.equal(options?.referrerPolicy, 'no-referrer')
    urls.push(String(input))
    return Response.json(urls.length === 1 ? { prices: [{ time: hour, USD: 50000 }] } : { time, USD: 60000 })
  }
  const values = await Promise.all([btcQuote(hour + 59), btcQuote(hour + 3599), btcQuote(), btcQuote()])
  assert.deepEqual(
    values.map((v) => v?.USD),
    [50000, 50000, 60000, 60000],
  )
  assert.deepEqual(urls, [
    'https://mempool.space/api/v1/historical-price?currency=USD&timestamp=' + hour,
    'https://mempool.space/api/v1/prices',
  ])
})
