import { INTERVAL, LAST_UNLOCK, QUARTER, validTicker } from './runes.js'
import { blockOf, FIRST_SHORT, heightOf, type Chain, type Etch } from './types.js'
import {
  collectEtches,
  getIndexStatus,
  verifyIndexBlock,
  loadHeaders,
  withFee,
  type Header,
} from './sources.js'

export const nowSeconds = () => Math.floor(Date.now() / 1000)

export function validChain(chain: Chain | null | undefined): chain is Chain {
  return (
    !!chain &&
    Array.isArray(chain.times) &&
    chain.times.length > 0 &&
    chain.times.every((t) => Number.isSafeInteger(t) && t > 0) &&
    Number.isInteger(chain.indexed) &&
    chain.indexed >= FIRST_SHORT - 1 &&
    chain.indexed <= heightOf(chain) &&
    (chain.runeCount === undefined || (Number.isSafeInteger(chain.runeCount) && chain.runeCount > 0)) &&
    (chain.boundaries === undefined ||
      (!!chain.boundaries &&
        typeof chain.boundaries === 'object' &&
        !Array.isArray(chain.boundaries) &&
        Object.entries(chain.boundaries).every(
          ([height, count]) =>
            Number(height) >= FIRST_SHORT &&
            Number(height) <= Math.min(chain.indexed + 1, LAST_UNLOCK + 1) &&
            ((Number(height) - FIRST_SHORT) % QUARTER === 0 ||
              (Number(height) - FIRST_SHORT) % INTERVAL === 144) &&
            Number.isSafeInteger(count) &&
            count > 0 &&
            count <= (chain.runeCount ?? Infinity),
        ))) &&
    Number.isInteger(chain.checked) &&
    chain.checked > 0 &&
    chain.checked <= nowSeconds() + 60 &&
    /^[a-f0-9]{64}$/.test(chain.tipHash) &&
    Array.isArray(chain.etches) &&
    chain.etches.every(
      (e) =>
        e &&
        typeof e.name === 'string' &&
        validTicker(e.name) &&
        /^[A-Z•]+$/.test(e.name) &&
        typeof e.premine === 'string' &&
        /^\d{1,39}$/.test(e.premine) &&
        Number.isInteger(e.divisibility) &&
        e.divisibility >= 0 &&
        e.divisibility <= 38 &&
        Number.isSafeInteger(e.number) &&
        Number.isSafeInteger(e.time) &&
        typeof e.mintTerms === 'boolean' &&
        ((e.fee === null && e.vsize === null) ||
          (e.fee !== null &&
            e.vsize !== null &&
            Number.isSafeInteger(e.fee) &&
            e.fee >= 0 &&
            Number.isSafeInteger(e.vsize) &&
            e.vsize > 0)) &&
        typeof e.id === 'string' &&
        blockOf(e) <= chain.indexed &&
        /^[a-f0-9]{64}$/.test(e.tx) &&
        /^\d+:\d+$/.test(e.id) &&
        e.time === chain.times[blockOf(e) - FIRST_SHORT],
    )
  )
}

export async function checkBlocks(chain: Chain, signal?: Header) {
  const headers = await loadHeaders(chain, undefined, signal)
  const { reorganized, ...fields } = headers
  // Until ord has reindexed, never claim a name is open on a reorganized chain.
  return {
    ...chain,
    ...fields,
    ...(reorganized ? { etches: [], indexed: FIRST_SHORT - 1, runeCount: undefined, boundaries: {} } : {}),
  }
}

export async function checkEtches(chain: Chain) {
  const status = await getIndexStatus()
  const through = Math.min(heightOf(chain), status.height)
  if (through <= chain.indexed) return chain
  const from = Math.max(chain.indexed - 5, FIRST_SHORT)
  const [batch] = await Promise.all([
    collectEtches(from, through, undefined, status.count),
    through === heightOf(chain) && verifyIndexBlock(through, chain.tipHash),
  ])
  const prev = new Map(chain.etches.map((e) => [e.tx, e]))
  const next = batch.etches.map((e) => {
    if (chain.times[blockOf(e) - FIRST_SHORT] !== e.time) {
      throw new Error('Waiting for Bitcoin and ord to agree')
    }
    const known = prev.get(e.tx)
    return known?.id === e.id ? known : e
  })
  return {
    ...chain,
    indexed: through,
    runeCount: batch.runeCount,
    boundaries: { ...chain.boundaries, ...batch.boundaries },
    etches: [...next, ...chain.etches.filter((e) => blockOf(e) < from)],
  }
}

export function updateFee(chain: Chain, etch: Etch) {
  return { ...chain, etches: chain.etches.map((e) => (e.tx === etch.tx && e.id === etch.id ? etch : e)) }
}

