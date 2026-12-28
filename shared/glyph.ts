import { canonical } from './types.js'

const palettes = [
  ['#ffe0c4', '#b2490b', '#ff812d'],
  ['#e5ddff', '#5841aa', '#9684e9'],
  ['#d5f4e8', '#097f62', '#38b998'],
  ['#dceaff', '#2967b4', '#6998eb'],
  ['#ffe0e6', '#ab405d', '#f4798e'],
  ['#fcf0bf', '#996718', '#ebb228'],
  ['#def0f6', '#246d8a', '#52b1c6'],
  ['#f2dfef', '#8d488f', '#c17abc'],
]

// Visual identifiers are deterministic and do not imply affiliation.
export function glyphFor(name: string) {
  let seed = 11711
  for (const letter of canonical(name)) seed = Math.imul(seed ^ letter.charCodeAt(0), 16777619) >>> 0
  const colors = palettes[(seed >>> 4) % palettes.length]
  const cells: { x: number; y: number; tone: 1 | 2 }[] = []
  for (let y = 0; y < 7; y++) {
    for (let x = 0; x < 4; x++) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      const val = seed >>> 28
      if (val < 6 && !(x === 3 && y === 3)) continue
      const tone = val > 11 ? 2 : 1
      cells.push({ x, y, tone })
      if (x < 3) cells.push({ x: 6 - x, y, tone })
    }
  }
  return { cells, colors }
}
