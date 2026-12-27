import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowRight,
  Box,
  CalendarDays,
  CalendarRange,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  Flame,
  Info,
  ListFilter,
  LockKeyholeOpen,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  X,
} from 'lucide-react'
import { useApp } from './model'
import { Empty, Glyph, Out, Pick, SaveStar, TimePlot } from './ui'
import {
  dayKey,
  dayStart,
  dropsForDay,
  estimatedTime,
  feeWindows,
  LAST_UNLOCK,
  ranked,
  shiftDay,
  type Drop,
  type Zone,
  unlockHeight,
} from '../shared/runes'
import { FIRST_SHORT, heightOf } from '../shared/types'
import { blockUrl, clock, exportDay, fmt, shortDate, txUrl } from './utils'
import { words, pattern as classify } from '../shared/map'

const patternFilters = [
  'Any pattern',
  'English words',
  'Palindromes',
  'Repeating pairs',
  'Double letters',
  'Watchlist',
] as const
type Pattern = (typeof patternFilters)[number]
type Mode = 'All' | 'Unlocked' | 'Upcoming' | 'Etched'
const modes: Mode[] = ['All', 'Unlocked', 'Upcoming', 'Etched']
const PAGE = 4

function matchesPattern(s: string, pattern: Pattern, saved: string[]) {
  switch (pattern) {
    case 'English words':
      return words.has(s)
    case 'Palindromes':
      return s.length > 1 && [...s].reverse().join('') === s
    case 'Repeating pairs':
      return s.length === 4 && (s.slice(0, 2) === s.slice(2) || (s[0] === s[1] && s[2] === s[3]))
    case 'Double letters':
      return /(.)\1/.test(s)
    case 'Watchlist':
      return saved.includes(s)
    default:
      return true
  }
}

function Timeline({
  blocks,
  date,
  zone,
  active,
  select,
}: {
  blocks: Drop[]
  date: string
  zone: Zone
  active: number[]
  select: (n: number) => void
}) {
  const [hovered, hover] = useState<number | null>(null)
  const start = dayStart(date, zone)
  const end = dayStart(shiftDay(date, 1), zone)
  const hours = Array.from({ length: Math.ceil((end - start) / 3600) }, (_, i) => {
    const time = start + i * 3600
    const items = blocks.filter((b) => b.time >= time && b.time < time + 3600)
    const unlocked = items.filter((b) => !b.estimated).reduce((a, b) => a + b.tickers.length, 0)
    const upcoming = items.filter((b) => b.estimated).reduce((a, b) => a + b.tickers.length, 0)
    return { time, items, unlocked, upcoming, count: unlocked + upcoming }
  })
  const peak = Math.max(1, ...hours.map((x) => x.count))
  const hi = hovered !== null && hours[hovered]
  return (
    <div
      className="timeline"
      role="group"
      aria-label="Ticker unlocks by hour. Choose an hour to browse its blocks."
    >
      <TimePlot
        label="Select an unlock hour"
        hovered={hovered}
        hover={hover}
        selected={Math.max(
          0,
          hours.findIndex((h) => h.items.some((x) => active.includes(x.height))),
        )}
        values={hours.map(
          (h) => clock(h.time, zone) + ', ' + fmt(h.unlocked) + ' unlocked, ' + fmt(h.upcoming) + ' upcoming',
        )}
        select={(i) => {
          const block = hours[i].items[0]
          if (block) select(block.height)
        }}
      >
        {hours.map((h, i) => {
          const isActive = h.items.some((x) => active.includes(x.height))
          return (
            <span
              key={h.time}
              className={'bin' + (isActive ? ' selected' : '') + (hovered === i ? ' inspecting' : '')}
              aria-hidden="true"
            >
              <span className="bar forecast" style={{ height: (100 * h.upcoming) / peak + '%' }} />
              <span className="bar mined" style={{ height: (100 * h.unlocked) / peak + '%' }} />
            </span>
          )
        })}
        {hi && (
          <div
            className="chart-tip"
            role="tooltip"
            style={{
              left: 'clamp(74px, ' + (100 * (hovered! + 0.5)) / hours.length + '%, calc(100% - 74px))',
            }}
          >
            <strong>
              {clock(hi.time, zone)} – {clock(hi.time + 3599, zone)}
            </strong>
            <span>{fmt(hi.unlocked)} unlocked</span>
            <span>{fmt(hi.upcoming)} upcoming</span>
          </div>
        )}
      </TimePlot>
      <div className="axis" aria-hidden="true">
        {hours.map((x, i) =>
          i % 4 === 0 && i < hours.length - 1 ? (
            <span style={{ left: (i * 100) / hours.length + '%' }} key={i}>
              {clock(x.time, zone)}
            </span>
          ) : null,
        )}
        <span>24:00</span>
      </div>
    </div>
  )
}

