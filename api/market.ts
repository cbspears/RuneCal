import { getCache } from '@vercel/functions'
import { setTimeout as delay } from 'node:timers/promises'
import { readMarkets, readOffers, TemporaryMarketError, type MarketData } from '../shared/market.js'
import { validTicker } from '../shared/runes.js'

const warm = new Map<string, MarketData>()
const pending = new Map<string, Promise<MarketData>>()
const staleLimit = 15 * 60
function cacheKey(name: string) {
  return 'runedrop:market:v1:' + (name || 'activity')
}

async function cached(name: string) {
  const local = warm.get(name)
  if (local || !process.env.VERCEL) return local
  try {
    const data = (await getCache().get(cacheKey(name))) as MarketData | undefined
    if (name ? data?.kind === 'offers' && data.name === name : data?.kind === 'markets') return data
  } catch {
    /* best effort */
  }
}

async function refresh(name: string) {
  const prev = await cached(name)
  const age = () => Date.now() / 1000 - (prev?.checked ?? 0)
  if (prev && age() < (name ? 30 : 120)) return prev
  const key = process.env.UNISAT_API_KEY
  const read = () => (name ? readOffers(name, key) : readMarkets(key))
  try {
    let data: MarketData
    try {
      data = await read()
    } catch (err) {
      // Longer Retry-After responses must be respected. Never stall a visitor
      // through repeated calls or retry malformed/unsupported data.
      if (!(err instanceof TemporaryMarketError) || err.retryAfter > 2500) throw err
      await delay(err.retryAfter)
      data = await read()
    }
    if (warm.size >= 200) warm.delete(warm.keys().next().value!)
    warm.set(name, data)
    if (process.env.VERCEL) {
      try {
        await getCache().set(cacheKey(name), data, { ttl: staleLimit, name: 'UniSat read-only market' })
      } catch {
        /* The CDN and warm process can still reuse this result. */
      }
    }
    return data
  } catch (err) {
    if (prev && age() <= staleLimit) return { ...prev, stale: true }
    throw err
  }
}

function market(name: string) {
  const existing = pending.get(name)
  if (existing) return existing
  const job = refresh(name).finally(() => pending.delete(name))
  pending.set(name, job)
  return job
}

export default {
  async fetch(request: Request) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405 })
    const params = new URL(request.url).searchParams
    const name = params.get('ticker')
    if (params.size > (name ? 1 : 0) || (name !== null && (!validTicker(name) || !/^[A-Z•]+$/.test(name)))) {
      return new Response(null, { status: 400 })
    }
    try {
      const data = await market(name ?? '')
      return new Response(request.method === 'HEAD' ? null : JSON.stringify(data), {
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=10',
          'Vercel-CDN-Cache-Control': data.stale
            ? 'public, s-maxage=10'
            : name
              ? 'public, s-maxage=30'
              : 'public, s-maxage=120, stale-while-revalidate=60',
        },
      })
    } catch {
      return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } })
    }
  },
}
