import openings from '../data/openings.json' with { type: 'json' }
import records from '../data/eras.json' with { type: 'json' }
import { GENESIS, INTERVAL, LAST_UNLOCK, minimum, QUARTER, unlockHeight } from './runes.js'
import { blockOf, canonical, FIRST_SHORT, heightOf, type Chain, type Etch } from './types.js'

export const SCHEDULE = LAST_UNLOCK + 1 - GENESIS
const history = new Map(records.map((row) => [row.start, row]))

// Block progress and name progress are independent, particularly for one-
// and two-letter names where many consecutive blocks unlock nothing.
export function schedule(height: number) {
  const done = Math.max(0, Math.min(SCHEDULE, height - GENESIS + 1))
  const index = Math.max(0, Math.min(11, Math.floor((height - GENESIS) / INTERVAL)))
  return { done, index, completed: Math.floor(done / INTERVAL), remaining: SCHEDULE - done }
}

export function eraAt(length: number, tip: number) {
  if (!Number.isInteger(length) || length < 1 || length > 12)
    throw new RangeError('Unlock eras run from 12 letters to 1')
  const start = GENESIS + (12 - length) * INTERVAL
  const end = start + INTERVAL - 1
  const blocks = Math.max(0, Math.min(INTERVAL, tip - start + 1))
  const first = 'Z'.repeat(length)
  const last = 'A'.repeat(length)
  const total = 26n ** BigInt(length)
  const unlocked = minimum(start - 1) - minimum(start + blocks - 1)
  return {
    length,
    start,
    end,
    blocks,
    first,
    last,
    firstBlock: unlockHeight(first),
    total,
    unlocked,
    complete: blocks === INTERVAL,
    future: blocks === 0,
  }
}

const initial = new Map(openings.map((row) => [row.start - 144, row]))
export const historicalEtches = openings.flatMap((row) =>
  row.z && blockOf(row.z) < FIRST_SHORT ? [row.z] : [],
)

export function eraHistory(chain: Chain) {
  const tip = heightOf(chain)
  function before(start: number) {
    if (start > chain.indexed + 1) return undefined
    if (start === chain.indexed + 1 && chain.runeCount !== undefined) return chain.runeCount
    return history.get(start)?.number ?? initial.get(start - 144)?.number ?? chain.boundaries?.[start]
  }
  function count(start: number, endExclusive: number) {
    const stop = Math.min(endExclusive, chain.indexed + 1)
    if (stop <= start) return null
    const a = before(start),
      b = before(stop)
    return a === undefined || b === undefined || b < a ? null : b - a
  }
  const names = new Map<string, Etch>()
  const groups = new Map<number, Etch[]>()
  for (const etch of chain.etches) {
    const height = blockOf(etch)
    if (height > chain.indexed) continue
    names.set(canonical(etch.name), etch)
    const group = Math.floor((height - GENESIS) / INTERVAL)
    const items = groups.get(group) ?? []
    items.push(etch)
    groups.set(group, items)
  }
  return Array.from({ length: 12 }, (_, i) => {
    const era = eraAt(12 - i, tip)
    const { start, end, first } = era
    const fixed = initial.get(start)?.z
    const sample = start >= FIRST_SHORT ? names.get(first) : fixed
    const z = sample && blockOf(sample) <= chain.indexed ? sample : null
    const quarters = Array.from({ length: 4 }, (_, q) => {
      const from = start + q * QUARTER
      return { from, count: count(from, from + QUARTER), complete: chain.indexed >= from + QUARTER - 1 }
    })
    const eligible = groups.get(i) ?? []
    let feeLeader: Etch | null = null
    let priced = 0
    for (const etch of eligible) {
      if (etch.fee === null) continue
      priced++
      if (
        !feeLeader ||
        etch.fee > feeLeader.fee! ||
        (etch.fee === feeLeader.fee && etch.number < feeLeader.number)
      )
        feeLeader = etch
    }
    return {
      ...era,
      quarters,
      z,
      etches: count(start, end + 1),
      opening: chain.indexed >= start + 143 ? count(start, start + 144) : null,
      inProgress: chain.indexed >= start && chain.indexed < end,
      feeLeader,
      priced,
      named: eligible.length,
      time: history.get(start)?.time ?? chain.times[start - FIRST_SHORT],
    }
  })
}

export type Era = ReturnType<typeof eraHistory>[number]
export const measures = ['All etches', 'First 144 blocks', 'First name fee'] as const
export type Measure = (typeof measures)[number]
export const measureOf = (era: Era, measure: Measure) =>
  measure === 'All etches' ? era.etches : measure === 'First 144 blocks' ? era.opening : (era.z?.fee ?? null)

export function rankedEras(eras: Era[], measure: Measure) {
  return eras
    .filter((e) => measureOf(e, measure) !== null)
    .sort((a, b) => measureOf(b, measure)! - measureOf(a, measure)! || a.start - b.start)
}
