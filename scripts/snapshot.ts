/** Build (or update) the real, portable mainnet snapshot used for the first paint. */
import { readFile, mkdir, writeFile, rename } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { FIRST_SHORT, heightOf, canonical, blockOf, type Chain } from '../shared/types.ts'
import { collectEtches, getIndexStatus, verifyIndexBlock, loadHeaders, withFee } from '../shared/sources.ts'

const destination = 'data/mainnet.json'
const partial = '.cache/snapshot.partial.json'
await mkdir('.cache', { recursive: true })
async function save(path: string, chain: Chain) {
  await writeFile(path + '.tmp', JSON.stringify(chain) + '\n')
  await rename(path + '.tmp', path)
}
const read = async (path: string) => JSON.parse(await readFile(path, 'utf8')) as Chain
const previous = await read(partial)
  .catch(() => read(destination))
  .catch(() => undefined)
const [headers, indexed] = await Promise.all([
  loadHeaders(previous, (h) => {
    if (h % 100 < 10) console.log('Bitcoin headers', h)
  }),
  getIndexStatus(),
])
const base = headers.reorganized ? undefined : previous
const tip = FIRST_SHORT + headers.times.length - 1
const through = Math.min(indexed.height, tip)
if (base && through < base.indexed) throw new Error('The index is older than the snapshot. Try again later.')
if (through === tip) await verifyIndexBlock(through, headers.tipHash)
const from = process.argv.includes('--rescan')
  ? FIRST_SHORT
  : Math.max(FIRST_SHORT, (base?.indexed ?? FIRST_SHORT) - 6)
const latest = await collectEtches(
  from,
  through,
  (p) => {
    if (p % 10 === 0) console.log('ord page', p)
  },
  indexed.count,
)
const known = new Map(base?.etches.map((e) => [e.tx, e]))
const chain: Chain = {
  times: headers.times,
  tipHash: headers.tipHash,
  checked: headers.checked,
  indexed: through,
  runeCount: latest.runeCount,
  boundaries: { ...base?.boundaries, ...latest.boundaries },
  etches: [
    ...latest.etches.map((e) => {
      const old = known.get(e.tx)
      return old?.id === e.id ? { ...e, fee: old.fee, vsize: old.vsize } : e
    }),
    ...(base?.etches ?? []).filter((e) => blockOf(e) < from),
  ],
}
for (const e of chain.etches) {
  if (chain.times[blockOf(e) - FIRST_SHORT] !== e.time) throw new Error('Inconsistent time for ' + e.name)
}
console.log(
  'Bitcoin',
  heightOf(chain),
  'ord',
  through,
  'named etches',
  chain.etches.length,
  'four letters',
  chain.etches.filter((e) => canonical(e.name).length === 4).length,
)
await save(partial, chain)
const pending = chain.etches.filter((e) => e.fee === null)
pending.sort((a, b) => canonical(a.name).length - canonical(b.name).length)
let count = 0
for (const entry of pending) {
  try {
    Object.assign(entry, await withFee(entry))
  } catch (e) {
    console.warn('Fee pending', entry.name, (e as Error).message)
    await delay(8000)
  }
  count++
  if (count % 20 === 0) {
    console.log('Fees', count, '/', pending.length)
    await save(partial, chain)
  }
  await delay(550)
}
const missing = chain.etches.filter((e) => e.fee === null)
if (missing.length) {
  await save(partial, chain)
  throw new Error('Run again to retrieve remaining ' + missing.length + ' fees')
}
await save(destination, chain)
const { unlink } = await import('node:fs/promises')
await unlink(partial)
console.log('Wrote ' + destination)
