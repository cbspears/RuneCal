import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  Box,
  ChartNoAxesColumn,
  ChevronDown,
  ChevronRight,
  Clock3,
  Sparkles,
  Telescope,
} from 'lucide-react'
import { BLOCK_SECONDS, estimatedTime, LAST_UNLOCK } from '../shared/runes'
import { heightOf } from '../shared/types'
import {
  groups,
  horizons,
  picks,
  similarEndings,
  trackRecord,
  upcomingPreview,
  type Group,
  type PickRow,
  type TrackRecord,
} from '../shared/picks'
import { paintStone } from '../shared/stone'
import { useApp } from './model'
import { Empty, Glyph, Pick, SaveStar } from './ui'
import { dateTime, duration, fmt, stamp } from './utils'

function usePicks() {
  const { chain } = useApp()
  const tip = heightOf(chain)
  const evidence = useMemo(() => trackRecord(chain.indexed, chain.etches), [chain.indexed, chain.etches])
  const results = useMemo(
    () => horizons.map((horizon) => ({ ...horizon, ...picks(tip, horizon, evidence) })),
    [tip, evidence],
  )
  return { tip, evidence, results }
}

export function PickPreview() {
  const { chain, open } = useApp()
  const [reasons, setReasons] = useState(false)
  const tip = heightOf(chain)
  const nearest = useMemo(
    () => upcomingPreview(tip, chain.indexed, chain.etches),
    [tip, chain.indexed, chain.etches],
  )
  if (!nearest) return null
  return (
    <section className="panel pick-preview" aria-labelledby="pick-preview-title">
      <div className="panel-heading">
        <h2 id="pick-preview-title">
          <Sparkles size={19} className="accent" />
          Upcoming picks
        </h2>
        <a href={'#picks/' + nearest.id}>
          All picks <ArrowRight size={15} />
        </a>
      </div>
      <div className="preview-cards" id="upcoming-picks">
        {nearest.list.map((row) => (
          <div key={row.name}>
            <button onClick={() => open(row.name)}>
              <Glyph name={row.name} size={32} />
              <b>{row.name}</b>
              <small>
                <Clock3 size={13} />~{duration((row.height - tip) * BLOCK_SECONDS)}
                <span>#{fmt(row.height)}</span>
              </small>
            </button>
            <SaveStar name={row.name} />
            <p>{row.reason}</p>
          </div>
        ))}
      </div>
      <button
        className="preview-reasons"
        aria-controls="upcoming-picks"
        aria-expanded={reasons}
        onClick={() => setReasons(!reasons)}
      >
        {reasons ? 'Hide reasons' : 'Why these picks?'}
        <ChevronDown size={15} />
      </button>
    </section>
  )
}

function Monolith({ name }: { name: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, 240, 126)
    paintStone(ctx, name)
  }, [name])
  return (
    <div className="pick-scene" aria-hidden="true">
      <canvas ref={canvas} width="240" height="126" />
    </div>
  )
}

function Spotlight({ row }: { row: PickRow }) {
  const { open, chain, zone, asOf } = useApp()
  const time = estimatedTime(chain, row.height, asOf)!
  const blocks = row.height - heightOf(chain)
  return (
    <section className="pick-feature" aria-labelledby="feature-name" data-name={row.name}>
      <Monolith name={row.name} />
      <div className="pick-lead">
        <span className="eyebrow">
          <Sparkles size={15} />
          Top pick · {row.group}
        </span>
        <h2 id="feature-name">
          <button onClick={() => open(row.name)}>
            {row.name}
            <ChevronRight size={26} />
          </button>
        </h2>
        <p>{row.reason}</p>
        <div className="pick-time">
          <span>
            <Box size={14} />#{fmt(row.height)}
          </span>
          <span>
            <Clock3 size={14} />~{duration(blocks * BLOCK_SECONDS)}
          </span>
        </div>
        <small>
          ~{stamp(time, zone)} {zone} · {fmt(blocks)} block{blocks === 1 ? '' : 's'} away
        </small>
        <div className="feature-buttons">
          <button className="button primary" onClick={() => open(row.name)}>
            View ticker <ArrowRight size={15} />
          </button>
          <SaveStar name={row.name} label />
        </div>
      </div>
    </section>
  )
}

