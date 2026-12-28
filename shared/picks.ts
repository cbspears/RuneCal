import { alphabet, pairs, words, pattern } from './map.js'
import { crypto, culture, notable } from './pick-notes.js'
import { LAST_UNLOCK, minimum, runeName, unlockHeight } from './runes.js'
import { blockOf, canonical, FIRST_SHORT, type Etch } from './types.js'

export const horizons = [
  { id: '24h', label: 'Next 24 hours', blocks: 144 },
  { id: '7d', label: 'Next 7 days', blocks: 1008 },
  { id: '30d', label: 'Next 30 days', blocks: 4320 },
  { id: 'halving', label: 'To next halving', blocks: Infinity },
] as const
export type Horizon = (typeof horizons)[number]
export const groups = ['All signals', 'Crypto', 'Memes', 'Words', 'Patterns', 'Short names'] as const
export type Group = (typeof groups)[number]
const endings = ['BTC', 'ETH', 'BIT', 'USD', 'DEX', 'ORD', 'SAT', 'NFT', 'DAO', 'SOL', 'DOG', 'CAT']
const allAlike = (s: string) => s.length > 1 && s === s[0].repeat(s.length)
const matchesEnd = (name: string) =>
  name.length === 4 && endings.includes(name.slice(1)) ? name.slice(1) : ''
const repeated = (shape: string) => ['Repeat', 'Twin pairs', 'Palindrome'].includes(shape)
const scoreMap: Record<string, number> = {
  'All alike': 78,
  Palindrome: 39,
  Repeat: 49,
  'Twin pairs': 43,
  Triple: 35,
  Word: 55,
}
function classify(name: string) {
  const p = pattern(name)
  const suffix = matchesEnd(name)
  const memo = culture[name] || crypto[name] || notable[name]
  const word = words.has(name)
  const short = name.length <= 2
  const group: Group = culture[name]
    ? 'Memes'
    : crypto[name] || suffix
      ? 'Crypto'
      : short
        ? 'Short names'
        : p && p !== 'Word'
          ? 'Patterns'
          : 'Words'
  let reason = memo?.[1]
  if (!reason) {
    if (suffix)
      reason =
        'One letter in front of ' +
        suffix +
        ', a familiar ' +
        (suffix === 'CAT' || suffix === 'DOG' ? 'animal motif.' : 'crypto abbreviation.')
    else if (name.length === 1) reason = 'One of only 26 single-letter names on the entire schedule.'
    else if (p === 'All alike')
      reason = 'One of only 26 ' + name.length + '-letter names with the same letter in every position.'
    else if (short) reason = 'A compact two-letter combination. Only 676 are possible.'
    else if (p === 'Repeat')
      reason = 'The pair ' + name.slice(0, 2) + ' repeats, giving the name a two-beat rhythm.'
    else if (p === 'Twin pairs')
      reason =
        'Two matching pairs, ' +
        name.slice(0, 2) +
        ' and ' +
        name.slice(2) +
        ', make the pattern easy to spot.'
    else if (p === 'Palindrome')
      reason = 'A ' + name.length + '-letter palindrome that reads the same backward.'
    else if (p === 'Triple')
      reason =
        'Three ' +
        (name[1] === 'S' ? 'S characters' : name[1] + '’s') +
        ' in a row break up the usual random letter mix.'
    else reason = 'An exact match in the short English word list.'
  }
  const base =
    memo?.[0] ??
    (name.length === 1 ? 95 : allAlike(name) ? 78 : short ? 63 : suffix ? 57 : (scoreMap[p] ?? 50))
  return { name, height: unlockHeight(name), group, reason, word, suffix, base, shape: p }
}
type Candidate = ReturnType<typeof classify>
let catalog: string[] | undefined
const classified = new Map<string, Candidate>()
// Index the small set of interesting names, then score only the names a
// particular view needs. The calendar usually needs a single 144-block slice.
function candidateNames() {
  if (catalog) return catalog
  const names = new Set([
    ...words,
    ...alphabet,
    ...pairs,
    ...Object.keys(crypto),
    ...Object.keys(culture),
    ...Object.keys(notable),
  ])
  for (const a of alphabet) {
    for (const ending of endings) names.add(a + ending)
    for (const b of alphabet) {
      for (const s of [a + b + a, a + b + a + b, a + a + b + b, a + b + b + a, a + a + a + b, a + b + b + b])
        names.add(s)
    }
  }
  catalog = [...names]
  return catalog
}

