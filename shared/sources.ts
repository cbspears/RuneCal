import { blockOf, canonical, FIRST_SHORT, heightOf, type Chain, type Etch, type RuneInfo } from './types.js'
import { GENESIS, INTERVAL, LAST_UNLOCK, QUARTER } from './runes.js'

const env = typeof process === 'undefined' ? {} : process.env
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const ord = env.ORD_URL || 'https://charlie.ordinals.net'
const ordServers = env.ORD_URL ? [ord] : [ord, 'https://ordinals.unisat.io']
const explorers = env.ESPLORA_URL
  ? [env.ESPLORA_URL]
  : ['https://mempool.space/api', 'https://blockstream.info/api']

type RequestOptions = { allow404?: boolean; exact?: boolean; text?: boolean; signal?: AbortSignal }

// Protect large unsigned integers before parsing. Match entire JSON strings
// first so a long number in a string (including escaped text) stays untouched.
// ord emits u128 amounts in decimal integer notation.
export function parseOrdJson(data: string) {
  const tokens = /"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g
  return JSON.parse(data.replace(tokens, (token) => (/^\d{16,}$/.test(token) ? '"' + token + '"' : token)))
}

async function json<T>(hosts: string[], path: string, options: RequestOptions = {}): Promise<T> {
  let failure = new Error('No service configured')
  for (const host of hosts) {
    try {
      const res = await fetch(host.replace(/\/$/, '') + path, {
        headers: { Accept: 'application/json' },
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
        signal: options.signal ?? AbortSignal.timeout(8500),
      })
      if (res.status === 404 && options.allow404) return null as T
      if (!res.ok) throw new Error('HTTP ' + res.status)
      const data = await res.text()
      if (options.text) return data.trim() as T
      return options.exact ? parseOrdJson(data) : JSON.parse(data)
    } catch (e) {
      failure = new Error(path.split('/').slice(0, 2).join('/') + ' ' + (e as Error).message)
    }
  }
  throw failure
}

interface Entry {
  block: number
  etching: string
  number: number
  spaced_rune: string
  timestamp: number
  divisibility: number
  premine: string | number
  burned: string | number
  mints: string | number
  symbol: string | null
  terms: { amount: string | number | null; cap: string | number | null } | null
}

export function parseEtch(id: string, r: Entry): Etch {
  if (
    !/^\d+:\d+$/.test(id) ||
    Number(id.split(':')[0]) !== r.block ||
    !/^[a-f0-9]{64}$/.test(r.etching) ||
    !/^[A-Z]+(?:•[A-Z]+)*$/.test(r.spaced_rune) ||
    !Number.isSafeInteger(r.timestamp) ||
    !Number.isSafeInteger(r.number) ||
    !/^\d{1,39}$/.test(String(r.premine)) ||
    !Number.isInteger(r.divisibility) ||
    r.divisibility < 0 ||
    r.divisibility > 38
  ) {
    throw new Error('Invalid ord entry')
  }
  return {
    name: r.spaced_rune,
    id,
    number: r.number,
    tx: r.etching,
    time: r.timestamp,
    premine: String(r.premine),
    divisibility: r.divisibility,
    mintTerms: !!r.terms && BigInt(r.terms.amount ?? 0) > 0n && BigInt(r.terms.cap ?? 0) > 0n,
    fee: null,
    vsize: null,
  }
}

export async function withFee(etch: Etch): Promise<Etch> {
  const tx = await json<{
    fee: number
    weight: number
    txid: string
    status: { confirmed: boolean; block_height: number }
  }>(explorers, '/tx/' + etch.tx)
  if (
    tx.txid !== etch.tx ||
    tx.status.block_height !== blockOf(etch) ||
    !tx.status.confirmed ||
    !Number.isSafeInteger(tx.fee) ||
    tx.fee < 0 ||
    !Number.isSafeInteger(tx.weight) ||
    tx.weight <= 0
  ) {
    throw new Error('Could not confirm etch transaction')
  }
  return { ...etch, fee: tx.fee, vsize: Math.ceil(tx.weight / 4) }
}

export async function fetchRune(name: string, signal?: AbortSignal): Promise<RuneInfo | null> {
  const rune = await json<{ id: string; entry: Entry; mintable: boolean } | null>(
    ordServers,
    '/rune/' + name,
    { allow404: true, exact: true, signal },
  )
  if (!rune) return null
  const r = rune.entry
  if (canonical(r.spaced_rune) !== name) throw new Error('Ticker mismatch')
  if (
    typeof rune.mintable !== 'boolean' ||
    (r.symbol !== null && (typeof r.symbol !== 'string' || [...r.symbol].length > 1)) ||
    ![r.burned, r.mints, r.premine].every((n) => /^\d{1,39}$/.test(String(n)))
  )
    throw new Error('Invalid supply data')
  const amount = BigInt(r.terms?.amount ?? 0)
  const issued = BigInt(r.premine) + BigInt(r.mints) * amount
  if (BigInt(r.burned) > issued) throw new Error('Invalid burned amount')
  const fixed = !r.terms || amount === 0n || BigInt(r.mints) >= BigInt(r.terms.cap ?? 0)
  return {
    etch: parseEtch(rune.id, r),
    divisibility: r.divisibility,
    symbol: r.symbol,
    mintable: rune.mintable,
    fixed,
    issued: String(issued),
    burned: String(r.burned),
  }
}

