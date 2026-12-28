/** Compare opening demand over the same number of Bitcoin blocks, using
 * the existing quarter boundaries as bounds on the ord sequence. */
import assert from 'node:assert/strict'
import { writeFile, rename, mkdir } from 'node:fs/promises'
import { setTimeout as pause } from 'node:timers/promises'
import { GENESIS, INTERVAL, LAST_UNLOCK, unlockHeight } from '../shared/runes.ts'
import { blockOf } from '../shared/types.ts'
import { fetchRune, getIndexStatus, withFee } from '../shared/sources.ts'
import history from '../data/eras.json' with { type: 'json' }

const source = (process.env.ORD_URL || 'https://charlie.ordinals.net').replace(/\/$/, '')
const ids = new Map<number, string>()
for (const row of history) {
  ids.set(row.number, row.first)
  ids.set(row.number - 1, row.previous)
}
async function lookup(number: number) {
  const cached = ids.get(number)
  if (cached) return cached
  for (let i = 0; i < 4; i++) {
    await pause(550)
    try {
      const response = await fetch(source + '/rune/' + number, {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(10000),
      })
      if (response.ok) {
        const { id, entry } = await response.json()
        assert.equal(entry.number, number)
        assert.match(id, /^\d+:\d+$/)
        assert.equal(entry.block, Number(id.split(':')[0]))
        ids.set(number, id)
        return id as string
      }
      if (response.status === 429) await pause(30_000)
    } catch {
      /* Retry transient transport failures */
    }
    await pause(1000 * 2 ** i)
  }
  throw new Error('Could not confirm Rune number ' + number)
}
const height = (id: string) => Number(id.split(':')[0])
const status = await getIndexStatus()
const output = []
await mkdir('.cache', { recursive: true })
for (const [i, row] of history.entries()) {
  if (row.start > LAST_UNLOCK) break
  if ((row.start - GENESIS) % INTERVAL !== 0 || status.height < row.start + 150) continue
  const start = row.start + 144
  let low = row.number,
    high = history[i + 1]?.number ?? status.count
  while (low < high) {
    const mid = Math.floor((low + high) / 2)
    if (height(await lookup(mid)) < start) low = mid + 1
    else high = mid
  }
  if (low === status.count) break
  const previous = await lookup(low - 1),
    first = await lookup(low)
  assert.ok(height(previous) < start && height(first) >= start)
  const name = 'Z'.repeat(12 - (row.start - GENESIS) / INTERVAL)
  await pause(500)
  const rune = await fetchRune(name)
  const z = rune && blockOf(rune.etch) <= status.height - 6 ? await withFee(rune.etch) : null
  if (z) assert.ok(blockOf(z) >= unlockHeight(name))
  output.push({ start, number: low, previous, first, z })
  console.log('Verified opening', row.start, low - row.number, 'etches', name, z?.fee ?? 'pending')
  await writeFile('.cache/openings.partial.json', JSON.stringify(output, null, 2) + '\n')
}
assert.ok(output.length >= 9)
await rename('.cache/openings.partial.json', 'data/openings.json')
