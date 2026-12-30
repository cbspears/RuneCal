export interface Quote {
  time: number
  USD: number
}

const base = 'https://mempool.space/api/v1/'
const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
export function usdValue(sats: number, rate: number) {
  const usd = (sats * rate) / 100_000_000
  return usd > 0 && usd < 0.01 ? '<$0.01' : dollars.format(usd)
}

export function readQuote(data: unknown, hour: number | null, now: number): Quote | null {
  if (!data || typeof data !== 'object') return null
  const sample = hour === null ? data : 'prices' in data && Array.isArray(data.prices) ? data.prices[0] : null
  if (!sample || typeof sample !== 'object') return null
  const { time, USD } = sample as Quote
  if (!Number.isSafeInteger(time) || time <= 0 || !Number.isFinite(USD) || USD <= 0) return null
  // Allow modest clock drift. Never label an old quote as current or use
  // a spot quote as a substitute for a missing historical observation.
  if (hour === null ? time > now + 300 || time < now - 1800 : time > hour || time < hour - 3600) return null
  return { time, USD }
}

// One request per UTC hour across all rows, even during rapid navigation.
// Only public price timestamps leave the browser, never names or transaction IDs.
const cache = new Map<number | null, { until: number; pending: Promise<Quote | null> }>()
export function btcQuote(timestamp?: number): Promise<Quote | null> {
  const hour = timestamp === undefined ? null : Math.floor(timestamp / 3600) * 3600
  const now = Math.floor(Date.now() / 1000)
  if (hour !== null && (!Number.isSafeInteger(hour) || hour <= 0 || hour > now + 7200))
    return Promise.resolve(null)
  const found = cache.get(hour)
  if (found && found.until > now) return found.pending
  if (cache.size >= 256) cache.delete(cache.keys().next().value!)
  const path = hour === null ? 'prices' : 'historical-price?currency=USD&timestamp=' + hour
  const pending = fetch(base + path, {
    signal: AbortSignal.timeout(4500),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  })
    .then(async (res) => (res.ok ? readQuote(await res.json(), hour, now) : null))
    .catch(() => null)
    .then((quote) => {
      const entry = cache.get(hour)
      if (entry?.pending === pending) {
        entry.until = !quote ? now + 15 : hour === null || hour > now - 3600 ? now + 90 : now + 86400
      }
      return quote
    })
  cache.set(hour, { pending, until: now + 10 })
  return pending
}
