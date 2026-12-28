import { canonical, type Chain, type Etch } from '../shared/types'
import { type Zone, type Drop, unlockHeight } from '../shared/runes'

export const fmt = (n: number) => n.toLocaleString('en-US')
export const shortDate = (
  day: string,
  options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' },
) => new Date(day + 'T12:00:00Z').toLocaleDateString('en-US', { ...options, timeZone: 'UTC' })
export const dateTime = (ts: number, zone: Zone, options: Intl.DateTimeFormatOptions) =>
  new Date(ts * 1000).toLocaleString('en-US', {
    ...(zone === 'UTC' ? { timeZone: 'UTC' } : {}),
    ...options,
    hourCycle: 'h23',
  })
export const clock = (ts: number, zone: Zone) => dateTime(ts, zone, { hour: '2-digit', minute: '2-digit' })
export const stamp = (ts: number, zone: Zone) =>
  dateTime(ts, zone, { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })
export function duration(s: number) {
  const secs = Math.max(0, Math.round(s))
  if (secs < 60) return secs + 's'
  if (secs < 3600) return Math.floor(secs / 60) + 'm ' + String(secs % 60).padStart(2, '0') + 's'
  if (secs < 86400) return Math.floor(secs / 3600) + 'h ' + (Math.floor(secs / 60) % 60) + 'm'
  return Math.floor(secs / 86400) + 'd ' + (Math.floor(secs / 3600) % 24) + 'h'
}
export const blockUrl = (height: number) => 'https://mempool.space/block/' + height
export const txUrl = (txid: string) => 'https://mempool.space/tx/' + txid
export const ordUrl = (name: string) => 'https://ordinals.com/rune/' + canonical(name)
export const marketUrl = (name: string) => 'https://unisat.io/runes/market?tick=' + encodeURIComponent(name)
export function readLocal<T>(key: string, fallback: T): T {
  try {
    // Keep preferences on the original hostname and in existing portable copies.
    // An empty RuneCal list must take precedence over an older list.
    const raw = localStorage.getItem('runecal:' + key) ?? localStorage.getItem('runedrop:' + key)
    if (raw) return JSON.parse(raw)
  } catch {
    /* Private storage can be unavailable. */
  }
  return fallback
}

export function storeLocal(key: string, value: unknown) {
  try {
    localStorage.setItem('runecal:' + key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export async function copy(value: string) {
  try {
    await navigator.clipboard.writeText(value)
    return true
  } catch {
    const textarea = document.createElement('textarea')
    textarea.value = value
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    ;(document.querySelector('dialog[open]') ?? document.body).append(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    textarea.remove()
    return ok
  }
}

export function saveFile(name: string, body: string, type: string) {
  const anchor = document.createElement('a')
  const url = URL.createObjectURL(new Blob([body], { type }))
  anchor.href = url
  anchor.download = name
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function exportDay(day: string, blocks: Drop[], etches: Map<string, Etch>, chain: Chain) {
  const rows = ['ticker,unlock_block,unlock_time_utc,estimated,status,rune_id,etch_fee_sats,etch_txid']
  for (const block of blocks) {
    for (const name of block.tickers) {
      const e = etches.get(name)
      rows.push(
        [
          name,
          block.height,
          new Date(block.time * 1000).toISOString(),
          block.estimated,
          block.estimated
            ? 'upcoming'
            : e
              ? 'etched'
              : chain.indexed < block.height
                ? 'indexing'
                : 'unlocked',
          e?.id,
          e?.fee,
          e?.tx,
        ].join(','),
      )
    }
  }
  saveFile('runecal-' + day + '.csv', rows.join('\r\n'), 'text/csv;charset=utf-8')
}

// Never copy a local file path, private preview host, or query string.
export function tickerUrl(name: string, page = 'Calendar', offers = false) {
  const origin = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')!.href
  return new URL('#' + page.toLowerCase() + '/rune/' + canonical(name) + (offers ? '/offers' : ''), origin)
    .href
}

export function calendarEvent(name: string, time: number) {
  const date = (ts: number) =>
    new Date(ts * 1000)
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}/, '')
  const height = unlockHeight(name)
  const body = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//RuneCal//Rune unlocks//EN',
    'BEGIN:VEVENT',
    'UID:' + name + '-' + height + '@runecal.invalid',
    'DTSTAMP:' + date(Date.now() / 1000),
    'DTSTART:' + date(time),
    'DTEND:' + date(time + 600),
    'URL:' + tickerUrl(name),
    'STATUS:TENTATIVE',
    'SUMMARY:' + name + ' estimated Rune unlock',
    'DESCRIPTION:Bitcoin block ' + height + '. Time is an estimate and will change.',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ]
  saveFile(name + '-unlock.ics', body.join('\r\n'), 'text/calendar;charset=utf-8')
}