function BlockRow({ block }: { block: Drop }) {
  const { chain, open, saved, etches, zone, online } = useApp()
  const [collapsedHeight, collapse] = useState<number | null>(null)
  const folded = collapsedHeight === block.height
  const latest = block.height === heightOf(chain)
  const next = block.height === heightOf(chain) + 1
  return (
    <section
      className={'block-row' + (folded ? ' folded' : '')}
      aria-label={'Block ' + block.height}
      data-height={block.height}
    >
      <div className="block-info">
        <Box size={17} className="cube" />
        {block.estimated ? (
          <span className="block-number">Block {fmt(block.height)}</span>
        ) : (
          <Out className="block-number" href={blockUrl(block.height)}>
            Block {fmt(block.height)}
          </Out>
        )}
        <span className={'tag ' + (block.estimated ? 'later' : 'ready')}>
          {block.estimated ? <Clock3 size={12} /> : <LockKeyholeOpen size={12} />}
          {block.estimated
            ? next && online
              ? 'Next block'
              : 'Upcoming'
            : latest && online
              ? 'Latest block'
              : 'Unlocked'}
        </span>
        <span className="block-time">
          {block.estimated && '~'}
          {clock(block.time, zone)} <span>{zone}</span>
        </span>
        <button
          className={'fold icon-button' + (folded ? ' closed' : '')}
          aria-label={(folded ? 'Expand ' : 'Collapse ') + block.height}
          aria-expanded={!folded}
          onClick={() => collapse(folded ? null : block.height)}
        >
          <ChevronDown size={16} />
        </button>
      </div>
      {!folded && (
        <div className="ticker-grid">
          {block.tickers.map((t) => {
            const etched = etches.has(t)
            const watched = saved.includes(t)
            const state = etched ? 'etched' : block.estimated ? 'upcoming' : 'unlocked'
            return (
              <button
                className={'ticker ' + state + (watched ? ' watched' : '')}
                key={t}
                aria-label={t + ', ' + state}
                title={t + (etched ? ' · Etched' : watched ? ' · Watching' : '')}
                onClick={() => open(t)}
              >
                {t}
                {watched ? <Star size={10} fill="currentColor" /> : etched && <i />}
              </button>
            )
          })}
        </div>
      )}
    </section>
  )
}

function HighlightRows({ blocks, reveal }: { blocks: Drop[]; reveal: (height: number) => void }) {
  const { open, zone, etches } = useApp()
  return (
    <div className="highlight-list">
      <div className="highlight-note">Words, patterns, etches and names you watch. Times in {zone}.</div>
      {blocks.flatMap((block) =>
        block.tickers.map((name) => {
          const etched = etches.has(name)
          return (
            <div key={name} className="highlight-row">
              <button className="highlight-name" onClick={() => open(name)}>
                <Glyph name={name} size={30} />
                <b>{name}</b>
                <span>{classify(name) || (etched ? 'Etch' : 'Watching')}</span>
              </button>
              <span className={'tag ' + (etched ? 'violet' : block.estimated ? 'later' : 'ready')}>
                {etched ? 'Etched' : block.estimated ? 'Upcoming' : 'Unlocked'}
              </span>
              <button
                className="highlight-block"
                onClick={() => reveal(block.height)}
                title={'Show block ' + block.height + ' for ' + name}
              >
                <span>
                  {block.estimated ? '~' : ''}
                  {clock(block.time, zone)}
                </span>
                <span>#{fmt(block.height)}</span>
              </button>
              <SaveStar name={name} />
            </div>
          )
        }),
      )}
    </div>
  )
}

