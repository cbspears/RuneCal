import { validTicker } from './runes.js'
import { canonical } from './types.js'
import { parseOrdJson } from './sources.js'

const host = 'https://open-api.unisat.io/v3/market/runes/auction/'

export interface MarketRow {
  name: string
  id: string
  price: number
  volume: number
  holders: number
  updated: number
}
export interface Offer {
  amount: string
  rate: number
  total: number
}
export type Markets = { stale?: boolean; kind: 'markets'; rows: MarketRow[]; checked: number }
export type OrderBook = {
  stale?: boolean
  kind: 'offers'
  name: string
  offers: Offer[]
  count: number
  asOf: number
  checked: number
}
export type MarketData = Markets | OrderBook

export class TemporaryMarketError extends Error {
  constructor(public readonly retryAfter: number) {
    super('Market service temporarily unavailable')
  }
}

// The only upstream operations are UniSat's two read-only search POSTs.
// Never forward user headers, wallet addresses, order IDs, or upstream error text.
async function query(route: 'runes_types' | 'list', body: object, key?: string) {
  const response = await fetch(host + route, {
    method: 'POST',
    cache: 'no-store',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(7000),
    headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: 'Bearer ' + key } : {}) },
    body: JSON.stringify(body),
  })
  if (response.status === 429 || response.status >= 500) {
    const hint = response.headers.get('retry-after')
    const retry = hint && !/^\d+$/.test(hint) ? Date.parse(hint) - Date.now() : Number(hint) * 1000
    throw new TemporaryMarketError(Math.max(1250, retry || 0))
  }
  if (!response.ok) throw new Error('Market service unavailable')
  const json = parseOrdJson(await response.text())
  if (json.code !== 0 || !Array.isArray(json.data?.list)) throw new Error('Market query failed')
  return json.data as { list: Record<string, unknown>[]; total: number; timestamp: number }
}

const validName = (s: unknown): s is string => typeof s === 'string' && validTicker(s) && /^[A-Z•]+$/.test(s)
const positive = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0
const now = () => Math.floor(Date.now() / 1000)
const seconds = (time: unknown) =>
  positive(time) && Number.isSafeInteger(time) && time > 1e12 ? Math.floor(time / 1000) : 0

export async function readMarkets(key?: string): Promise<Markets> {
  const data = await query('runes_types', { timeType: 'day1', start: 0, limit: 60 }, key)
  const rows: MarketRow[] = []
  for (const r of data.list) {
    if (
      !validName(r.tick) ||
      typeof r.runeId !== 'string' ||
      !/^\d+:\d+$/.test(r.runeId) ||
      r.warning ||
      r.timeType !== 'day1' ||
      !positive(r.curPrice) ||
      !positive(r.btcVolume) ||
      !positive(r.holders) ||
      !Number.isSafeInteger(r.holders) ||
      !Number.isSafeInteger(r.btcVolume)
    )
      continue
    rows.push({
      name: r.tick,
      id: r.runeId,
      price: r.curPrice,
      volume: r.btcVolume,
      holders: r.holders,
      updated: seconds(r.updatedAt),
    })
  }
  rows.sort((a, b) => b.volume - a.volume)
  return { kind: 'markets', rows: rows.slice(0, 10), checked: now() }
}

export async function readOffers(name: string, key?: string): Promise<OrderBook> {
  if (!validName(name)) throw new Error('Invalid market ticker')
  const data = await query(
    'list',
    {
      filter: { nftType: 'runes', tick: name, isEnd: false },
      sort: { unitPrice: 1 },
      start: 0,
      limit: 8,
    },
    key,
  )
  if (
    !Number.isSafeInteger(data.total) ||
    data.total < 0 ||
    data.list.length > data.total ||
    data.list.length > 8 ||
    (!data.list.length && data.total)
  )
    throw new Error('Incomplete offer data')
  const offers: Offer[] = []
  for (const row of data.list) {
    if (
      !validName(row.tick) ||
      canonical(row.tick) !== canonical(name) ||
      row.nftType !== 'runes' ||
      row.marketType !== 'fixedPrice' ||
      row.status !== 'onSaleConfirm' ||
      !positive(row.price) ||
      !Number.isSafeInteger(row.price) ||
      !positive(row.unitPrice) ||
      !/^(?:\d{1,39})(?:\.\d{1,38})?$/.test(String(row.amount)) ||
      !positive(Number(row.amount))
    )
      continue
    offers.push({ amount: String(row.amount), rate: row.unitPrice, total: row.price })
  }
  if (data.total && !offers.length) throw new Error('No verifiable offers')
  offers.sort((a, b) => a.rate - b.rate)
  return {
    kind: 'offers',
    name,
    offers,
    count: data.total,
    asOf: seconds(data.timestamp) || now(),
    checked: now(),
  }
}
