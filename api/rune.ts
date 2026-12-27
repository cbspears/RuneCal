import { fetchRune } from '../shared/sources.js'

// A same-origin path for public ord records, including older names that
// predate the daily archive. Accept a single canonical protocol ticker.
export default {
  async fetch(request: Request) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405 })
    const params = new URL(request.url).searchParams
    const name = params.get('ticker')
    if (params.size !== 1 || !name || !/^[A-Z]{1,26}$/.test(name)) return new Response(null, { status: 400 })
    try {
      const info = await fetchRune(name)
      return new Response(request.method === 'HEAD' ? null : JSON.stringify(info), {
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=0, must-revalidate',
          'Vercel-CDN-Cache-Control': info ? 'public, s-maxage=20' : 'public, s-maxage=5',
        },
      })
    } catch {
      return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } })
    }
  },
}
