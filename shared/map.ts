import { minimum, runeNumber, unlockHeight } from './runes.js'
import { canonical, type Etch } from './types.js'
import vocabulary from '../data/words.json' with { type: 'json' }

export const words = new Set(vocabulary.split(' '))
export const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')
export const pairs = alphabet.flatMap((a) => alphabet.map((b) => a + b))
const wordCounts = new Map<string, number>()
for (const word of words) {
  if (word.length === 4) {
    const prefix = word.slice(0, 2)
    wordCounts.set(prefix, (wordCounts.get(prefix) || 0) + 1)
  }
}
const fourStart = Number(runeNumber('AAAA'))
const fourEnd = fourStart + 26 ** 4

export function pattern(s: string) {
  if (s.length > 1 && new Set(s).size === 1) return 'All alike'
  if (s.length > 1 && [...s].reverse().join('') === s) return 'Palindrome'
  if (s.length === 4 && s.slice(0, 2) === s.slice(2)) return 'Repeat'
  if (s.length === 4 && s[0] === s[1] && s[2] === s[3]) return 'Twin pairs'
  if (s.length === 4 && (s.slice(0, 3) === s[0].repeat(3) || s.slice(1) === s[1].repeat(3))) return 'Triple'
  if (words.has(s)) return 'Word'
  return ''
}

export function prefixMap(height: number, etches: Etch[]) {
  const current = Math.max(fourStart, Math.min(fourEnd, Number(minimum(height))))
  const totals = new Map<string, number>()
  for (const e of etches) {
    const name = canonical(e.name)
    if (name.length === 4) {
      const key = name.slice(0, 2)
      totals.set(key, (totals.get(key) || 0) + 1)
    }
  }
  const cells = pairs.map((prefix, i) => {
    const start = fourStart + i * 676
    return {
      prefix,
      words: wordCounts.get(prefix) ?? 0,
      unlocked: Math.max(0, Math.min(676, start + 676 - current)),
      etched: totals.get(prefix) ?? 0,
      first: unlockHeight(prefix + 'ZZ'),
      last: unlockHeight(prefix + 'AA'),
    }
  })
  return {
    cells,
    unlocked: fourEnd - current,
    total: fourEnd - fourStart,
    etched: cells.reduce((sum, cell) => sum + cell.etched, 0),
  }
}
