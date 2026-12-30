import { useEffect, useState, type ReactNode } from 'react'
import {
  ArrowDown,
  ArrowRight,
  ArrowRightLeft,
  ArrowUp,
  ArrowUpDown,
  BadgeInfo,
  ChartNoAxesColumn,
  Clock3,
  Download,
  ExternalLink,
  Search,
  Star,
  Store,
  X,
} from 'lucide-react'
import { useApp } from './model'
import { ActiveMarkets } from './Trading'
import { CurrentFee, EtchFee, FeeButton } from './Fees'
import { Empty, Glyph, Out, Pager, Pick, SaveStar, TimePlot } from './ui'
import { blockOf, canonical, FIRST_SHORT, heightOf, type Etch } from '../shared/types'
import { DAY, estimatedTime, feeWindows, formatUnits, unlockHeight, type FeeWindow } from '../shared/runes'
import { clock, dateTime, fmt, marketUrl, saveFile, stamp } from './utils'

function Intro({ title, copy, children }: { title: string; copy: string; children?: ReactNode }) {
  return (
    <div className="intro">
      <div>
        <h1>{title}</h1>
        <p>{copy}</p>
      </div>
      {children}
    </div>
  )
}

function SearchField({
  value,
  set,
  placeholder = 'Filter tickers',
}: {
  value: string
  set: (s: string) => void
  placeholder?: string
}) {
  return (
    <label className="inline-search">
      <Search size={16} />
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => set(canonical(e.target.value).replace(/[^A-Z]/g, ''))}
        maxLength={26}
      />
    </label>
  )
}

interface Bucket {
  start: number
  end: number
  items: Etch[]
  amount: number
}
function FeeChart({
  items,
  range,
  selected,
  select,
  end,
}: {
  items: Etch[]
  range: FeeWindow
  selected: Bucket | null
  select: (b: Bucket | null) => void
  end: number
}) {
  const { zone, chain } = useApp()
  const [hover, setHover] = useState<number | null>(null)
  const [metric, setMetric] = useState<'Fees' | 'Etches'>('Fees')
  const from = range === 'Era' ? chain.times[0] : end - DAY * (range === '7d' ? 7 : 1)
  const n =
    range === '24h' ? 24 : range === '7d' ? 28 : Math.min(45, Math.max(1, Math.ceil((end - from) / DAY)))
  const interval = (end - from) / n
  const bars: Bucket[] = Array.from({ length: n }, (_, i) => {
    const start = from + i * interval
    const until = i === n - 1 ? Math.max(end, ...items.map((e) => e.time)) + 1 : from + (i + 1) * interval
    const bucket = items.filter((e) => e.time >= start && e.time < until)
    return { start, end: until, items: bucket, amount: bucket.reduce((sum, e) => sum + (e.fee ?? 0), 0) }
  })
  const value = (b: Bucket) => (metric === 'Fees' ? b.amount : b.items.length)
  const max = Math.max(1, ...bars.map(value))
  const when = (ts: number) =>
    range === '24h' ? clock(ts, zone) : dateTime(ts, zone, { month: 'short', day: 'numeric' })
  const active = hover !== null ? bars[hover] : null
  return (
    <div className="fee-chart">
      <div className="row chart-head">
        <h2>
          <ChartNoAxesColumn size={20} className="accent" />
          Etching activity
        </h2>
        <div className="seg">
          {(['Fees', 'Etches'] as const).map((k) => (
            <button key={k} aria-pressed={k === metric} onClick={() => setMetric(k)}>
              {k}
            </button>
          ))}
        </div>
      </div>
      <div className="bar-chart" role="group" aria-label={'Filter by ' + metric.toLowerCase() + ' over time'}>
        <div className="ticks">
          <span>
            {fmt(max)} {metric === 'Fees' ? 'sats' : 'etches'}
          </span>
          <span>{fmt(Math.round(max / 2))}</span>
          <span>0</span>
        </div>
        <TimePlot
          label="Select an etching interval"
          hovered={hover}
          hover={setHover}
          selected={selected ? bars.findIndex((b) => b.start === selected.start) : n - 1}
          values={bars.map(
            (b) => stamp(b.start, zone) + ', ' + b.items.length + ' etches, ' + fmt(b.amount) + ' sats',
          )}
          select={(i) => select(bars[i].start === selected?.start ? null : bars[i])}
        >
          {bars.map((b, i) => (
            <span
              key={i}
              className={
                'bin' + (b.start === selected?.start ? ' selected' : '') + (i === hover ? ' inspecting' : '')
              }
              aria-hidden="true"
            >
              <span
                className="bar mined"
                style={{ height: (value(b) / max) * 100 + '%', minHeight: value(b) ? 2 : 0 }}
              />
            </span>
          ))}
          {active && (
            <div
              className="chart-tip"
              role="tooltip"
              style={{ left: 'clamp(94px, ' + (100 * (hover! + 0.5)) / n + '%, calc(100% - 94px))' }}
            >
              <strong>{stamp(active.start, zone)}</strong>
              <span>{active.items.length} etches</span>
              <span>{fmt(active.amount)} sats</span>
              <CurrentFee sats={active.amount} />
            </div>
          )}
        </TimePlot>
      </div>
      <div className="fee-axis">
        {Array.from({ length: 5 }, (_, i) => (
          <span key={i}>{when(from + (i * (end - from)) / 4)}</span>
        ))}
      </div>
    </div>
  )
}

