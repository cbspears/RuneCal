import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { FeeWindow, Zone } from '../shared/runes'
import { validTicker } from '../shared/runes'
import { pathTicker, runePath } from '../shared/links'
import { followChain, nowSeconds, validChain, withKnownFees } from '../shared/feed'
import { blockOf, canonical, FIRST_SHORT, type Chain, type Etch } from '../shared/types'
import snapshot from '../data/mainnet.json'
import { historicalEtches } from '../shared/eras'
import { readLocal, storeLocal } from './utils'

export const pages = ['Calendar', 'Picks', 'Map', 'Eras', 'Etches', 'Market', 'Watchlist'] as const
export type Page = (typeof pages)[number] | 'Etching'
export type Sheet = 'search' | 'about' | 'network' | 'market-guide' | 'transfer' | null
type LiveState = Parameters<Parameters<typeof followChain>[1]>[0]
export interface Model extends LiveState {
  now: number
  asOf: number
  page: Page
  section: string
  choose: (section: string) => void
  period: FeeWindow
  setPeriod: (period: FeeWindow) => void
  zone: Zone
  setZone: (zone: Zone) => void
  open: (ticker: string, view?: 'offers') => void
  sheet: Sheet
  show: (type: Sheet) => void
  ticker: string
  offers: boolean
  close: () => void
  saved: string[]
  importSaved: (names: string[]) => void
  toggle: (name: string) => void
  etches: Map<string, Etch>
  remember: (etch: Etch) => void
  jump: (height: number) => void
  focus: { height: number } | null
  clearFocus: () => void
  toast: (message: string) => void
  refresh: () => void
}
const Context = createContext<Model>(null!)
export const useApp = () => useContext(Context)

// Portable files keep their hash routes. Hosted links expose the ticker
// in the HTTP path so social crawlers and people receive the same page.
const usePaths = __HOSTED__ && /^https?:$/.test(location.protocol)
export const pagePath = (page: Page) =>
  usePaths && page === 'Etching' ? '/etching' : (usePaths ? '/' : '') + '#' + page.toLowerCase()
function tickerPath(name: string, page: Page, offers: boolean) {
  if (usePaths) return runePath(name, page, offers)
  return pagePath(page) + '/rune/' + canonical(name) + (offers ? '/offers' : '')
}

function route() {
  const [key, part, name = '', tab] = location.hash.slice(1).split('/')
  const guide = key === 'etching' || (!key && usePaths && /^\/etching(?:\.html|\/)?$/.test(location.pathname))
  const page: Page = guide ? 'Etching' : pages.find((x) => x.toLowerCase() === key) || 'Calendar'
  const legacy = part === 'rune' && validTicker(name)
  const ticker = legacy ? canonical(name) : usePaths ? pathTicker(location.pathname) : ''
  const offers = legacy ? tab === 'offers' : part === 'offers'
  const section = ticker ? window.history.state?.section || '' : part || ''
  return { page, ticker, offers, section }
}

function initialChain(): Chain {
  const cached = readLocal<Chain | null>('mainnet-v3', null)
  if (validChain(cached) && cached.checked > snapshot.checked) return withKnownFees(cached, snapshot)
  return snapshot
}

function useLive() {
  const [state, setState] = useState<LiveState>(() => ({
    chain: initialChain(),
    online: false,
    streaming: false,
    catchingUp: false,
  }))
  const follower = useRef<ReturnType<typeof followChain> | null>(null)
  useEffect(() => {
    let lastSaved = ''
    let disposed = false
    function start(initial: Chain) {
      if (disposed) return
      follower.current = followChain(initial, (data) => {
        setState(data)
        const key = [
          data.chain.tipHash,
          data.chain.indexed,
          data.chain.etches.filter((e) => e.fee === null).length,
        ].join(':')
        if (data.online && key !== lastSaved) {
          storeLocal('mainnet-v3', data.chain)
          lastSaved = key
        }
      })
    }
    async function initialize() {
      let initial = state.chain
      if (__HOSTED__ && location.protocol === 'https:') {
        try {
          const res = await fetch('/api/chain', { credentials: 'omit', signal: AbortSignal.timeout(2200) })
          const shared = res.ok && (await res.json())
          if (validChain(shared)) {
            initial =
              shared.checked > initial.checked && shared.indexed >= initial.indexed
                ? withKnownFees(shared, initial)
                : withKnownFees(initial, shared)
            if (!disposed && initial !== state.chain) setState((s) => ({ ...s, chain: initial }))
          }
        } catch {
          /* static hosting and offline fallback */
        }
      }
      start(initial)
    }
    void initialize()
    function wake() {
      if (!document.hidden) follower.current?.refresh()
    }
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('online', wake)
    return () => {
      disposed = true
      follower.current?.stop()
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', wake)
    }
  }, [])
  return { ...state, refresh: () => follower.current?.refresh() }
}

function localWatchlist() {
  const items = readLocal<unknown>('watchlist', [])
  return Array.isArray(items)
    ? [...new Set(items.filter((item) => typeof item === 'string' && validTicker(item)).map(canonical))]
    : []
}