export interface Header {
  height: number
  id: string
  previousblockhash: string
  timestamp: number
}
export async function loadHeaders(previous?: Chain, progress?: (height: number) => void, signal?: Header) {
  // Walk the hash-linked headers back to the last cached tip. If it has
  // reorganized, rebuild from the start of the tracked era.
  const times: number[] = []
  let hash = ''
  let expected = ''
  let target = previous ? heightOf(previous) : FIRST_SHORT - 1
  let cursor: number | undefined
  let base = previous
  do {
    const headers: Header[] =
      cursor === undefined &&
      signal &&
      previous &&
      signal.height === target + 1 &&
      signal.previousblockhash === previous.tipHash
        ? [signal]
        : await json<Header[]>(explorers, cursor === undefined ? '/blocks' : '/blocks/' + cursor)
    if (!headers.length) throw new Error('Empty Bitcoin response')
    for (const block of headers) {
      if (
        !Number.isSafeInteger(block.height) ||
        !Number.isSafeInteger(block.timestamp) ||
        !/^[0-9a-f]{64}$/.test(block.id) ||
        (expected && (block.height !== cursor || block.id !== expected))
      ) {
        throw new Error('Bitcoin headers do not connect')
      }
      if (!hash) {
        if (block.height < target || block.height < FIRST_SHORT) throw new Error('Stale Bitcoin tip')
        hash = block.id
      }
      if (base && block.height === target && block.id !== base.tipHash) {
        base = undefined
        target = FIRST_SHORT - 1
      }
      if (block.height <= target) break
      times.push(block.timestamp)
      expected = block.previousblockhash
      cursor = block.height - 1
      if (cursor < FIRST_SHORT) break
    }
    progress?.(headers[0].height)
    if (
      cursor === undefined ||
      cursor < target ||
      cursor < FIRST_SHORT ||
      (cursor === target && expected === base?.tipHash)
    )
      break
    if (cursor === target && expected !== base?.tipHash) {
      base = undefined
      target = FIRST_SHORT - 1
    }
    await sleep(400)
  } while (true)
  return {
    times: [...(base?.times ?? []), ...times.reverse()],
    tipHash: hash,
    checked: Math.floor(Date.now() / 1000),
    reorganized: !!previous && !base,
  }
}

export async function getIndexStatus() {
  const status = await json<{
    chain: string
    height: number
    runes: number
    rune_index: boolean
    unrecoverably_reorged: boolean
  }>(ordServers, '/status')
  if (
    status.chain !== 'mainnet' ||
    !status.rune_index ||
    status.unrecoverably_reorged ||
    !Number.isSafeInteger(status.height) ||
    !Number.isSafeInteger(status.runes) ||
    status.runes < 1
  )
    throw new Error('Rune index unavailable')
  return { height: status.height, count: status.runes }
}

export async function verifyIndexBlock(height: number, hash: string) {
  const ordHash = await json<string>(ordServers, '/blockhash/' + height, { text: true })
  if (ordHash !== hash) throw new Error('Bitcoin and ord disagree on the block hash')
}

type Page = { entries: [string, Entry][]; next: number | null; more: boolean }
export async function collectEtches(
  from: number,
  to: number,
  progress?: (n: number) => void,
  minimumCount = 0,
) {
  const found = new Map<string, Etch>()
  // The index is newest first, with a consecutive number for every etch.
  // Save counts at exact cutoffs before filtering out reserved names. This
  // also handles an ord server ahead of our tip and quarters with no etches.
  const boundaries: Record<number, number> = {}
  const cutoffs: number[] = []
  for (let boundary = FIRST_SHORT; boundary <= Math.min(to + 1, LAST_UNLOCK + 1); boundary += QUARTER) {
    if (boundary >= from) cutoffs.push(boundary)
    if (
      (boundary - GENESIS) % INTERVAL === 0 &&
      boundary <= LAST_UNLOCK &&
      boundary + 144 >= from &&
      boundary + 144 <= to + 1
    )
      cutoffs.push(boundary + 144)
  }
  let runeCount: number | undefined
  function resultSet() {
    return { etches: [...found.values()], runeCount, boundaries }
  }
  let page = 0
  let last = Infinity
  while (true) {
    const result: Page = await json<Page>(ordServers, page ? '/runes/' + page : '/runes', { exact: true })
    if (!result.entries.length) throw new Error('Empty ord page')
    if (page === 0 && result.entries[0][1].number + 1 < minimumCount) throw new Error('Stale ord page')
    for (const [id, entry] of result.entries) {
      if (!Number.isSafeInteger(entry.number) || entry.number < 0 || !Number.isSafeInteger(entry.block))
        throw new Error('Invalid ord sequence')
      if (entry.number < last - 1 && last !== Infinity) throw new Error('Gap in ord pages')
      last = Math.min(entry.number, last)
      if (entry.block <= to) runeCount ??= entry.number + 1
      while (cutoffs.length && entry.block < cutoffs.at(-1)!) {
        boundaries[cutoffs.pop()!] = entry.number + 1
      }
      if (entry.block < from) return resultSet()
      // Automatically assigned reserved names begin at 27 letters. They are
      // not user-chosen tickers. Page boundaries may repeat a record.
      if (entry.block > to || canonical(entry.spaced_rune).length > 26) continue
      found.set(id, parseEtch(id, entry))
    }
    progress?.(page)
    if (!result.more || result.next === null) break
    if (result.next <= page) throw new Error('Invalid ordinal page cursor')
    page = result.next
    await sleep(400)
  }
  return resultSet()
}