// At a given length, protocol order is reverse ASCII order. Converting the
// two boundaries avoids doing BigInt arithmetic on thousands of later names.
function candidates(after: number, through: number) {
  if (through <= after) return []
  const min = minimum(through),
    max = minimum(after)
  if (min >= max) return []
  const first = runeName(max - 1n),
    last = runeName(min)
  const result: Candidate[] = []
  for (const name of candidateNames()) {
    if (
      name.length > first.length ||
      name.length < last.length ||
      (name.length === first.length && name > first) ||
      (name.length === last.length && name < last)
    )
      continue
    let row = classified.get(name)
    if (!row) {
      row = classify(name)
      classified.set(name, row)
    }
    result.push(row)
  }
  return result
}
export const OBSERVATION = 144
export type Trial = { total: number; hits: number }
const blank = (): Trial => ({ total: 0, hits: 0 })
// Compare only four-letter cohorts with an equal, fully observed window.
// Signals can overlap. The editorial list has no role in these denominators.
export function trackRecord(indexed: number, etches: Etch[]) {
  const cutoff = Math.min(unlockHeight('AAAA'), indexed - OBSERVATION + 1)
  const all = blank(),
    english = blank(),
    identical = blank(),
    suffixes = blank(),
    pairs = blank()
  const families = new Map<string, Trial & { names: string[] }>()
  const hits = new Set<string>()
  const fragments = new Map<string, string[]>()
  for (const e of etches) {
    const name = canonical(e.name),
      block = blockOf(e)
    if (block > indexed || block < FIRST_SHORT) continue
    if (e.name.includes('•')) {
      for (const segment of new Set(e.name.split('•'))) {
        if (segment.length < 3 || segment.length > 4) continue
        const related = fragments.get(segment) ?? []
        related.push(e.name)
        fragments.set(segment, related)
      }
    }
    if (name.length !== 4) continue
    const start = unlockHeight(name)
    if (start <= cutoff && block >= start && block < start + OBSERVATION) hits.add(name)
  }
  all.hits = hits.size
  all.total = cutoff >= FIRST_SHORT ? Number(minimum(FIRST_SHORT - 1) - minimum(cutoff)) : 0
  const report = (trial: Trial, hit: boolean) => {
    trial.total++
    if (hit) trial.hits++
  }
  for (const c of candidates(FIRST_SHORT - 1, cutoff)) {
    const hit = hits.has(c.name)
    if (c.word) report(english, hit)
    if (allAlike(c.name)) report(identical, hit)
    if (repeated(c.shape)) report(pairs, hit)
    if (c.suffix) {
      report(suffixes, hit)
      const family = families.get(c.suffix) ?? { ...blank(), names: [] as string[] }
      if (hit) family.names.push(c.name)
      report(family, hit)
      families.set(c.suffix, family)
    }
  }
  for (const family of families.values()) family.names.sort().reverse()
  const rows = [
    { label: 'All four-letter names', ...all },
    { label: 'Dictionary words', ...english },
    { label: 'Recognizable endings', ...suffixes },
    { label: 'Pairs & palindromes', ...pairs },
    { label: 'Four identical letters', ...identical },
  ]
  return { cutoff, indexed, families, rows, fragments }
}
export type TrackRecord = ReturnType<typeof trackRecord>
export type PickRow = Candidate & {
  score: number
  references: string[]
  matches?: Trial & { names: string[] }
}

export function windowFor(tip: number, horizon: Horizon) {
  const end = Math.min(tip + horizon.blocks, LAST_UNLOCK)
  return { end, quantity: tip >= end ? 0 : Number(minimum(tip) - minimum(end)) }
}

export function picks(tip: number, horizon: Horizon, record: TrackRecord) {
  const { end, quantity } = windowFor(tip, horizon)
  const list: PickRow[] = []
  for (const c of candidates(tip, end)) {
    const matches = record.families.get(c.suffix)
    // Two pseudo-observations reduce the influence of tiny samples. Even
    // a perfect history is worth fewer than twelve editorial points.
    const bonus = matches ? (12 * matches.hits) / (matches.total + 2) : 0
    const references = record.fragments.get(c.name) ?? []
    const recall = Math.min(8, 2 * Math.log2(1 + references.length))
    const score = c.base + bonus + recall + (c.word && c.shape !== 'Word' ? 3 : 0)
    list.push({ ...c, score, matches, references })
  }
  list.sort((a, b) => b.score - a.score || a.height - b.height || b.name.localeCompare(a.name))
  return { end, quantity, list }
}
export function upcomingPreview(tip: number, indexed: number, etches: Etch[]) {
  const evidence = trackRecord(indexed, etches)
  for (const horizon of horizons) {
    const result = picks(tip, horizon, evidence)
    if (result.list.length) return { id: horizon.id, list: result.list.slice(0, 3) }
  }
  return null
}
export const similarEndings = endings.join(', ')

export function editorialNote(name: string) {
  return (crypto[name] ?? culture[name] ?? notable[name])?.[1]
}