export function Provider({ children }: { children: ReactNode }) {
  const live = useLive()
  const [{ page, ticker, offers, section }, setRoute] = useState(route)
  const [period, setPeriod] = useState<FeeWindow>('24h')
  const [now, setNow] = useState(nowSeconds)
  const [sheet, show] = useState<Sheet>(null)
  const [zone, changeZone] = useState<Zone>(() =>
    readLocal<Zone>('zone', 'UTC') === 'Local' ? 'Local' : 'UTC',
  )
  const [message, setMessage] = useState('')
  const [focus, setFocus] = useState<{ height: number } | null>(null)
  const [saved, setSaved] = useState<string[]>(localWatchlist)
  const [historical, setHistorical] = useState(
    () => new Map<string, Etch>(historicalEtches.map((e) => [canonical(e.name), e])),
  )
  const remember = (etch: Etch) => {
    if (blockOf(etch) >= FIRST_SHORT) return
    const key = canonical(etch.name)
    setHistorical((prev) => (prev.get(key)?.tx === etch.tx ? prev : new Map(prev).set(key, etch)))
  }
  const etches = useMemo(() => {
    const result = new Map(historical)
    for (const e of live.chain.etches) result.set(canonical(e.name), e)
    return result
  }, [historical, live.chain.etches])
  const asOf = live.online ? Math.max(live.chain.checked, now) : live.chain.checked
  const dismiss = useRef<number>(0)
  const toast = (s: string) => {
    setMessage(s)
    window.clearTimeout(dismiss.current)
    dismiss.current = window.setTimeout(() => setMessage(''), 2400)
  }
  function saveWatchlist(next: string[], message: string) {
    setSaved(next)
    toast(storeLocal('watchlist', next) ? message : 'Storage unavailable. Changes last for this visit.')
  }
  function toggle(name: string) {
    const key = canonical(name)
    const has = saved.includes(key)
    const next = has ? saved.filter((n) => n !== key) : [...saved, key]
    saveWatchlist(next, key + (has ? ' removed from watchlist' : ' added to watchlist'))
  }
  function importSaved(names: string[]) {
    const next = [...new Set([...saved, ...names.filter(validTicker).map(canonical)])]
    const count = next.length - saved.length
    saveWatchlist(next, 'Added ' + count + (count === 1 ? ' ticker' : ' tickers'))
    show(null)
  }
  const close = () => {
    show(null)
    if (ticker) {
      if (window.history.state?.fromDrop) window.history.back()
      else {
        window.history.replaceState(null, '', pagePath(page))
        setRoute(route())
      }
    }
  }
  function choose(next: string) {
    window.history.replaceState(null, '', pagePath(page) + '/' + next)
    setRoute(route())
  }
  function open(name: string, view?: 'offers') {
    const hash = tickerPath(name, page, view === 'offers')
    if (ticker) window.history.replaceState(window.history.state, '', hash)
    else window.history.pushState({ fromDrop: true, section }, '', hash)
    show(null)
    setRoute(route())
  }
  function jump(height: number) {
    show(null)
    window.history.pushState(null, '', pagePath('Calendar'))
    setRoute(route())
    setFocus({ height })
  }
  useEffect(() => {
    const timer = window.setInterval(() => setNow(nowSeconds()), 15000)
    const onHash = () => {
      setRoute(route())
      show(null)
    }
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key === 'runecal:watchlist' || event.key === 'runedrop:watchlist')
        setSaved(localWatchlist())
    }
    window.addEventListener('hashchange', onHash)
    window.addEventListener('popstate', onHash)
    window.addEventListener('storage', onStorage)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('hashchange', onHash)
      window.removeEventListener('popstate', onHash)
      window.removeEventListener('storage', onStorage)
    }
  }, [])
  useEffect(() => {
    if (usePaths && ticker && location.hash.includes('/rune/')) {
      window.history.replaceState(window.history.state, '', tickerPath(ticker, page, offers))
    }
    document.title =
      page === 'Etching' && !ticker
        ? 'How to etch a Bitcoin Rune | RuneCal'
        : (ticker ? ticker + ' · ' : '') +
          'RuneCal · ' +
          (page === 'Calendar' ? 'Bitcoin Rune Calendar' : page)
  }, [page, ticker, offers])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [page])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        (event.key === '/' || (event.key === 'k' && (event.ctrlKey || event.metaKey))) &&
        !ticker &&
        !sheet &&
        !['INPUT', 'SELECT', 'TEXTAREA'].includes((event.target as Element)?.tagName)
      ) {
        event.preventDefault()
        show('search')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ticker, sheet])
  const setZone = (z: Zone) => {
    changeZone(z)
    storeLocal('zone', z)
  }
  return (
    <Context.Provider
      value={{
        ...live,
        asOf,
        now,
        page,
        section,
        choose,
        zone,
        setZone,
        open,
        ticker,
        offers,
        sheet,
        show,
        close,
        saved,
        importSaved,
        toggle,
        etches,
        remember,
        jump,
        focus,
        clearFocus: () => setFocus(null),
        period,
        setPeriod,
        toast,
      }}
    >
      {children}
      <div role="status" className={'toast' + (message ? ' shown' : '')}>
        {message}
      </div>
    </Context.Provider>
  )
}