function SignalChart({ report }: { report: TrackRecord }) {
  return (
    <section className="panel signal-chart" aria-labelledby="signals-title">
      <div className="panel-heading">
        <h2 id="signals-title">
          <ChartNoAxesColumn size={19} className="accent" />
          What got etched?
        </h2>
      </div>
      <p className="discovery-note">Four-letter names etched within their first 144 blocks, about one day.</p>
      {!report.rows[0].total ? (
        <p className="discovery-note">Waiting for a complete window.</p>
      ) : (
        <>
          <div className="signal-bars">
            {report.rows.map((row) => {
              const percent = row.total ? (row.hits / row.total) * 100 : 0
              return (
                <div key={row.label}>
                  <span>{row.label}</span>
                  <small>
                    {fmt(row.hits)} / {fmt(row.total)}
                  </small>
                  <b>
                    {row.total
                      ? (percent === 100 || percent === 0 ? percent : percent.toFixed(percent < 1 ? 2 : 1)) +
                        '%'
                      : '—'}
                  </b>
                  <i className={row.total < 10 ? 'thin-sample' : ''} aria-hidden="true">
                    <b style={{ width: percent + '%' }} />
                  </i>
                </div>
              )
            })}
          </div>
          <p className="discovery-note chart-limit">
            Hatching marks fewer than ten observations. Groups can overlap. Past etches don’t guarantee future
            interest.
          </p>
        </>
      )}
      <details className="method">
        <summary>How the numbers work</summary>
        <p>
          Each name gets its unlock block and 143 more. We include only windows fully observed through ord
          block {fmt(report.indexed)}. Entries with spacers count once under the plain name.
        </p>
        <p>
          Recognizable endings include {similarEndings}. Pairs include repeats like ABAB, twins like AABB and
          mirrors like ABBA. We count four identical letters separately.
        </p>
        <p>
          These are historical counts for naming patterns. They don’t measure how past editorial picks
          performed.
        </p>
      </details>
    </section>
  )
}

function Relatives({ row }: { row: PickRow }) {
  const { open } = useApp()
  const family = row.matches
  if (!family || !family.names.length) {
    if (!row.references.length) return null
    const count = row.references.length
    return (
      <section className="panel relatives">
        <h2>{row.name} in longer names</h2>
        <p className="discovery-note">
          Since block 980,000, {fmt(count)} longer Rune {count === 1 ? 'name has' : 'names have'} used{' '}
          {row.name} as a separate word.
        </p>
        <div>
          {row.references.slice(0, 3).map((name) => (
            <button key={name} onClick={() => open(name)}>
              <Glyph name={name} size={26} />
              <span>{name}</span>
              <ChevronRight size={13} />
            </button>
          ))}
        </div>
      </section>
    )
  }
  return (
    <section className="panel relatives">
      <h2>Earlier {row.suffix} endings</h2>
      <p className="discovery-note">
        {fmt(family.hits)} of {fmt(family.total)} earlier four-letter names ending in {row.suffix} were etched
        within 144 blocks of unlocking.
      </p>
      <div>
        {family.names.slice(-4).map((name) => (
          <button key={name} onClick={() => open(name)}>
            <Glyph name={name} size={26} />
            {name}
            <ChevronRight size={13} />
          </button>
        ))}
      </div>
    </section>
  )
}

const sorts = ['Top picks', 'Next unlock'] as const
function Shortlist({ all, quantity }: { all: PickRow[]; quantity: number }) {
  const { chain, open, asOf, zone } = useApp()
  const [filter, setFilter] = useState<Group>('All signals')
  const [sort, setSort] = useState<(typeof sorts)[number]>('Top picks')
  const [limit, more] = useState(10)
  const options = groups.filter((g) => g === 'All signals' || all.some((c) => c.group === g))
  const selected = options.includes(filter) ? filter : 'All signals'
  const list = all.filter((p) => selected === 'All signals' || p.group === selected)
  if (sort === 'Next unlock') list.sort((a, b) => a.height - b.height || b.score - a.score)
  const tip = heightOf(chain)
  return (
    <section className="panel shortlist" aria-labelledby="shortlist-heading">
      <div className="panel-heading">
        <h2 id="shortlist-heading">
          <Sparkles size={20} className="accent" />
          Shortlist
        </h2>
        <div className="row gap6">
          <Pick
            label="Filter picks by signal"
            value={selected}
            options={options}
            onChange={(s) => {
              setFilter(s)
              more(10)
            }}
          />
          <Pick
            label="Sort picks"
            value={sort}
            options={sorts}
            onChange={(s) => {
              setSort(s)
              more(10)
            }}
          />
        </div>
      </div>
      <div className="shortlist-meta">
        <span>
          Showing {fmt(Math.min(limit, list.length))} of {fmt(list.length)} matches
        </span>
        <span>{fmt(quantity)} unlocks in this window</span>
      </div>
      {list.slice(0, limit).map((row, i) => {
        const when = estimatedTime(chain, row.height, asOf)!
        const date = dateTime(when, zone, {
          month: 'short',
          day: 'numeric',
          ...(row.height - tip > 4320 ? { year: 'numeric' } : { hour: '2-digit', minute: '2-digit' }),
        })
        return (
          <div key={row.name} className="discovery-row" data-name={row.name}>
            <button onClick={() => open(row.name)}>
              <span className="rank-id">{i + 1}</span>
              <Glyph name={row.name} size={38} />
              <span className="pick-reason">
                <span>
                  <strong>{row.name}</strong>
                  <small>{row.group}</small>
                </span>
                <span>{row.reason}</span>
              </span>
              <span className="pick-eta">
                <b>~{date}</b>
                <small>#{fmt(row.height)}</small>
              </span>
            </button>
            <SaveStar name={row.name} />
          </div>
        )
      })}
      {limit < list.length && (
        <button className="next-set" onClick={() => more(limit + 10)}>
          Show {Math.min(10, list.length - limit)} more <ArrowRight size={15} />
        </button>
      )}
    </section>
  )
}

