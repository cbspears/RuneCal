import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { etchingHtml } from '../server/metadata.ts'
import { describe, socialCard, socialRequest, tickerHtml } from '../server/social.ts'
import { runePath, cardPath, pathTicker } from '../shared/links.ts'
import { glyphFor } from '../shared/glyph.ts'
import image from '../api/card.ts'
import config from '../vercel.json' with { type: 'json' }

const shell = readFileSync('index.html', 'utf8')
test('social links expose only the canonical name before the fragment', () => {
  assert.equal(runePath('B.t.c'), '/rune/BTC')
  assert.equal(runePath('x•MAS', 'Market', true), '/rune/XMAS#market/offers')
  assert.equal(pathTicker('/rune/X%E2%80%A2MAS'), 'XMAS')
  assert.equal(cardPath('x•MAS'), '/cards/XMAS.png')
  assert.deepEqual(glyphFor('x•MAS'), glyphFor('XMAS'))
  assert.notDeepEqual(glyphFor('XMAS'), glyphFor('BTC'))
  for (const name of ['', '..', 'A/B', 'ABC1', '%3Cscript%3E', '%', 'A'.repeat(27)]) {
    assert.equal(pathTicker('/rune/' + name), '')
    assert.throws(() => runePath(name))
    const answer = socialRequest(new Request('https://example.org/rune/' + name), false)
    assert.ok(answer instanceof Response && answer.status === 404)
  }
})
test('card endpoints reject untrusted data and normalize spaced names to a fixed origin', async () => {
  const request = (s: string) => new Request('https://example.org/' + s)
  assert.equal(socialRequest(request('api/ticker?ticker=BTC'), false), 'BTC')
  assert.equal(socialRequest(request('cards/XMAS.png?ticker=FAKE'), true), 'XMAS')
  const redirect = socialRequest(request('rune/b.t.c?tracking=private'), false)
  assert.ok(redirect instanceof Response)
  assert.equal(redirect.status, 308)
  assert.equal(redirect.headers.get('location'), 'https://runecal.com/rune/BTC')
  assert.equal(
    (await image.fetch(new Request('https://example.org/cards/BTC.png', { method: 'POST' }))).status,
    405,
  )
  assert.equal((await image.fetch(request('api/card?ticker=BTC&ticker=FAKE'))).status, 404)
})
test('unfurlers get one unique set of Open Graph and X tags before script execution', () => {
  for (const name of ['BTC', 'A', 'ZZZZ', 'XMAS', 'W'.repeat(26)]) {
    const card = describe(name)
    const html = tickerHtml(shell, card)
    for (const [attr, content] of Object.entries({
      'og:url': card.url,
      'og:title': card.title,
      'og:image': card.image,
      'twitter:image': card.image,
      'twitter:card': 'summary_large_image',
      'twitter:title': card.title,
      'og:image:alt': card.alt,
      'twitter:image:alt': card.alt,
    })) {
      assert.equal(html.split('"' + attr + '"').length, 2)
      assert.ok(html.includes('"' + attr + '" content="' + content + '"'), attr)
    }
    assert.ok(html.includes('<link rel="canonical" href="' + card.url + '"'))
    assert.ok(!html.includes('/share.png'))
    assert.ok(html.includes('<title>' + card.title + '</title>'))
    assert.ok(!/available to etch/i.test(html))
  }
  assert.match(describe('BTC').description, /#1,013,833/)
  assert.match(describe('XMAS').description, /240,198 sats/)
  assert.match(describe('ZZZZ').description, /980000:292/)
})
test('an unavailable index cannot turn an unknown card into an availability claim', async (t) => {
  const old = globalThis.fetch
  t.after(() => {
    globalThis.fetch = old
  })
  globalThis.fetch = async () => {
    throw Error('not connected')
  }
  const card = await socialCard('SOMELONGERNAMES')
  assert.equal(card.id, undefined)
  assert.ok(card.description.includes('#840,000'))
})
test('rendered social PNGs are 1200 × 630 and visibly different per ticker', async () => {
  const load = async (name: string) => {
    const res = await image.fetch(new Request('https://runecal.com' + cardPath(name)))
    assert.equal(res.status, 200)
    assert.equal(res.headers.get('content-type'), 'image/png')
    assert.ok(res.headers.get('content-disposition')?.includes('runecal-' + name + '.png'))
    const bytes = Buffer.from(await res.arrayBuffer())
    assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10])
    assert.equal(bytes.readUInt32BE(16), 1200)
    assert.equal(bytes.readUInt32BE(20), 630)
    assert.ok(bytes.length < 5_000_000)
    return bytes
  }
  const [a, b] = await Promise.all([load('BTC'), load('XMAS')])
  assert.ok(!a.equals(b))
  const head = await image.fetch(new Request('https://runecal.com/cards/BTC.png', { method: 'HEAD' }))
  assert.equal(head.body, null)
})
test('the pre-paint appearance script is explicitly allowed in the hosted content security policy', () => {
  const script = shell.match(/<script id="appearance">([\s\S]*?)<\/script>/)?.[1]
  assert.ok(script)
  const digest = createHash('sha256').update(script).digest('base64')
  const csp = config.headers[0].headers.find((h) => h.key === 'Content-Security-Policy')!.value
  assert.ok(csp.includes("script-src 'self' 'sha256-" + digest + "'"))
})

test('the standalone etching guide has its own canonical link and preview metadata', () => {
  const page = etchingHtml(shell)
  assert.match(page, /<title>How to etch a Bitcoin Rune \| RuneCal<\/title>/)
  assert.ok(page.includes('rel="canonical" href="https://runecal.com/etching"'))
  assert.ok(page.includes('property="og:url" content="https://runecal.com/etching"'))
  assert.ok(page.includes('property="og:type" content="article"'))
  assert.ok(page.includes('property="og:image" content="https://runecal.com/etching.png"'))
  assert.ok(page.includes('name="twitter:image" content="https://runecal.com/etching.png"'))
  assert.ok(!page.includes('rel="preload" as="image"'))
  assert.ok(page.includes('name="twitter:title" content="How to etch a Bitcoin Rune | RuneCal"'))
  assert.equal(page.split('property="og:title"').length, 2)
  assert.ok(config.rewrites.some((r) => r.source === '/etching' && r.destination === '/etching.html'))
})
