import baseline from '../data/mainnet.json' with { type: 'json' }
import { canonical, type Etch, heightOf } from '../shared/types.js'
import { runePath, cardPath, site } from '../shared/links.js'
import { validTicker, unlockHeight } from '../shared/runes.js'
import { fetchRune } from '../shared/sources.js'

// Only stable facts belong in a social preview. Networks can keep an image
// long after the source page has refreshed, so never assert availability.
const archive = new Map(baseline.etches.map((e) => [canonical(e.name), e]))
const format = (n: number) => n.toLocaleString('en-US')
export function describe(name: string, record?: Etch | null) {
  if (!validTicker(name)) throw new RangeError('Invalid Rune name')
  const key = canonical(name)
  const etch = record === undefined ? archive.get(key) : record
  if (etch && (!validTicker(etch.name) || canonical(etch.name) !== key || !/^\d+:\d+$/.test(etch.id)))
    throw new Error('Mismatched record')
  const label = etch?.name ?? key
  const genesis = etch?.id === '1:0'
  const height = unlockHeight(key)
  const id = etch?.id
  const block = '#' + format(height)
  const title = label + ' · Bitcoin Rune | RuneCal'
  const fee = etch?.fee != null && Number.isSafeInteger(etch.fee) ? format(etch.fee) + ' sats' : null
  const info = genesis
    ? 'Protocol genesis Rune · Rune ID 1:0.'
    : etch
      ? 'Rune ID ' +
        etch.id +
        ' · Etched ' +
        new Date(etch.time * 1000).toLocaleDateString('en-US', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          timeZone: 'UTC',
        }) +
        (fee ? ' · ' + fee + ' etching fee' : '') +
        '.'
      : 'First eligible at Bitcoin block ' + block + '.'
  return {
    key,
    label,
    block,
    height,
    id,
    genesis,
    title,
    url: site + runePath(key),
    image: site + cardPath(key),
    description:
      info + ' Open ' + label + ' on RuneCal to check the latest details and save it to your watchlist.',
    alt:
      label +
      ' · Bitcoin Rune' +
      (genesis ? ' · Protocol genesis' : ' · Unlock block ' + block) +
      (id ? ' · Rune ID ' + id : '') +
      ' · RuneCal',
  }
}
export type SocialCard = ReturnType<typeof describe>

export async function socialCard(name: string) {
  const card = describe(name)
  if (card.id) return card
  // Far-future names need no provider. A generous catch-up window lets us
  // discover new etches even as the embedded snapshot ages.
  const age = Math.max(0, Date.now() / 1000 - baseline.checked)
  if (card.height > heightOf(baseline) + 24 + Math.ceil(age / 180)) return card
  try {
    const current = await fetchRune(card.key, AbortSignal.timeout(1150))
    return current ? describe(name, current.etch) : card
  } catch {
    return card
  }
}

export function socialRequest(request: Request, image: boolean): string | Response {
  if (!['GET', 'HEAD'].includes(request.method))
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } })
  const url = new URL(request.url)
  const match = (image ? /^\/cards\/([^/]+)\.png$/i : /^\/rune\/([^/]+)\/?$/i).exec(url.pathname)
  let name = ''
  try {
    if (match) name = decodeURIComponent(match[1])
    else if (url.searchParams.getAll('ticker').length === 1) name = url.searchParams.get('ticker')!
  } catch {
    /* bad URL encoding */
  }
  if (!name || name.length > 51 || !validTicker(name))
    return new Response('Unknown ticker', { status: 404, headers: { 'Cache-Control': 'no-store' } })
  const key = canonical(name)
  if (key !== name) return Response.redirect(site + (image ? cardPath(key) : runePath(key)), 308)
  return key
}

export function socialHeaders(card: SocialCard, image: boolean) {
  return {
    'Content-Type': image ? 'image/png' : 'text/html; charset=utf-8',
    'Cache-Control': 'public, max-age=60, must-revalidate',
    'Vercel-CDN-Cache-Control': 'public, s-maxage=' + (card.id ? 3600 : 300) + ', stale-while-revalidate=120',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  }
}

const escapeMeta = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
export function tickerHtml(shell: string, card: SocialCard) {
  const title = escapeMeta(card.title)
  const desc = escapeMeta(card.description)
  const alt = escapeMeta(card.alt)
  // Replace the default metadata in place. Each field must have exactly one
  // value before an unfurler or a browser has executed any JavaScript.
  const metadata: Record<string, string> = {
    description: desc,
    'og:title': title,
    'og:description': desc,
    'og:url': card.url,
    'og:image': card.image,
    'og:image:alt': alt,
    'twitter:title': title,
    'twitter:description': desc,
    'twitter:image': card.image,
    'twitter:image:alt': alt,
  }
  return shell
    .replace(/<meta\s+(name|property)="([^"]+)"\s+content="[^"]*"\s*\/?>/g, (source, attr, key) =>
      Object.hasOwn(metadata, key)
        ? '<meta ' + attr + '="' + key + '" content="' + metadata[key] + '" />'
        : source,
    )
    .replace(/<link rel="canonical" href="[^"]*"\s*\/?>/, '<link rel="canonical" href="' + card.url + '" />')
    .replace(/<title>[^<]*<\/title>/, '<title>' + title + '</title>')
    .replace(
      /<noscript>[^<]*<\/noscript>/,
      '<noscript><h1>' +
        escapeMeta(card.label) +
        '</h1><p>' +
        desc +
        '</p><a href="/">RuneCal calendar</a></noscript>',
    )
}
