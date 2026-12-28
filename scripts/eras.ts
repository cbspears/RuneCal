/** Reproduce past era volumes without crawling every Rune or every block.
 * Rune numbers are sequential. The first record at or after each boundary
 * and its immediate predecessor prove the cumulative total at that height.
 */
import { writeFile, rename, mkdir } from 'node:fs/promises'
import { setTimeout as pause } from 'node:timers/promises'
import { GENESIS, INTERVAL, LAST_UNLOCK } from '../shared/runes.ts'
import { getIndexStatus } from '../shared/sources.ts'
import assert from 'node:assert/strict'

const source = (process.env.ORD_URL || 'https://charlie.ordinals.net').replace(/\/$/, '')
async function read(path: string) {
  for (let i = 0; i < 4; i++) {
    await pause(425)
    try {
      const res = await fetch(source + path, {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(10000),
      })
      if (res.ok) return await res.json()
      if (res.status === 429) {
        const seconds = Number(res.headers.get('Retry-After')) || 30
        await pause(Math.max(30, seconds) * 1000)
      }
    } catch {
      /* retry a transient transport error */
    }
    await pause(1000 * 2 ** i)
  }
  throw new Error('Could not verify ord record ' + path)
}
const seen = new Map<number, string>()
async function at(n: number) {
  const cached = seen.get(n)
  if (cached) return cached
  const { id, entry } = await read('/rune/' + n)
  assert.equal(entry.number, n)
  assert.match(id, /^\d+:\d+$/)
  assert.equal(entry.block, Number(id.split(':')[0]))
  seen.set(n, id)
  return id as string
}
const height = (id: string) => Number(id.split(':')[0])
const status = await getIndexStatus()
const rows = []
const stride = INTERVAL / 4
let floor = 1
await mkdir('.cache', { recursive: true })
for (let start = GENESIS; start <= Math.min(status.height - 6, LAST_UNLOCK + 1); start += stride) {
  const info = await read('/r/blockinfo/' + start)
  assert.equal(info.height, start)
  assert.ok(Number.isSafeInteger(info.timestamp) && info.timestamp > 0)
  let low = floor,
    high = status.count
  while (low < high) {
    const mid = Math.floor((low + high) / 2)
    if (height(await at(mid)) < start) low = mid + 1
    else high = mid
  }
  if (low === status.count) break // first post-boundary etch has not been mined yet
  const previous = await at(low - 1)
  const first = await at(low)
  assert.ok(height(previous) < start && height(first) >= start)
  floor = low
  rows.push({ start, time: info.timestamp, number: low, previous, first })
  console.log('Verified', start, 'first Rune number', low)
  await writeFile('.cache/eras.partial.json', JSON.stringify(rows, null, 2) + '\n')
}
assert.ok(rows.length >= 33)
await rename('.cache/eras.partial.json', 'data/eras.json')
