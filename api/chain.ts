import { getCache, waitUntil } from '@vercel/functions'
import { gzipSync, gunzipSync } from 'node:zlib'
import { setTimeout as delay } from 'node:timers/promises'
import baseline from '../data/mainnet.json' with { type: 'json' }
import { checkBlocks, checkEtches, nowSeconds, updateFee, validChain, withKnownFees } from '../shared/feed.js'
import { withFee } from '../shared/sources.js'
import { heightOf, type Chain } from '../shared/types.js'

// This read-only endpoint warms the first visit. It has no request parameters
// or wallet data. Active tabs follow block announcements independently.
const cacheKey = 'runecal:bitcoin:v3'
let memory: Chain = baseline
let inFlight: Promise<Chain> | undefined
let initialized = false
let updatedAt = 0

async function restore() {
  if (initialized) return
  initialized = true
  try {
    const blob = await getCache().get(cacheKey)
    if (typeof blob !== 'string') return
    const state = JSON.parse(gunzipSync(Buffer.from(blob, 'base64')).toString())
    if (validChain(state) && state.checked > memory.checked) memory = withKnownFees(state, memory)
  } catch {
    // Runtime cache is an optimization. Every record can be rebuilt from
    // public data and the last known-good snapshot.
  }
}

async function save(chain: Chain) {
  try {
    const blob = gzipSync(JSON.stringify(chain)).toString('base64')
    await getCache().set(cacheKey, blob, { ttl: 60 * 60 * 24 * 30, name: 'Bitcoin Rune snapshot' })
  } catch {
    /* retain the warm instance, even if cache writes are unavailable */
  }
}

async function sync() {
  const oldTip = memory.tipHash
  const oldIndex = memory.indexed
  const lastCheck = memory.checked
  try {
    memory = await checkBlocks(memory)
    if (memory.indexed < heightOf(memory)) memory = await checkEtches(memory)
  } catch {
    // checked and indexed belong to the data, never to the failed attempt.
  }
  const pending = memory.etches.filter((e) => e.fee === null).slice(0, 24)
  if (oldTip !== memory.tipHash || oldIndex !== memory.indexed || memory.checked - lastCheck > 3600) {
    await save(memory)
  }
  // Keep the response fast while amortizing transaction lookups across visits.
  let changed = false
  for (const entry of pending) {
    try {
      const priced = await withFee(entry)
      memory = updateFee(memory, priced)
      changed = true
    } catch {
      /* skip unavailable transactions and retry them on a later visit */
    }
    await delay(450)
  }
  if (changed) await save(memory)
  updatedAt = Date.now()
  return memory
}

export default {
  async fetch(request: Request) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405 })
    await restore()
    if (Date.now() - updatedAt > 15_000) {
      inFlight ??= sync().finally(() => {
        inFlight = undefined
      })
      waitUntil(inFlight)
      await Promise.race([inFlight, delay(1150)])
    }
    return new Response(request.method === 'HEAD' ? null : JSON.stringify(memory), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=0, must-revalidate',
        'Vercel-CDN-Cache-Control': 'public, s-maxage=20, stale-while-revalidate=30',
        'X-Snapshot-Age': String(Math.max(0, nowSeconds() - memory.checked)),
      },
    })
  },
}
