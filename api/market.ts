import { readMarkets, readOffers } from '../shared/market.js'
import { validTicker } from '../shared/runes.js'

export default {
  async fetch(request: Request) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405 })
    const params = new URL(request.url).searchParams
    const name = params.get('ticker')
    if (params.size > (name ? 1 : 0) || (name !== null && (!validTicker(name) || !/^[A-Z•]+$/.test(name)))) {
      return new Response(null, { status: 400 })
    }
    try {
      const key = process.env.UNISAT_API_KEY
      const data = name ? await readOffers(name, key) : await readMarkets(key)
      return new Response(request.method === 'HEAD' ? null : JSON.stringify(data), {
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=10',
          'Vercel-CDN-Cache-Control': name
            ? 'public, s-maxage=30'
            : 'public, s-maxage=120, stale-while-revalidate=60',
        },
      })
    } catch {
      return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } })
    }
  },
}
