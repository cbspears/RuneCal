export interface Etch {
  name: string
  id: string
  number: number
  tx: string
  time: number
  premine: string
  divisibility: number
  mintTerms: boolean
  fee: number | null
  vsize: number | null
}

export interface Chain {
  /** Consecutive Bitcoin header timestamps in seconds, starting at FIRST_SHORT. */
  times: number[]
  tipHash: string
  /** Short-name index is complete to this height, independent of the Bitcoin tip. */
  indexed: number
  /** All ord entries through indexed, including reserved names and the protocol entry. */
  runeCount?: number
  /** Rune counts at quarter and first-144-block boundaries, including any auto-assigned names. */
  boundaries?: Record<number, number>
  etches: Etch[]
  /** Last successful Bitcoin headers check, in seconds. */
  checked: number
}

export interface RuneInfo {
  etch: Etch
  divisibility: number
  issued: string
  maxSupply: string
  mints: string
  terms: {
    amount: string
    cap: string
    start: string | null
    end: string | null
  } | null
  burned: string
  mintable: boolean
  fixed: boolean
  symbol: string | null
}

export const FIRST_SHORT = 980000
export const heightOf = (chain: Chain) => FIRST_SHORT + chain.times.length - 1
export const canonical = (name: string) => name.toUpperCase().replaceAll(/[•.]/g, '')
export const blockOf = (etch: Etch) => Number(etch.id.split(':')[0])
