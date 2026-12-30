import type { RuneInfo } from './types.js'

const U128 = (1n << 128n) - 1n
const U64 = (1n << 64n) - 1n
type Integer = number | string
type Bounds = [Integer | null, Integer | null]
export type RawTerms = {
  amount: Integer | null
  cap: Integer | null
  height?: Bounds
  offset?: Bounds
}

function uint(value: unknown, limit = U128) {
  if (
    !(typeof value === 'string' || (typeof value === 'number' && Number.isSafeInteger(value))) ||
    !/^\d{1,39}$/.test(String(value)) ||
    BigInt(value) > limit
  )
    throw new Error('Invalid unsigned integer in Rune record')
  return BigInt(value)
}

// ord uses the later of the two possible starts and the earlier end.
// Starts include their block. End heights are exclusive.
function bound(terms: RawTerms, block: number, index: 0 | 1) {
  const values: bigint[] = []
  for (const kind of ['height', 'offset'] as const) {
    const range = terms[kind]
    if (range === undefined) continue
    if (!Array.isArray(range) || range.length !== 2) throw new Error('Malformed mint window')
    const value = range[index]
    if (value === null) continue
    const height = uint(value, U64) + (kind === 'offset' ? BigInt(block) : 0n)
    values.push(height > U64 ? U64 : height)
  }
  if (!values.length) return null
  return values.reduce((a, b) => (index === 0 ? (a > b ? a : b) : a < b ? a : b)).toString()
}

export function issuance(premine: bigint, cap: bigint, amount: bigint) {
  const maximum = premine + cap * amount
  if (maximum > U128 || premine < 0n || cap < 0n || amount < 0n || cap > U128 || amount > U128)
    throw new Error('Supply exceeds the Rune protocol limit')
  return maximum
}

export function parseSupply(record: {
  block: number
  premine: Integer
  burned: Integer
  mints: Integer
  terms: RawTerms | null
}) {
  const premine = uint(record.premine)
  const mints = uint(record.mints)
  const burned = uint(record.burned)
  const raw = record.terms
  if (raw !== null && (!raw || typeof raw !== 'object' || !('cap' in raw) || !('amount' in raw)))
    throw new Error('Invalid mint terms')
  const cap = uint(raw?.cap ?? 0)
  const amount = uint(raw?.amount ?? 0)
  if (mints > cap) throw new Error('Mint count exceeds cap')
  const issued = issuance(premine, mints, amount)
  const maximum = issuance(premine, cap, amount)
  if (burned > issued) throw new Error('Burned units exceed issuance')
  return {
    issued: String(issued),
    maxSupply: String(maximum),
    burned: String(burned),
    mints: String(mints),
    fixed: issued === maximum,
    terms: raw
      ? {
          cap: String(cap),
          amount: String(amount),
          start: bound(raw, record.block, 0),
          end: bound(raw, record.block, 1),
        }
      : null,
  }
}

export function mintState(info: RuneInfo, tip: number) {
  const { terms, mintable, maxSupply, mints } = info
  if (!terms || terms.cap === '0') return maxSupply === '0' ? 'No units' : 'Fixed supply'
  if (terms.cap === mints) return 'Mint complete'
  if (mintable) return terms.amount === '0' ? 'Zero-unit mint' : 'Open mint'
  if (
    terms.start &&
    BigInt(terms.start) > BigInt(tip + 1) &&
    (!terms.end || BigInt(terms.start) < BigInt(terms.end))
  )
    return 'Scheduled'
  return 'Mint closed'
}

// Convert only a bounded ratio to a JS number. Keep the quantities exact.
export function portion(amount: bigint, total: bigint) {
  if (!total) return 0
  return Number((amount * 1_000_000n) / total) / 10_000
}

export function shareLabel(amount: bigint, total: bigint) {
  if (total === 0n) return '—'
  const pct = portion(amount, total)
  if (amount > 0n && pct < 0.01) return '<0.01%'
  if (amount < total && pct > 99.99) return '>99.99%'
  return pct.toLocaleString('en-US', { maximumFractionDigits: 2 }) + '%'
}

export type PlanInputs = { premine: string; amount: string; cap: string }

// Parse the two token amounts using the same precision. A mint cap counts
// transactions, so it must be a whole number even for a divisible Rune.
export function planSupply(fields: PlanInputs) {
  const integer = /^(?:\d+|\d{1,3}(?:,\d{3})+)$/
  function decimal(input: string) {
    const parts = input
      .trim()
      .replace(/^\.(?=\d)/, '0.')
      .split('.')
    if (parts.length > 2 || !integer.test(parts[0]) || !/^\d{0,38}$/.test(parts[1] ?? '')) return null
    return { whole: parts[0].replaceAll(',', ''), fraction: (parts[1] ?? '').replace(/0+$/, '') }
  }
  const p = decimal(fields.premine)
  const m = decimal(fields.amount)
  if (!p || !m)
    return {
      error: 'Enter a non-negative amount with up to 38 decimal places.',
      field: !p ? 'premine' : 'amount',
    }
  if (!integer.test(fields.cap.trim()))
    return { error: 'The mint cap must be a whole number of mints.', field: 'cap' }
  const decimals = Math.max(p.fraction.length, m.fraction.length)
  const amount = BigInt(m.whole + m.fraction.padEnd(decimals, '0'))
  const premine = BigInt(p.whole + p.fraction.padEnd(decimals, '0'))
  const cap = BigInt(fields.cap.replaceAll(',', ''))
  try {
    const maximum = issuance(premine, cap, amount)
    return { maximum, premine, amount, cap, decimals }
  } catch {
    return { error: 'This combination exceeds the Rune protocol limit. Reduce a value.', field: 'all' }
  }
}