function DateControl({ date, setDate }: { date: string; setDate: (s: string) => void }) {
  const { chain, asOf, zone } = useApp()
  const today = dayKey(asOf, zone)
  const min = dayKey(chain.times[0], zone)
  const max = dayKey(Math.max(asOf + 86400, estimatedTime(chain, LAST_UNLOCK, asOf) ?? asOf), zone)
  const dates = [shiftDay(today, -1), today, shiftDay(today, 1)]
  const normal = dates.includes(date)
  return (
    <div className="day-control">
      <div className="seg">
        {['Yesterday', 'Today', 'Tomorrow'].map((text, i) => (
          <button
            key={text}
            disabled={dates[i] < min}
            aria-pressed={dates[i] === date}
            onClick={() => setDate(dates[i])}
          >
            {text}
          </button>
        ))}
      </div>
      <label className={'calendar-picker icon-button' + (normal ? '' : ' selected')} title="Pick a date">
        <CalendarDays size={17} />
        <input
          aria-label="Pick a date"
          type="date"
          value={date}
          min={min}
          max={max}
          onClick={(e) => {
            try {
              e.currentTarget.showPicker()
            } catch {
              /* Native fallback */
            }
          }}
          onChange={(e) => {
            const key = e.target.value
            if (key && key >= min && key <= max) setDate(key)
          }}
        />
      </label>
    </div>
  )
}

