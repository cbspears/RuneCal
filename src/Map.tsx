import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Crosshair,
  Grid2X2,
  Search,
  ChartBar,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { alphabet, pairs, pattern, prefixMap, words } from '../shared/map'
import { estimatedTime, minimum, runeName, unlockHeight } from '../shared/runes'
import { heightOf } from '../shared/types'
import { useApp } from './model'
import { Empty, Pager, Pick, SaveStar } from './ui'
import { dateTime, fmt } from './utils'

const descending = [...alphabet].reverse()
const scopes = ['Highlights', 'All tickers', 'Words', 'Patterns', 'Etched'] as const
type Scope = (typeof scopes)[number]

export function TickerMap() {
  const { chain, etches, open, asOf, zone } = useApp()
  const tip = heightOf(chain)
  const overview = useMemo(() => prefixMap(tip, chain.etches), [tip, chain.etches])
  const live = runeName(minimum(tip))
  const current = live.length === 4 ? live.slice(0, 2) : 'AA'
  const [prefix, setPrefix] = useState('')
  const [chosen, setChosen] = useState('')
  const [hover, setHover] = useState('')
  const [search, setSearch] = useState('')
  const [layer, setLayer] = useState<'Unlocks' | 'Words'>('Unlocks')
  const [scope, setScope] = useState<Scope>('Highlights')
  const [start, setStart] = useState(0)
  const matrix = useRef<HTMLDivElement>(null)
  const [zoomed, zoom] = useState(false)
  const viewport = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const parent = viewport.current
    const selected = matrix.current?.querySelector<HTMLElement>('button[tabindex="0"]')
    if (!parent || !selected || !zoomed) return
    parent.scrollTo({
      left: selected.offsetLeft - (parent.clientWidth - selected.offsetWidth) / 2,
      top: selected.offsetTop - (parent.clientHeight - selected.offsetHeight) / 2,
      behavior: 'instant',
    })
  }, [zoomed, prefix])
  const active = prefix || chosen || current
  const activeIndex = pairs.indexOf(active)
  const area = overview.cells[activeIndex]
  const cells = useMemo(() => [...overview.cells].reverse(), [overview])
  const popular = useMemo(
    () =>
      [...overview.cells]
        .sort((a, b) => (layer === 'Words' ? b.words - a.words : b.etched - a.etched))
        .slice(0, 6),
    [overview, layer],
  )
  const peak = Math.max(1, layer === 'Words' ? popular[0].words : popular[0].etched)
  const inspectPair =
    hover || (prefix ? (live.length === 4 && prefix === current ? live.slice(2) : 'ZZ') : active)
  const inspected = prefix + inspectPair
  const index = pairs.indexOf(inspectPair)
  const spot = prefix ? unlockHeight(inspected) : overview.cells[index].first
  const shortTime = (height: number) => {
    const ts = estimatedTime(chain, height, asOf)
    return ts
      ? (height > tip ? '~' : '') + dateTime(ts, zone, { month: 'short', day: 'numeric', year: 'numeric' })
      : ''
  }
  const all = useMemo(() => pairs.map((p) => active + p).reverse(), [active])
  const rows = all.filter((t) => {
    if (scope === 'All tickers') return true
    if (scope === 'Etched') return etches.has(t)
    if (scope === 'Words') return words.has(t)
    if (scope === 'Patterns') return !!pattern(t) && pattern(t) !== 'Word'
    return !!pattern(t) || etches.has(t)
  })
  function explore(s: string) {
    setHover('')
    setStart(0)
    setPrefix(s)
    if (s) setChosen(s)
    setScope(layer === 'Words' ? 'Words' : 'Highlights')
  }
  function select(pair: string) {
    if (prefix) open(prefix + pair)
    else explore(pair)
  }
  function keypress(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    const deltas: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -26,
      ArrowDown: 26,
      Home: -i,
      End: 675 - i,
    }
    if (!(e.key in deltas)) return
    e.preventDefault()
    const next = Math.max(0, Math.min(675, i + deltas[e.key]))
    matrix.current?.querySelectorAll('button')[next]?.focus()
  }
  const time = shortTime(spot)
  return (
    <>
      <div className="intro map-intro">
        <div>
          <h1>Ticker map</h1>
          <p>Explore all {fmt(overview.total)} four-letter names. Read from ZZ to AA in unlock order.</p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (search.length === 4) open(search)
            else if (search.length >= 2) {
              explore(search.slice(0, 2))
              if (search.length === 3) setHover(search.slice(2) + 'A')
            }
          }}
          className="map-find"
        >
          <label className="inline-search">
            <Search size={16} />
            <input
              aria-label="Find a prefix or ticker"
              value={search}
              placeholder="Prefix or ticker"
              maxLength={4}
              onChange={(e) => setSearch(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
            />
          </label>
          <button type="submit" className="button primary" disabled={search.length < 2}>
            Go
            <ArrowRight size={15} />
          </button>
        </form>
      </div>
      <div className="atlas">
        <section className="panel map-panel" aria-label="Four-letter grid">
          <div className="map-heading">
            <h2>
              {prefix ? (
                <>
                  <button onClick={() => explore('')} className="map-back">
                    <ArrowLeft size={17} />
                    Prefixes
                  </button>
                  <ChevronRight size={15} />
                  {prefix}••
                </>
              ) : (
                <>
                  <Grid2X2 size={19} className="accent" />
                  All prefixes
                </>
              )}
            </h2>
            <div className="row map-actions">
              <button
                className="button small secondary map-zoom"
                aria-label={zoomed ? 'Overview of full map' : 'Zoom in on map'}
                title={zoomed ? 'Show full map' : 'Enlarge map'}
                onClick={() => zoom(!zoomed)}
              >
                {zoomed ? <ZoomOut size={16} /> : <ZoomIn size={16} />}
                <span>{zoomed ? 'Overview' : 'Zoom'}</span>
              </button>
              <button className="button small secondary map-latest" onClick={() => explore(current)}>
                <Crosshair size={15} />
                Latest · {current}
              </button>
            </div>
          </div>
          <div className="map-layers">
            <div className="seg">
              {(['Unlocks', 'Words'] as const).map((l) => (
                <button
                  key={l}
                  aria-pressed={l === layer}
                  onClick={() => {
                    setLayer(l)
                    setStart(0)
                    setScope(l === 'Words' ? 'Words' : 'Highlights')
                  }}
                >
                  {l}
                </button>
              ))}
            </div>
            {layer === 'Unlocks' ? (
              <div className="map-legend">
                <span>
                  <i />
                  {fmt((prefix ? 676 : overview.total) - (prefix ? area.unlocked : overview.unlocked))} locked
                </span>
                <span>
                  <i className="hot" />
                  {fmt(
                    (prefix ? area.unlocked : overview.unlocked) - (prefix ? area.etched : overview.etched),
                  )}{' '}
                  unetched
                </span>
                <span>
                  <i className="claimed" />
                  {fmt(prefix ? area.etched : overview.etched)} etched
                </span>
              </div>
            ) : (
              <div className="density-legend">
                <span>{prefix ? 'Other' : '0'}</span>
                <i />
                <span>{prefix ? 'Word' : peak + ' words'}</span>
              </div>
            )}
          </div>
          <div className="cell-preview">
            <b>
              {inspected}
              {!prefix && '••'}
            </b>
            <span>
              {prefix
                ? etches.has(inspected)
                  ? 'Etched'
                  : spot > tip
                    ? 'Upcoming'
                    : 'Unlocked'
                : layer === 'Words'
                  ? fmt(overview.cells[index].words) + ' words'
                  : fmt(overview.cells[index].etched) + ' etched'}
            </span>
            <span>
              {!prefix ? 'Starts ' : ''}
              {time}
            </span>
            <span>#{fmt(spot)}</span>
          </div>
          <div className={'matrix-frame' + (zoomed ? ' zoomed' : '')} ref={viewport}>
            <div
              className="matrix"
              ref={matrix}
              role="group"
              aria-label={prefix ? 'Last two letters' : 'First two letters'}
              onMouseLeave={() => {
                if (!zoomed) setHover('')
              }}
            >
              <span />
              {descending.map((l) => (
                <span className={inspectPair[1] === l ? 'lit' : ''} key={l}>
                  {l}
                </span>
              ))}
              {cells.map(({ prefix: pair, unlocked, etched, words: count }, i) => {
                const key = prefix + pair
                const state = (prefix ? etches.has(key) : etched > 0)
                  ? 'claimed'
                  : (prefix ? unlockHeight(key) <= tip : unlocked > 0)
                    ? 'hot'
                    : 'cold'
                const density = prefix ? Number(words.has(key)) : Math.sqrt(count / peak)
                const currentCell = prefix ? live === key : current === pair
                const position = inspectPair === pair
                return (
                  <div key={pair} className="cell-contents">
                    {i % 26 === 0 && (
                      <span className={pair[0] === inspectPair[0] ? 'lit' : ''}>{pair[0]}</span>
                    )}
                    <button
                      style={
                        layer === 'Words'
                          ? {
                              background:
                                'color-mix(in srgb, var(--purple) ' + density * 100 + '%, var(--cold))',
                            }
                          : undefined
                      }
                      className={'cell ' + state + (position ? ' hover' : '') + (currentCell ? ' live' : '')}
                      aria-label={
                        prefix
                          ? key +
                            (state === 'cold' ? ', locked' : state === 'hot' ? ', unlocked' : ', etched')
                          : pair +
                            ' prefix, ' +
                            unlocked +
                            ' unlocked, ' +
                            etched +
                            ' etched, ' +
                            count +
                            ' words'
                      }
                      tabIndex={position ? 0 : -1}
                      onClick={() => select(pair)}
                      onMouseEnter={() => setHover(pair)}
                      onFocus={() => setHover(pair)}
                      onKeyDown={(e) => keypress(e, i)}
                    >
                      {zoomed && <span>{pair}</span>}
                    </button>
                  </div>
                )
              })}
            </div>
          </div>
          <p className="matrix-help">
            {zoomed ? 'Scroll across or down to browse. ' : ''}
            {prefix
              ? 'Choose the last two letters to inspect a ticker.'
              : 'Select a square to explore its 676 tickers.'}{' '}
            The first letter is the row, the second is the column.
          </p>
        </section>
        <div className="side">
          <section className="panel inspector" aria-label="Tickers by prefix">
            <div className="panel-heading">
              <h2>
                {active}•• <span>{fmt(rows.length)}</span>
              </h2>
              <Pick
                label="Map names"
                options={scopes}
                value={scope}
                onChange={(x) => {
                  setScope(x)
                  setStart(0)
                }}
              />
            </div>
            <div className="map-meta">
              <span>
                First unlock <b>{shortTime(area.first)}</b>
              </span>
              <span>
                Etched <b>{area.etched} / 676</b>
              </span>
            </div>
            {rows.slice(start, start + 10).map((t) => {
              const h = unlockHeight(t)
              return (
                <div className="map-rune" key={t}>
                  <button onClick={() => open(t)}>
                    <b>{t}</b>
                    <span>{pattern(t) || 'Ticker'}</span>
                    <span className={'tag ' + (etches.has(t) ? 'violet' : h > tip ? 'later' : 'ready')}>
                      {etches.has(t) ? 'Etched' : h > tip ? 'Upcoming' : 'Unlocked'}
                    </span>
                  </button>
                  <SaveStar name={t} />
                </div>
              )
            })}
            {!rows.length && (
              <Empty
                title="No matching names"
                action={
                  <button className="button secondary" onClick={() => setScope('All tickers')}>
                    Browse all 676
                  </button>
                }
              >
                Choose another prefix or explore all names.
              </Empty>
            )}
            <Pager unit="names" limit={10} start={start} setStart={setStart} total={rows.length} />
          </section>
          <section className="panel popularity">
            <h2>
              <ChartBar className="accent" size={18} />
              {layer === 'Words' ? 'Most words by prefix' : 'Most etched prefixes'}
            </h2>
            {popular.map((p) => {
              const n = layer === 'Words' ? p.words : p.etched
              return (
                <button key={p.prefix} onClick={() => explore(p.prefix)}>
                  <b>{p.prefix}••</b>
                  <span>
                    <i style={{ width: (100 * n) / peak + '%' }} />
                  </span>
                  {n}
                </button>
              )
            })}
          </section>
        </div>
      </div>
    </>
  )
}
