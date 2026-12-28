import { canonical, FIRST_SHORT, heightOf, type Chain, type Etch } from './types.js'

export const GENESIS = 840_000
export const INTERVAL = 17_500
export const QUARTER = INTERVAL / 4
export const LAST_UNLOCK = GENESIS + 12 * INTERVAL - 1
export const BLOCK_SECONDS = 600
export const DAY = 86_400

// ord's numbering is bijective base 26, shifted so A is rune zero.
// steps[n] is the number of selectable names with n or fewer letters.
const steps = [0n]
for (let i = 0; i < 26; ++i) steps.push((steps[i] + 1n) * 26n)
export const RESERVED = steps[26]

export function validTicker(value: string) {
  return /^[a-zA-Z]+(?:[•.][a-zA-Z]+)*$/.test(value) && canonical(value).length <= 26
}

export function runeNumber(value: string) {
  if (!validTicker(value)) throw new RangeError('Use 1–26 letters with optional spacers')
  let n = 0n
  for (const c of canonical(value)) n = n * 26n + BigInt(c.charCodeAt(0) - 64)
  return n - 1n
}

export function runeName(value: bigint) {
  if (value < 0n || value >= RESERVED) throw new RangeError('Outside the selectable rune namespace')
  let n = value + 1n
  let s = ''
  while (n) {
    --n
    s = String.fromCharCode(65 + Number(n % 26n)) + s
    n /= 26n
  }
  return s
}

// Match ord's mainnet Rune::minimum_at_height, including height + 1.
// See https://github.com/ordinals/ord/blob/master/crates/ordinals/src/rune.rs
export function minimum(height: number) {
  if (height >= LAST_UNLOCK) return 0n
  const progress = Math.max(0, height + 1 - GENESIS)
  const phase = 12 - Math.floor(progress / INTERVAL)
  const start = steps[phase]
  return start - ((start - steps[phase - 1]) * BigInt(progress % INTERVAL)) / BigInt(INTERVAL)
}

export function unlockHeight(name: string) {
  const n = runeNumber(name)
  const length = canonical(name).length
  // ord returns 0 for unrestricted names. The first possible mainnet
  // etching, including names of 13 to 26 letters, is block 840,000.
  if (length > 12) return GENESIS
  const start = steps[length]
  const size = start - steps[length - 1]
  return GENESIS + (12 - length) * INTERVAL + Number(((start - n) * BigInt(INTERVAL) - 1n) / size)
}

export function namesAt(height: number) {
  if (height < FIRST_SHORT) throw new RangeError('Calendar starts at the first four-letter block')
  const lower = minimum(height)
  const upper = minimum(height - 1)
  return Array.from({ length: Number(upper - lower) }, (_, i) => runeName(upper - 1n - BigInt(i)))
}

export type Zone = 'UTC' | 'Local'

export function dayKey(seconds: number, zone: Zone) {
  const date = new Date(seconds * 1000)
  if (zone === 'Local') date.setTime(date.getTime() - date.getTimezoneOffset() * 60000)
  return date.toISOString().slice(0, 10)
}

export function shiftDay(key: string, count: number) {
  const day = new Date(key + 'T12:00:00Z')
  day.setUTCDate(day.getUTCDate() + count)
  return day.toISOString().slice(0, 10)
}

export function dayStart(key: string, zone: Zone) {
  return Date.parse(key + 'T00:00:00' + (zone === 'UTC' ? 'Z' : '')) / 1000
}

export function estimatedTime(chain: Chain, height: number, asOf: number) {
  if (height < FIRST_SHORT) return null
  const tip = heightOf(chain)
  if (height <= tip) return chain.times[height - FIRST_SHORT]
  return asOf + (height - tip) * BLOCK_SECONDS
}

export interface Drop {
  height: number
  time: number
  estimated: boolean
  tickers: string[]
}

export function dropsForDay(chain: Chain, day: string, zone: Zone, asOf: number): Drop[] {
  const start = dayStart(day, zone)
  const end = dayStart(shiftDay(day, 1), zone)
  const result: Drop[] = []
  // Bitcoin header timestamps can go backwards, including across midnight.
  // Test each header independently so we never "move" an unlock to a different day.
  if (start <= asOf + 7200) {
    chain.times.forEach((time, i) => {
      if (time < start || time >= end) return
      const height = FIRST_SHORT + i
      const tickers = namesAt(height)
      if (tickers.length) result.push({ height, time, tickers, estimated: false })
    })
  }
  const tip = heightOf(chain)
  const first = Math.max(1, Math.ceil((start - asOf) / BLOCK_SECONDS))
  for (let i = first; asOf + i * BLOCK_SECONDS < end && tip + i <= LAST_UNLOCK; i++) {
    const tickers = namesAt(tip + i)
    if (tickers.length)
      result.push({ height: tip + i, time: asOf + i * BLOCK_SECONDS, tickers, estimated: true })
  }
  return result
}

export const feeWindows = ['24h', '7d', 'Era'] as const
export type FeeWindow = (typeof feeWindows)[number]

export function ranked(etches: Etch[], range: FeeWindow, asOf: number, shortOnly: boolean) {
  const since = range === 'Era' ? 0 : asOf - (range === '7d' ? 7 : 1) * DAY
  return etches
    .filter((e) => e.time >= since && e.fee !== null && (!shortOnly || canonical(e.name).length <= 4))
    .sort((a, b) => b.fee! - a.fee! || a.number - b.number)
}

export function formatUnits(value: string, divisibility: number) {
  const digits = value.padStart(divisibility + 1, '0')
  const amount = BigInt(digits.slice(0, digits.length - divisibility)).toLocaleString('en-US')
  const fraction = digits.slice(digits.length - divisibility).replace(/0+$/, '')
  return fraction ? amount + '.' + fraction : amount
}