function DropPanel() {
  const { chain, asOf, zone, setZone, saved, focus, clearFocus, etches } = useApp()
  const today = dayKey(asOf, zone)
  const [day, choose] = useState('')
  const date = day || today
  const [mode, changeMode] = useState<Mode>('All')
  const [query, setQuery] = useState('')
  const [pattern, setPattern] = useState<Pattern>('Any pattern')
  const [filters, showFilters] = useState(false)
  const [highlights, emphasize] = useState(false)
  const [anchor, setAnchor] = useState<number | null>(null)
  const panel = useRef<HTMLElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [pin, setPin] = useState(false)
  const tip = heightOf(chain)
  const reference = Math.floor(asOf / 60) * 60
  const drops = useMemo(() => dropsForDay(chain, date, zone, reference), [chain, date, zone, reference])
  const filtered = pattern !== 'Any pattern' || !!query
  const matching = useMemo(
    () =>
      drops
        .map((b) =>
          filtered
            ? {
                ...b,
                tickers: b.tickers.filter((t) => t.includes(query) && matchesPattern(t, pattern, saved)),
              }
            : b,
        )
        .filter((b) => b.tickers.length),
    [drops, query, pattern, saved, filtered],
  )
  const highlightsForDay = useMemo(
    () =>
      matching
        .map((b) => ({
          ...b,
          tickers: b.tickers.filter((t) => classify(t) || etches.has(t) || saved.includes(t)),
        }))
        .filter((b) => b.tickers.length),
    [matching, etches, saved],
  )
  const highlightedCount = highlightsForDay.reduce((sum, b) => sum + b.tickers.length, 0)
  const view = highlights ? highlightsForDay : matching
  const unlocked = view.filter((b) => !b.estimated).flatMap((b) => b.tickers)
  const upcoming = view.filter((b) => b.estimated).flatMap((b) => b.tickers)
  const etched = unlocked.filter((t) => etches.has(t))
  const scope =
    mode === 'Etched'
      ? view
          .map((b) => ({ ...b, tickers: b.tickers.filter((t) => etches.has(t)) }))
          .filter((b) => b.tickers.length)
      : view.filter((b) => mode === 'All' || (mode === 'Upcoming') === b.estimated)
  const ordered = mode === 'Unlocked' ? [...scope].reverse() : scope
  const autoIndex =
    date === today && mode === 'All' && !filtered && !highlights
      ? Math.max(
          0,
          ordered.findIndex((b) => b.height === tip),
        )
      : 0
  const start =
    anchor === null
      ? autoIndex
      : Math.max(
          0,
          ordered.findIndex((b) => b.height === anchor),
        )
  const pageSize = highlights ? 12 : PAGE
  const visible = ordered.slice(start, start + pageSize)
  const total = unlocked.length + upcoming.length

  function setDate(key: string) {
    choose(key === today ? '' : key)
    setAnchor(null)
    changeMode('All')
    setPin(false)
  }
  function reset() {
    emphasize(false)
    setPattern('Any pattern')
    setQuery('')
    setAnchor(null)
    changeMode('All')
    setPin(false)
  }
  function scrollToList() {
    requestAnimationFrame(() => {
      if (list.current && list.current.getBoundingClientRect().top < 0) {
        list.current.scrollIntoView({ behavior: 'instant', block: 'start' })
      }
    })
  }
  function selectBlock(height: number) {
    setAnchor(height)
    changeMode('All')
    setPin(true)
  }
  function paginate(index: number) {
    const next = ordered[Math.max(0, index)]
    if (next) {
      setAnchor(next.height)
      setPin(true)
      scrollToList()
    }
  }
  useEffect(() => {
    if (!focus || focus.height < FIRST_SHORT) return
    clearFocus()
    const time = estimatedTime(chain, focus.height, reference)
    if (time) {
      reset()
      setDate(dayKey(time, zone))
      selectBlock(focus.height)
      requestAnimationFrame(() => panel.current?.scrollIntoView({ behavior: 'instant', block: 'start' }))
    }
  }, [focus])
  return (
    <section className="panel drops" ref={panel} aria-labelledby="drop-title">
      <div className="panel-heading">
        <h2 id="drop-title">
          <CalendarRange className="accent" size={21} />
          Ticker drops
        </h2>
        <DateControl date={date} setDate={setDate} />
      </div>
      <div className="chart">
        <div className="chart-line">
          <div className="row date-label">
            <b>{shortDate(date, { weekday: 'short', month: 'short', day: 'numeric' })}</b>
            <Pick
              label="Time zone"
              value={zone}
              options={['UTC', 'Local'] as const}
              onChange={(z) => {
                setZone(z)
                setAnchor(null)
              }}
            />
          </div>
          <div className="legend">
            <span>
              <i className="mined" />
              <b>{fmt(unlocked.length)}</b> unlocked
            </span>
            <span>
              <i className="forecast" />
              <b>{fmt(upcoming.length)}</b> upcoming
            </span>
          </div>
          <button
            className="highlights-toggle"
            aria-pressed={highlights}
            onClick={() => {
              emphasize(!highlights)
              setAnchor(null)
              setPin(false)
              changeMode('All')
            }}
            title="Words, patterns, etched and watched tickers"
          >
            <Sparkles size={14} />
            Highlights <b>{fmt(highlightedCount)}</b>
          </button>
        </div>
        <Timeline
          blocks={view}
          date={date}
          zone={zone}
          active={visible.map((b) => b.height)}
          select={selectBlock}
        />
      </div>
      <div className="filter-line" ref={list}>
        <div className="mode-switch">
          {modes.map((m) => (
            <button
              key={m}
              aria-pressed={m === mode}
              onClick={() => {
                changeMode(m)
                setAnchor(null)
                setPin(false)
              }}
            >
              {m}
              {m === 'All' && <span>{fmt(total)}</span>}
              {m === 'Etched' && <span>{fmt(etched.length)}</span>}
            </button>
          ))}
        </div>
        <div className="filter-buttons">
          <button
            title="Filter tickers"
            aria-label="Filter tickers"
            aria-expanded={filters}
            className={'icon-button' + (filters || filtered ? ' selected' : '')}
            onClick={() => showFilters(!filters)}
          >
            <SlidersHorizontal size={16} />
          </button>
          <button
            title="Export tickers as CSV"
            aria-label="Export tickers as CSV"
            disabled={!ordered.length}
            className="icon-button"
            onClick={() => exportDay(date, ordered, etches, chain)}
          >
            <Download size={17} />
          </button>
        </div>
      </div>
      {filters && (
        <div className="more-filters">
          <label className="inline-search">
            <Search size={15} />
            <input
              autoFocus
              type="search"
              maxLength={4}
              placeholder="Contains letters…"
              aria-label="Filter by letters"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))
                setAnchor(null)
              }}
            />
          </label>
          <Pick
            label="Pattern"
            value={pattern}
            options={patternFilters}
            onChange={(p) => {
              setPattern(p)
              setAnchor(null)
            }}
          />
          <button className="link-button" onClick={reset}>
            Reset
          </button>
        </div>
      )}
      {filtered && !filters && (
        <button className="clear-filter" onClick={reset}>
          <ListFilter size={15} />
          {[pattern !== 'Any pattern' ? pattern : '', query].filter(Boolean).join(' · ')}
          <X size={14} />
        </button>
      )}
      {visible.length > 0 ? (
        <>
          <div className="range-nav">
            <button disabled={!start} onClick={() => paginate(start - pageSize)}>
              <ChevronLeft size={14} />
              {mode === 'Unlocked' ? 'Newer' : 'Earlier'}
            </button>
            {pin && (date === today || mode !== 'All' || highlights) ? (
              <button
                className="go-now"
                onClick={() => {
                  setAnchor(null)
                  setPin(false)
                }}
              >
                {mode === 'All' && !highlights && !filtered ? 'Back to now' : 'Back to start'}
              </button>
            ) : (
              <span>
                Blocks {fmt(start + 1)}–{fmt(start + visible.length)} of {fmt(ordered.length)}
              </span>
            )}
            <button disabled={start + pageSize >= ordered.length} onClick={() => paginate(start + pageSize)}>
              {mode === 'Unlocked' ? 'Older' : 'Later'}
              <ChevronRight size={14} />
            </button>
          </div>
          {highlights ? (
            <HighlightRows
              blocks={visible}
              reveal={(height) => {
                reset()
                selectBlock(height)
                scrollToList()
              }}
            />
          ) : (
            visible.map((b, i) => <BlockRow block={b} key={i} />)
          )}
          {start + visible.length < ordered.length && (
            <button className="next-set" onClick={() => paginate(start + pageSize)}>
              Next {Math.min(pageSize, ordered.length - start - pageSize)}{' '}
              {ordered.length - start - pageSize === 1 ? 'block' : 'blocks'}
              <ArrowDown size={15} />
            </button>
          )}
        </>
      ) : (
        <Empty
          icon={<CalendarDays />}
          title={
            highlights
              ? 'No matching highlights'
              : filtered
                ? 'No matching tickers'
                : mode === 'Etched'
                  ? 'No etches in these drops'
                  : 'No ' + mode.toLowerCase().replace('all', '') + ' drops'
          }
          action={
            <button
              className="button secondary"
              onClick={() => {
                reset()
                if (!drops.length) setDate(today)
              }}
            >
              {highlights
                ? 'Show all tickers'
                : filtered
                  ? 'Clear filters'
                  : !drops.length
                    ? 'Return to today'
                    : 'Show all drops'}
            </button>
          }
        >
          {highlights
            ? 'Try another day or look at all tickers for this date.'
            : filtered
              ? 'Try a different pattern or another date.'
              : mode === 'Etched'
                ? 'This filter only includes names that unlocked on this date and have since been etched.'
                : 'A ticker unlocks when Bitcoin reaches its specific block height.'}
        </Empty>
      )}
    </section>
  )
}

