/** Exercise actual hosted routes, including the server-side JavaScript module graph. */
import assert from 'node:assert/strict'
import { validChain } from '../shared/feed.ts'
import { heightOf, type RuneInfo } from '../shared/types.ts'
import { type Markets, type OrderBook } from '../shared/market.ts'

const primary = 'https://runecal.com/'
const base = new URL(process.argv[2] || primary)
if (base.protocol !== 'https:' || base.username || base.password)
  throw new Error('Provide a public HTTPS URL')

async function query(path: string) {
  const response = await fetch(new URL(path, base.origin), {
    signal: AbortSignal.timeout(16000),
    redirect: 'error',
  })
  assert.equal(response.status, 200, path + ' returned HTTP ' + response.status)
  return response
}
const root = await query('/')
const html = await root.text()
assert.match(html, /<title>RuneCal/)
assert.ok(html.includes('<link rel="canonical" href="' + primary + '"'))
assert.ok(html.includes('<meta property="og:image" content="' + primary + 'share.png"'))
assert.ok((await (await query('/robots.txt')).text()).includes('Sitemap: ' + primary + 'sitemap.xml'))
const sitemap = await (await query('/sitemap.xml')).text()
assert.ok(sitemap.includes('<loc>' + primary + '</loc>'))
assert.ok(sitemap.includes('<loc>' + primary + 'etching</loc>'))
const guide = await (await query('/etching')).text()
assert.ok(guide.includes('rel="canonical" href="' + primary + 'etching"'))
assert.ok(guide.includes('property="og:url" content="' + primary + 'etching"'))
assert.ok(guide.includes('property="og:image" content="' + primary + 'etching.png"'))
assert.ok(guide.includes('name="twitter:image" content="' + primary + 'etching.png"'))
assert.ok(guide.includes('How to etch a Bitcoin Rune'))
if (base.href === primary) {
  const www = await fetch('https://www.runecal.com/', {
    redirect: 'manual',
    signal: AbortSignal.timeout(12000),
  })
  assert.equal(www.status, 308)
  assert.equal(www.headers.get('location'), primary)
}
assert.match(root.headers.get('content-security-policy') ?? '', /script-src 'self'/)
const script = html.match(/<script[^>]+src="([^"]+)"/)?.[1]
assert.ok(script)
assert.match((await query(script)).headers.get('content-type') ?? '', /javascript/)
assert.equal((await query('/share.png')).headers.get('content-type'), 'image/png')

assert.match(html, /<html[^>]+data-theme="dark"/)
const guideCard = await query('/etching.png')
assert.equal(guideCard.headers.get('content-type'), 'image/png')
const guideBytes = Buffer.from(await guideCard.arrayBuffer())
assert.equal(guideBytes.readUInt32BE(16), 1200)
assert.equal(guideBytes.readUInt32BE(20), 630)
const images: Buffer[] = []
for (const name of ['BTC', 'XMAS']) {
  const page = await (await query('/rune/' + name)).text()
  for (const attr of ['og:image', 'twitter:image']) {
    assert.ok(page.includes('"' + attr + '" content="' + primary + 'cards/' + name + '.png"'))
  }
  assert.ok(page.includes('property="og:url" content="' + primary + 'rune/' + name + '"'))
  const image = await query('/cards/' + name + '.png')
  assert.equal(image.headers.get('content-type'), 'image/png')
  const bytes = Buffer.from(await image.arrayBuffer())
  assert.equal(bytes.readUInt32BE(16), 1200)
  assert.equal(bytes.readUInt32BE(20), 630)
  images.push(bytes)
}
assert.ok(!images[0].equals(images[1]))
for (const [path, status] of [
  ['/rune/b.t.c', 308],
  ['/rune/NO1', 404],
  ['/cards/BTC.png', 200],
] as const) {
  const response = await fetch(new URL(path, base.origin), {
    method: 'HEAD',
    redirect: 'manual',
    signal: AbortSignal.timeout(16000),
  })
  assert.equal(response.status, status, path)
  if (status === 308) assert.equal(response.headers.get('location'), primary + 'rune/BTC')
}
console.log('Dark default, clean URLs and per-ticker social cards verified')
const data = await (await query('/api/chain')).json()
assert.ok(validChain(data), 'Invalid Bitcoin snapshot')
assert.ok(data.runeCount && data.runeCount > 220996, 'Missing all-name Rune count')
assert.ok(data.etches.some((e) => e.id === '980000:292' && e.fee === 1580))
const age = Math.floor(Date.now() / 1000) - data.checked
assert.ok(age < 180, 'Bitcoin snapshot is older than three minutes')
console.log('Bitcoin', heightOf(data), 'ord', data.indexed, 'snapshot age', age, 'seconds')
const record: RuneInfo = await (await query('/api/rune?ticker=ZZZZ')).json()
assert.equal(record.etch.id, '980000:292')
assert.equal(record.issued, record.maxSupply)
assert.equal(record.terms, null)
const xkcd: RuneInfo = await (await query('/api/rune?ticker=XKCD')).json()
assert.equal(xkcd.etch.id, '981758:3591')
assert.equal(xkcd.terms?.amount, '21000')
assert.equal(xkcd.terms?.cap, '97000')
assert.equal(xkcd.maxSupply, '2100000000')
assert.equal(BigInt(xkcd.issued), BigInt(xkcd.etch.premine) + BigInt(xkcd.mints) * BigInt(xkcd.terms!.amount))
console.log('Etching guide, fixed and mintable supply records verified')
const markets: Markets = await (await query('/api/market')).json()
assert.equal(markets.kind, 'markets')
assert.ok(Array.isArray(markets.rows))
const ticker = markets.rows[0]?.name ?? 'ZZZZ'
const book: OrderBook = await (await query('/api/market?ticker=' + encodeURIComponent(ticker))).json()
assert.equal(book.kind, 'offers')
assert.equal(book.name, ticker)
assert.ok(book.count >= book.offers.length && book.offers.length <= 8)
for (const o of book.offers) assert.deepEqual(Object.keys(o).sort(), ['amount', 'rate', 'total'])
console.log('UniSat', ticker, book.count, 'listings', book.stale ? '(cached after outage)' : '')
console.log('Hosted assets and API checks passed')