const lengthOptions = ['All lengths', '1–4 letters', '5+ letters'] as const
type Length = (typeof lengthOptions)[number]
type Sort = 'name' | 'height' | 'fee' | 'rate'
const feeRate = (e: Etch) => (e.fee !== null && e.vsize ? e.fee / e.vsize : -1)
function byLength(e: Etch, length: Length) {
  const short = canonical(e.name).length <= 4
  return length === 'All lengths' || (length === '1–4 letters') === short
}

export function Etches() {
  const { chain, asOf, open, zone, period: range, setPeriod: setRange } = useApp()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<Sort>('fee')
  const [desc, setDesc] = useState(true)
  const [length, setLength] = useState<Length>('All lengths')
  const [selected, setSelected] = useState<Bucket | null>(null)
  const [start, setStart] = useState(0)
  const until = selected ? selected.end - (selected.end % 1) : asOf
  const [pinnedEnd, pin] = useState<number | null>(null)
  const end = pinnedEnd ?? asOf
  const from = range === '24h' ? end - DAY : range === '7d' ? end - 7 * DAY : 0
  const rows = chain.etches.filter(
    (e) => e.time >= from && byLength(e, length) && canonical(e.name).includes(query),
  )
  const matches = rows.filter((e) => !selected || (e.time >= selected.start && e.time < selected.end))
  matches.sort((a, b) => {
    const key = (e: Etch) => (sort === 'rate' ? feeRate(e) : sort === 'height' ? e.number : (e.fee ?? -1))
    if ((sort === 'fee' || sort === 'rate') && (a.fee === null || b.fee === null))
      return Number(a.fee === null) - Number(b.fee === null)
    return (
      (desc ? -1 : 1) * (sort === 'name' ? a.name.localeCompare(b.name) : key(a) - key(b)) ||
      a.number - b.number
    )
  })
  const fees = matches
    .filter((e) => e.fee !== null)
    .map((e) => e.fee!)
    .sort((a, b) => a - b)
  const middle = Math.floor(fees.length / 2)
  const median = fees.length && (fees.length % 2 ? fees[middle] : (fees[middle - 1] + fees[middle]) / 2)
  const total = fees.reduce((a, b) => a + b, 0)
  useEffect(() => {
    setStart(0)
    setSelected(null)
    pin(null)
  }, [range, length, query])
  function heading(text: string, key: Sort) {
    return (
      <button
        className={'sort ' + (key === sort ? 'sorted' : '')}
        onClick={() => {
          setDesc(key === sort ? !desc : key !== 'name')
          setSort(key)
          setStart(0)
        }}
      >
        {text}
        {key === sort ? desc ? <ArrowDown /> : <ArrowUp /> : <ArrowUpDown />}
      </button>
    )
  }
  function csv() {
    const lines = matches.map((e) =>
      [e.name, e.id, blockOf(e), new Date(e.time * 1000).toISOString(), e.fee, e.vsize, e.tx].join(','),
    )
    saveFile(
      'runecal-etches.csv',
      ['ticker,rune_id,block,utc,fee_sats,vbytes,txid', ...lines].join('\r\n'),
      'text/csv;charset=utf-8',
    )
  }
  return (
    <>
      <Intro
        title="Etches"
        copy={'Confirmed fees since block ' + fmt(FIRST_SHORT) + '. Hover or tap a fee for USD.'}
      >
        <div className="seg large">
          {feeWindows.map((p) => (
            <button aria-pressed={p === range} key={p} onClick={() => setRange(p)}>
              {p === 'Era' ? 'Full era' : p}
            </button>
          ))}
        </div>
      </Intro>
      <div className="panel analysis-panel">
        <FeeChart
          items={rows}
          range={range}
          end={end}
          selected={selected}
          select={(b) => {
            pin(b ? end : null)
            setSelected(b)
            setStart(0)
          }}
        />
        <div className="summary">
          <div>
            <span>Named etches</span>
            <b>{fmt(matches.length)}</b>
          </div>
          <div>
            <span>Total fees</span>
            {fees.length ? (
              <FeeButton className="summary-fee" sats={total}>
                <b>
                  {fmt(total)} <small>sats</small>
                </b>
              </FeeButton>
            ) : (
              <b>—</b>
            )}
          </div>
          <div>
            <span>Median fee</span>
            {fees.length ? (
              <FeeButton className="summary-fee" sats={median}>
                <b>
                  {fmt(median)} <small>sats</small>
                </b>
              </FeeButton>
            ) : (
              <b>—</b>
            )}
          </div>
          <div>
            <span>Highest fee</span>
            {fees.length ? (
              <FeeButton className="summary-fee" sats={fees.at(-1)!}>
                <b>
                  {fmt(fees.at(-1)!)} <small>sats</small>
                </b>
              </FeeButton>
            ) : (
              <b>—</b>
            )}
          </div>
        </div>
      </div>
      <section className="panel data-table" aria-label="Etches table">
        <div className="table-tools">
          <SearchField value={query} set={setQuery} />
          <Pick label="Ticker length" value={length} options={lengthOptions} onChange={setLength} />
          {selected && (
            <button
              className="clear-filter"
              onClick={() => {
                setSelected(null)
                pin(null)
                setStart(0)
              }}
              title={'Through ' + stamp(until, zone)}
            >
              {stamp(selected.start, zone)} <X size={15} />
            </button>
          )}
          <button
            className="icon-button export"
            title="Export etches CSV"
            aria-label="Export etches CSV"
            disabled={!matches.length}
            onClick={csv}
          >
            <Download size={17} />
          </button>
        </div>
        {matches.length !== fees.length && (
          <p className="fees-sync">
            {matches.length - fees.length} pending fee lookups excluded from fee statistics.
          </p>
        )}
        <div className="table-row table-label">
          <span>#</span>
          {heading('Ticker', 'name')}
          {heading('Block', 'height')}
          <span>Time · {zone}</span>
          {heading('Rate', 'rate')}
          {heading('Fee paid', 'fee')}
          <span />
        </div>
        {matches.slice(start, start + 20).map((e, i) => (
          <div key={e.tx} className="table-row">
            <span className="rank-id">{start + i + 1}</span>
            <button className="rank-name" onClick={() => open(e.name)} title={e.name}>
              <Glyph name={e.name} />
              <span>{e.name}</span>
            </button>
            <span className="mono">{fmt(blockOf(e))}</span>
            <span className="subtle">
              {dateTime(e.time, zone, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
            </span>
            <span className="mono">
              {feeRate(e) < 0 ? '…' : feeRate(e).toFixed(1)} <small>sat/vB</small>
            </span>
            <EtchFee etch={e} />
            <SaveStar name={e.name} />
          </div>
        ))}
        {!matches.length && (
          <Empty
            title="No etches found"
            icon={<Search />}
            action={
              <button
                className="button secondary"
                onClick={() => {
                  setQuery('')
                  setLength('All lengths')
                  setSelected(null)
                  pin(null)
                }}
              >
                Clear filters
              </button>
            }
          >
            Try another ticker, interval, or length.
          </Empty>
        )}
        <Pager
          start={start}
          setStart={(s) => {
            setStart(s)
            document.querySelector('.data-table')?.scrollIntoView()
          }}
          limit={20}
          total={matches.length}
          unit="etches"
        />
      </section>
    </>
  )
}

export function Market() {
  const { chain, saved, open, zone, show } = useApp()
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState<'Short names' | 'All tickers' | 'Watching'>('Short names')
  const [supply, setSupply] = useState<'Any supply' | 'Fixed supply' | 'Mint terms'>('Any supply')
  const [order, setOrder] = useState<'Latest' | 'Highest fee' | 'A–Z'>('Latest')
  const [start, setStart] = useState(0)
  const items = chain.etches.filter((e) => {
    const name = canonical(e.name)
    if (
      (supply === 'Fixed supply' && (e.mintTerms || e.premine === '0')) ||
      (supply === 'Mint terms' && !e.mintTerms)
    )
      return false
    return (
      name.includes(query) &&
      (scope === 'All tickers' || (scope === 'Short names' ? name.length <= 4 : saved.includes(name)))
    )
  })
  if (order === 'Highest fee') items.sort((a, b) => (b.fee ?? -1) - (a.fee ?? -1))
  if (order === 'A–Z') items.sort((a, b) => canonical(a.name).localeCompare(canonical(b.name)))
  useEffect(() => setStart(0), [scope, query, order, supply])
  return (
    <>
      <Intro title="Ticker market" copy="Explore UniSat activity and check asks for a newly etched Rune.">
        <button className="button primary" onClick={() => show('market-guide')}>
          <Store size={17} />
          How to list
        </button>
      </Intro>
      <ActiveMarkets />
      <h2 className="market-directory">New etches</h2>
      <div className="market-note">
        <BadgeInfo size={18} />
        <span>
          These are confirmed etches since block 980,000. Open a ticker to check listings. Buyers receive Rune
          units only.
        </span>
      </div>
      <div className="market-tools">
        <SearchField value={query} set={setQuery} placeholder="Find an etched ticker" />
        <Pick
          label="Market scope"
          value={scope}
          onChange={setScope}
          options={['Short names', 'All tickers', 'Watching'] as const}
        />
        <Pick
          label="Supply"
          value={supply}
          onChange={setSupply}
          options={['Any supply', 'Fixed supply', 'Mint terms'] as const}
        />
        <Pick
          label="Sort tickers"
          value={order}
          onChange={setOrder}
          options={['Latest', 'Highest fee', 'A–Z'] as const}
        />
        <span className="count">{fmt(items.length)} tickers</span>
      </div>
      <div className="market-grid">
        {items.slice(start, start + 16).map((e) => (
          <article className="panel market-item" key={e.id}>
            <div className="row between">
              <Glyph size={44} name={e.name} />
              <span className={'tag ' + (e.mintTerms ? 'violet' : 'ready')}>
                {e.mintTerms ? 'Mint terms' : e.premine === '0' ? 'No units' : 'Fixed supply'}
              </span>
              <SaveStar name={e.name} />
            </div>
            <button className="market-name" onClick={() => open(e.name)}>
              {e.name}
              <ArrowRight size={15} />
            </button>
            <span className="mono subtle">#{e.id}</span>
            <div className="market-supply">
              <span>Premine</span>
              <b>{formatUnits(e.premine, e.divisibility)}</b>
            </div>
            <div className="market-info">
              Etched <b>{dateTime(e.time, zone, { year: 'numeric', month: 'short', day: 'numeric' })}</b>
            </div>
            <div className="market-links">
              <button className="button secondary" onClick={() => open(e.name, 'offers')}>
                Check listings
              </button>
              <Out
                href={marketUrl(e.name)}
                className="icon-button"
                title={'View ' + e.name + ' on UniSat'}
                aria-label={'View ' + e.name + ' on UniSat'}
              >
                {null}
              </Out>
            </div>
          </article>
        ))}
      </div>
      {!items.length && (
        <Empty
          icon={<Store />}
          title="No matching etches"
          action={
            <button className="button secondary" onClick={() => show('search')}>
              Look up any ticker
            </button>
          }
        >
          The directory covers named etches since block {fmt(FIRST_SHORT)}. You can look up earlier Runes in
          search.
        </Empty>
      )}
      <Pager
        unit="tickers"
        start={start}
        limit={16}
        total={items.length}
        setStart={(s) => {
          setStart(s)
          window.scrollTo(0, 0)
        }}
      />
      <div className="market-foot">
        <Out href="https://unisat.io/runes/market">
          <ExternalLink size={15} />
          Open the full marketplace
        </Out>
      </div>
    </>
  )
}

export function Watchlist() {
  const { saved, etches, open, show, chain, asOf, zone } = useApp()
  const tip = heightOf(chain)
  const items = saved
    .map((name) => ({ name, height: unlockHeight(name), etch: etches.get(name) }))
    .sort((a, b) => Number(a.height <= tip) - Number(b.height <= tip) || a.height - b.height)
  return (
    <>
      <Intro title="Watchlist" copy="Saved in this browser. Upcoming names appear first.">
        <div className="row gap6">
          <button className="button secondary" onClick={() => show('transfer')}>
            <ArrowRightLeft size={16} />
            Transfer
          </button>
          <button className="button primary" onClick={() => show('search')}>
            <Search size={16} />
            Find a ticker
          </button>
        </div>
      </Intro>
      {items.length ? (
        <section className="panel watch-panel">
          {items.map(({ name, height, etch }) => {
            const time = estimatedTime(chain, height, asOf)
            const future = height > tip
            return (
              <div key={name} className="watch-row">
                <button className="rank-name" onClick={() => open(name)}>
                  <Glyph name={name} size={38} />
                  <span>{etch?.name ?? name}</span>
                </button>
                <span className={'tag ' + (future ? 'later' : 'ready')}>
                  {future ? <Clock3 size={13} /> : null}
                  {future
                    ? fmt(height - tip) + (height - tip === 1 ? ' block' : ' blocks')
                    : etch
                      ? 'Etched'
                      : 'Unlocked'}
                </span>
                <span className="mono">#{fmt(height)}</span>
                <span className="subtle">
                  {time ? (future ? '~' : '') + stamp(time, zone) : 'Earlier era'}
                </span>
                <SaveStar name={name} />
                <button className="icon-button" onClick={() => open(name)} aria-label={'View ' + name}>
                  <ArrowRight size={17} />
                </button>
              </div>
            )
          })}
        </section>
      ) : (
        <div className="panel watch-empty">
          <Empty
            icon={<Star size={30} />}
            title="Watch your first ticker"
            action={
              <button className="button secondary" onClick={() => show('search')}>
                Search tickers
                <ArrowRight size={16} />
              </button>
            }
          >
            Open a ticker and select Watch to keep its unlock block, estimated time, and etch status here.
          </Empty>
          <div className="suggestions">
            <span>Try a name</span>
            {['SAT', 'BTC', 'RUNE', 'GOLD', 'MOON'].map((n) => (
              <div key={n}>
                <button onClick={() => open(n)}>{n}</button>
                <SaveStar name={n} />
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  )
}
