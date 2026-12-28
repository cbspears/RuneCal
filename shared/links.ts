import { validTicker } from './runes.js'
import { canonical } from './types.js'

export const site = 'https://runecal.com'

export function runePath(name: string, page = 'Calendar', offers = false) {
  if (!validTicker(name)) throw new RangeError('Invalid Rune name')
  // Fragments preserve the originating view. A crawler only needs the path.
  const view = page.toLowerCase()
  return (
    '/rune/' +
    canonical(name) +
    (view === 'calendar' && !offers ? '' : '#' + view + (offers ? '/offers' : ''))
  )
}

export function cardPath(name: string) {
  if (!validTicker(name)) throw new RangeError('Invalid Rune name')
  return '/cards/' + canonical(name) + '.png'
}

export function pathTicker(path: string) {
  const match = /^\/rune\/([^/]+)\/?$/i.exec(path)
  if (!match || match[1].length > 256) return ''
  try {
    const raw = decodeURIComponent(match[1])
    return validTicker(raw) ? canonical(raw) : ''
  } catch {
    return ''
  }
}