export function Picks() {
  const { section, choose, zone, setZone } = useApp()
  const { tip, evidence, results } = usePicks()
  const active = results.find((r) => r.id === section) ?? results[0]
  const focus = active.list[0]
  const next = results.find((r) => r.end > active.end && r.list.length)
  return (
    <div className="picks-page">
      <div className="intro">
        <div>
          <h1>Upcoming picks</h1>
          <p>Memes, crypto references and memorable names, ranked for likely attention.</p>
        </div>
        <Pick label="Time zone" value={zone} options={['UTC', 'Local'] as const} onChange={setZone} />
      </div>
      <div className="pick-windows" role="group" aria-label="Upcoming unlock window">
        {results.map((r) => (
          <button key={r.id} aria-pressed={r.id === active.id} onClick={() => choose(r.id)}>
            {r.list[0] ? <Glyph name={r.list[0].name} size={36} /> : <Telescope size={26} />}
            <span>
              <small>{r.label}</small>
              <strong>{r.list[0]?.name ?? '—'}</strong>
            </span>
            <ChevronRight size={16} />
          </button>
        ))}
      </div>
      <div className="picks-info">
        <span>
          From block {fmt(tip + 1)}
          {active.end > tip ? ' to ' + fmt(active.end) : ''} · {zone}
        </span>
        <span>Estimates use 10 minutes per block.</span>
      </div>
      <div className="pick-layout">
        <div className="pick-main">
          {focus ? (
            <>
              <Spotlight row={focus} />
              <Shortlist key={active.id} all={active.list} quantity={active.quantity} />
            </>
          ) : (
            <div className="panel">
              <Empty
                title={
                  tip >= LAST_UNLOCK
                    ? 'The unlock schedule is complete'
                    : active.quantity
                      ? 'No standout names in this window'
                      : 'No unlocks in this window'
                }
                action={
                  next ? (
                    <button className="button primary" onClick={() => choose(next.id)}>
                      {next.label}
                      <ArrowRight size={15} />
                    </button>
                  ) : (
                    <a className="button secondary" href="#eras">
                      Explore the eras
                    </a>
                  )
                }
              >
                {tip >= LAST_UNLOCK
                  ? 'All one- to four-letter names have unlocked.'
                  : 'Try a wider window or check the full calendar.'}
              </Empty>
            </div>
          )}
        </div>
        <aside className="pick-aside">
          {focus && <Relatives row={focus} />}
          <SignalChart report={evidence} />
          <section className="panel method-card">
            <h2>Why these names?</h2>
            <p className="discovery-note">
              Our editorial ranking favors familiar memes, crypto shorthand, real words, symmetry and scarce
              short names. Earlier etches of similar endings can lift a pick.
            </p>
            <p className="discovery-note">
              The list updates each block. Social media activity and prices are outside this ranking. A
              familiar ticker implies no affiliation.
            </p>
            <details className="method">
              <summary>Window and ranking rules</summary>
              <p>
                Each window starts after the latest block. We use 144, 1,008 or 4,320 blocks for 24 hours, 7
                days or 30 days. The last window runs to the final unlock at block {fmt(LAST_UNLOCK)}, just
                before the halving.
              </p>
              <p>
                We give a base weight to cultural references and patterns, plus a small bonus for overlapping
                word matches. For three-letter endings, we add up to 12 points based on the share etched
                within the first 144 blocks, with two extra observations in the denominator to limit small
                samples. We add up to eight points for appearances as a separate word in longer, spaced Rune
                names. Ties go to earlier blocks.
              </p>
            </details>
          </section>
        </aside>
      </div>
    </div>
  )
}