// Header freshness and fee coverage advance independently. Keep the selected
// chain authoritative and carry over only fees for matching confirmations.
export function withKnownFees(chain: Chain, previous: Chain): Chain {
  if (!chain.etches.some((e) => e.fee === null)) return chain
  const known = new Map(previous.etches.filter((e) => e.fee !== null).map((e) => [e.tx, e]))
  let changed = false
  const etches = chain.etches.map((e) => {
    if (e.fee !== null) return e
    const prior = known.get(e.tx)
    if (!prior || prior.id !== e.id || prior.time !== e.time) return e
    changed = true
    return { ...e, fee: prior.fee, vsize: prior.vsize }
  })
  return changed ? { ...chain, etches } : chain
}

type Snapshot = { chain: Chain; online: boolean; streaming: boolean; error?: string; catchingUp: boolean }

// One subscriber per browser tab (or one per local server). Block signals
// take priority over optional fee lookups, and lagging indexers retry separately.
export function followChain(initial: Chain, emit: (data: Snapshot) => void) {
  let current = initial
  let stopped = false
  let socket: WebSocket | undefined
  let streaming = false
  let online = false
  let retry = 1000
  let error: string | undefined
  let pending = false
  let nextBlock: Header | undefined
  let checkingFees = false
  let reconnect: ReturnType<typeof setTimeout>
  let timer: ReturnType<typeof setTimeout>
  let feeTimer: ReturnType<typeof setTimeout>
  const feeBackoff = new Map<string, number>()
  let heartbeat: ReturnType<typeof setInterval>
  let lastMessage = 0
  const publish = () => {
    if (!stopped)
      emit({ chain: current, online, streaming, error, catchingUp: current.indexed < heightOf(current) })
  }
  async function fillFees() {
    if (stopped || checkingFees) return
    const entry = current.etches.find((e) => e.fee === null && (feeBackoff.get(e.tx) ?? 0) <= Date.now())
    if (!entry) return
    checkingFees = true
    try {
      const updated = await withFee(entry)
      current = updateFee(current, updated)
      feeBackoff.delete(entry.tx)
      publish()
    } catch {
      feeBackoff.set(entry.tx, Date.now() + 60_000)
    } finally {
      checkingFees = false
      if (!stopped) feeTimer = setTimeout(fillFees, 650)
    }
  }
  async function refresh(block?: Header) {
    if (stopped) return
    if (pending) {
      if (block) nextBlock = block
      return
    }
    pending = true
    clearTimeout(timer)
    let indexed = true
    try {
      const next = await checkBlocks(current, block)
      current = { ...next, etches: next.indexed < current.indexed ? next.etches : current.etches }
      online = true
      error = undefined
      publish()
      if (current.indexed < heightOf(current)) {
        indexed = false
        const synced = await checkEtches(current)
        current = withKnownFees(synced, current)
        indexed = current.indexed === heightOf(current)
        publish()
      }
      void fillFees()
    } catch {
      if (indexed) online = false
      error = indexed ? 'Bitcoin data unavailable' : 'Waiting for the Rune index'
      publish()
    } finally {
      pending = false
      if (!stopped) {
        const queued = nextBlock
        nextBlock = undefined
        timer = setTimeout(() => void refresh(queued), queued ? 0 : indexed ? 30_000 : 5_000)
      }
    }
  }

  function connect() {
    if (stopped || typeof WebSocket === 'undefined') return
    try {
      socket = new WebSocket('wss://mempool.space/api/v1/ws')
    } catch {
      return
    }
    socket.onopen = () => {
      retry = 1000
      lastMessage = Date.now()
      heartbeat = setInterval(() => {
        if (Date.now() - lastMessage > 90_000) socket?.close()
        else if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ action: 'ping' }))
      }, 30_000)
      socket?.send(JSON.stringify({ action: 'want', data: ['blocks'] }))
      socket?.send(JSON.stringify({ action: 'init' }))
    }
    socket.onmessage = (event) => {
      if (stopped) return
      lastMessage = Date.now()
      let message: { block?: Header; blocks?: Header[] }
      try {
        message = JSON.parse(event.data)
      } catch {
        return
      }
      const block = message.block ?? message.blocks?.at(-1)
      if (!block || !Number.isSafeInteger(block.height)) return
      if (!streaming) {
        streaming = true
        publish()
      }
      if (
        block.height > heightOf(current) ||
        (block.height === heightOf(current) && block.id !== current.tipHash)
      ) {
        void refresh(block)
      }
    }
    socket.onclose = () => {
      clearInterval(heartbeat)
      streaming = false
      publish()
      if (!stopped) reconnect = setTimeout(connect, (retry = Math.min(60_000, retry * 2)))
    }
    socket.onerror = () => socket?.close()
  }
  connect()
  void refresh()
  return {
    refresh: () => void refresh(),
    stop() {
      stopped = true
      clearTimeout(timer)
      clearTimeout(feeTimer)
      clearTimeout(reconnect)
      clearInterval(heartbeat)
      socket?.close()
    },
  }
}