function TopEtches() {
  const { chain, asOf, open, show, period, setPeriod } = useApp()
  const leaders = ranked(chain.etches, period, asOf, false).slice(0, 10)
  return (
    <section className="panel top-etch" aria-labelledby="fees-title">
      <div className="panel-heading">
        <h2 id="fees-title">
          <Flame size={21} className="fire" />
          Top etches
        </h2>
        <Pick label="Top etches period" value={period} options={feeWindows} onChange={setPeriod} />
      </div>
      <div className="rank-labels">
        <span>#</span>
        <span>Ticker</span>
        <button onClick={() => show('about')}>
          Fee paid <Info size={13} />
        </button>
      </div>
      {leaders.map((e, i) => (
        <div className="rank" key={e.tx}>
          <span className="rank-id">{i + 1}</span>
          <button className="rank-name" title={e.name} onClick={() => open(e.name)}>
            <Glyph name={e.name} size={31} />
            <span>{e.name}</span>
          </button>
          <Out href={txUrl(e.tx)} className="fee" title={'View the ' + e.name + ' transaction'}>
            <b>{fmt(e.fee!)}</b> sats
          </Out>
        </div>
      ))}
      {!leaders.length && <Empty title="No confirmed fees">Try a longer time period.</Empty>}
      {!!chain.etches.filter((e) => e.fee === null).length && (
        <div className="fees-sync">Updating transaction fees…</div>
      )}
      <a href="#etches" className="all-etches">
        View all etches
        <ArrowRight size={15} />
      </a>
    </section>
  )
}

function Phase() {
  const { chain, open, zone, asOf } = useApp()
  const active = heightOf(chain)
  const phases = [4, 3, 2, 1].map((n) => {
    const name = 'Z'.repeat(n)
    const start = unlockHeight(name)
    const when = estimatedTime(chain, start, asOf)!
    return { n, name, start, when }
  })
  const current = phases.filter((p) => p.start <= active).at(-1) ?? phases[0]
  const end = phases.find((p) => p.start > active)?.start ?? LAST_UNLOCK
  const progress = Math.min(100, ((active - current.start + 1) / (end - current.start + 1)) * 100)
  return (
    <section className="panel phases">
      <div className="panel-heading">
        <h2>
          <Box className="accent" size={20} />
          Unlock eras
        </h2>
        <span className="mono">{progress.toFixed(1)}%</span>
      </div>
      <div
        className="phase-progress"
        role="progressbar"
        aria-label="Current unlock era"
        aria-valuenow={Number(progress.toFixed(1))}
      >
        <i style={{ width: progress + '%' }} />
      </div>
      {phases.map((p) => (
        <button
          className={'phase' + (p.n === current.n ? ' current' : '')}
          key={p.n}
          onClick={() => open(p.name)}
        >
          <span className="era-letters">{p.name}</span>
          <b>
            {p.n} letter{p.n === 1 ? '' : 's'}
          </b>
          <span>
            {p.n === current.n
              ? 'Current'
              : (p.start > active ? '~' : '') +
                shortDate(dayKey(p.when, zone), { month: 'short', year: 'numeric' })}
          </span>
          <ChevronRight size={14} />
        </button>
      ))}
    </section>
  )
}

export function Calendar() {
  const { show } = useApp()
  return (
    <div className="dashboard">
      <DropPanel />
      <aside className="side">
        <TopEtches />
        <Phase />
        <button className="small-action" onClick={() => show('search')}>
          <Star size={16} />
          Find a ticker to watch
          <ArrowRight size={16} />
        </button>
      </aside>
    </div>
  )
}
