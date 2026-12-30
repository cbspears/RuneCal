import { useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowUpDown,
  ChartNoAxesColumn,
  ChevronRight,
  Download,
  Layers3,
  Trophy,
  TrendingUp,
  Timer,
  Check,
  CircleDot,
} from 'lucide-react'
import { blockOf, FIRST_SHORT, heightOf } from '../shared/types'
import { estimatedTime, GENESIS, INTERVAL, LAST_UNLOCK, QUARTER } from '../shared/runes'
import {
  eraHistory,
  measureOf,
  measures,
  rankedEras,
  schedule,
  SCHEDULE,
  type Era,
  type Measure,
} from '../shared/eras'
import { useApp } from './model'
import { blockUrl, dateTime, fmt, saveFile } from './utils'
import { EtchFee, FeeButton } from './Fees'
import { Glyph, Out, Pick } from './ui'

const percentage = (done: number, total: number) => {
  const value = (100 * done) / total
  if (done > 0 && value < 0.1) return '<0.1%'
  if (done < total && value > 99.9) return '>99.9%'
  return value.toFixed(1) + '%'
}
const eraTitle = (e: Era) => e.length + '-letter era'
const label = (e: Era) => (e.complete ? 'Complete' : e.future ? 'Upcoming' : 'In progress')
const dateStyle = { month: 'short', day: 'numeric', year: 'numeric' } as const

function Completion({ done, total, title }: { done: number; total: number; title: string }) {
  return (
    <div
      className="phase-progress"
      role="progressbar"
      aria-label={title}
      aria-valuenow={done}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuetext={fmt(done) + ' of ' + fmt(total) + ' blocks'}
    >
      <i style={{ width: (done / total) * 100 + '%' }} />
    </div>
  )
}

export function EraSummary() {
  const { chain, zone, asOf, open } = useApp()
  const tip = heightOf(chain),
    state = schedule(tip)
  const eras = useMemo(() => eraHistory(chain), [chain])
  const now = eras[state.index]
  const leaders = rankedEras(
    eras.filter((e) => e.complete),
    'All etches',
  ).slice(0, 3)
  return (
    <section className="panel phases" aria-labelledby="summary-eras">
      <div className="panel-heading">
        <h2 id="summary-eras">
          <Layers3 className="accent" size={20} />
          Unlock eras
        </h2>
        <span className="mono">{state.completed} / 12 complete</span>
      </div>
      <div className="era-stat">
        <b>{eraTitle(now)}</b>
        <strong>{percentage(now.blocks, INTERVAL)}</strong>
      </div>
      <Completion done={now.blocks} total={INTERVAL} title="Current unlock era" />
      <p>
        {now.unlocked.toLocaleString('en-US')} of {now.total.toLocaleString('en-US')} names unlocked
      </p>
      <div className="era-summary-track" aria-hidden="true">
        {eras.map((e) => (
          <i key={e.length}>
            <b style={{ width: (e.blocks / INTERVAL) * 100 + '%' }} />
          </i>
        ))}
      </div>
      <div className="era-stat full-progress">
        <span>Full schedule</span>
        <b>{percentage(state.done, SCHEDULE)}</b>
      </div>
      {eras.slice(state.index + 1).map((e) => (
        <button className="phase" key={e.length} onClick={() => open(e.first)}>
          <span className="era-letters">{e.first}</span>
          <b>
            {e.length} letter{e.length === 1 ? '' : 's'}
          </b>
          <span>
            ~{dateTime(estimatedTime(chain, e.firstBlock, asOf)!, zone, { month: 'short', year: 'numeric' })}
          </span>
          <ChevronRight size={14} />
        </button>
      ))}
      {leaders.length > 0 && (
        <div className="summary-history">
          <h3>
            <Trophy size={15} />
            Most etches in a full era
          </h3>
          {leaders.map((leader) => (
            <a key={leader.length} href={'#eras/' + leader.length} className="summary-leader">
              <span>{leader.length} letters</span>
              <i aria-hidden="true">
                <b style={{ width: (leader.etches! / leaders[0].etches!) * 100 + '%' }} />
              </i>
              <strong>{fmt(leader.etches!)}</strong>
              <ChevronRight size={13} />
            </a>
          ))}
        </div>
      )}
      <a href="#eras" className="all-etches">
        Explore all 12 eras <ArrowRight size={15} />
      </a>
    </section>
  )
}

function exportHistory(eras: Era[], height: number, indexed: number) {
  const rows = [
    'letters,start_block,end_block,first_name,first_unlock_block,last_name,unlocked_names,total_names,elapsed_blocks,all_etches,first_144_blocks_etches,first_name_etch_fee_sats,q1_etches,q2_etches,q3_etches,q4_etches,bitcoin_tip,indexed_through',
  ]
  for (const e of eras)
    rows.push(
      [
        e.length,
        e.start,
        e.end,
        e.first,
        e.firstBlock,
        e.last,
        e.unlocked,
        e.total,
        e.blocks,
        e.etches,
        e.opening,
        e.z?.fee,
        ...e.quarters.map((q) => q.count),
        height,
        indexed,
      ].join(','),
    )
  saveFile('runecal-eras-' + height + '.csv', rows.join('\r\n'), 'text/csv;charset=utf-8')
}

type Inspect = (e: Era, scroll?: boolean) => void

function Schedule({ eras, active, inspect }: { eras: Era[]; active: Era; inspect: Inspect }) {
  const { chain, asOf, zone } = useApp()
  const tip = heightOf(chain)
  const state = schedule(tip)
  const target = estimatedTime(chain, LAST_UNLOCK, asOf)!
  return (
    <section className="panel era-path" aria-labelledby="schedule-heading">
      <div className="path-title">
        <div>
          <h2 id="schedule-heading">Unlock progress</h2>
          <span>{state.completed} of 12 eras complete</span>
        </div>
        <div>
          <strong>{percentage(state.done, SCHEDULE)}</strong>
          <span>
            {fmt(state.done)} of {fmt(SCHEDULE)} blocks
          </span>
        </div>
      </div>
      <div className="path-track" role="group" aria-label="Select an era by name length">
        {eras.map((e) => (
          <button
            type="button"
            key={e.length}
            aria-label={
              e.length + ' letter' + (e.length === 1 ? '' : 's') + ' · ' + label(e) + ' · Inspect era'
            }
            aria-pressed={active.length === e.length}
            title={eraTitle(e) + ' · ' + label(e) + ' · ' + percentage(e.blocks, INTERVAL)}
            className={e.complete ? 'past' : e.future ? '' : 'present'}
            onClick={() => inspect(e)}
          >
            <span aria-hidden="true">
              {e.length}
              <span className="letter-unit"> letter{e.length === 1 ? '' : 's'}</span>
            </span>
            <i aria-hidden="true">
              <b style={{ width: (e.blocks / INTERVAL) * 100 + '%' }} />
            </i>
          </button>
        ))}
      </div>
      <div className="path-dates">
        <span>
          <b>Runes launch</b>{' '}
          <span>
            {dateTime(eras[0].time, zone, dateStyle)} <span>· #{fmt(GENESIS)}</span>
          </span>
        </span>
        <button onClick={() => inspect(eras[state.index])}>
          <CircleDot size={15} />
          {state.remaining ? 'Current era' : 'Final era'} · {eras[state.index].length} letter
          {eras[state.index].length === 1 ? '' : 's'}
        </button>
        <span>
          <b>Final unlock</b>{' '}
          <span>
            {state.remaining ? '~' : ''}
            {dateTime(target, zone, dateStyle)} <span>· #{fmt(LAST_UNLOCK)}</span>
          </span>
        </span>
      </div>
    </section>
  )
}

const notes: Record<Measure, string> = {
  'All etches':
    'Every Rune etched during an era, including longer and auto-assigned names. The current era is still growing.',
  'First 144 blocks':
    'Each era gets the same opening window, roughly one day. Includes all lengths and auto-assigned names.',
  'First name fee':
    'Transaction fee in sats for the first eligible name of each length (all Zs). Each bar represents one etch.',
}
function Rankings({ eras, active, inspect }: { eras: Era[]; active: Era; inspect: Inspect }) {
  const [metric, setMetric] = useState<Measure>('All etches')
  const [ranked, sort] = useState(true)
  const rankedRows = rankedEras(eras, metric)
  const max = rankedRows.length ? Math.max(1, measureOf(rankedRows[0], metric)!) : 1
  const rows = ranked ? rankedRows : eras.filter((e) => rankedRows.includes(e))
  const { zone } = useApp()
  return (
    <section className="panel era-ranking" aria-labelledby="era-ranking-title">
      <div className="panel-heading">
        <h2 id="era-ranking-title">
          <ChartNoAxesColumn className="accent" size={21} />
          Era rankings
        </h2>
        <button className="button secondary small" title="Change era order" onClick={() => sort(!ranked)}>
          <ArrowUpDown size={14} />
          {ranked ? 'Highest first' : 'Oldest first'}
        </button>
      </div>
      <div className="seg era-seg" role="group" aria-label="Compare eras by">
        {measures.map((m) => (
          <button key={m} aria-pressed={m === metric} onClick={() => setMetric(m)}>
            {m}
          </button>
        ))}
      </div>
      <p className="era-note">{notes[metric]}</p>
      <div className="era-bars" role="group" aria-label={metric}>
        <div className="era-bar era-axis" aria-hidden="true">
          <span>#</span>
          <span>Era</span>
          <span>Started</span>
          <span />
          {metric === 'First name fee' ? 'Sats' : 'Etches'}
          <span />
        </div>
        {rows.map((e) => {
          const value = measureOf(e, metric)!
          const rank = rankedRows.indexOf(e) + 1
          const partial = metric === 'All etches' && e.inProgress
          return (
            <FeeButton
              sats={metric === 'First name fee' ? value : undefined}
              time={e.z?.time}
              className="era-bar"
              key={e.length}
              data-length={e.length}
              onClick={() => inspect(e, true)}
              aria-pressed={active.length === e.length}
            >
              <span className="era-rank-num">
                <span className="visually-hidden">Rank </span>
                {rank === 1 ? (
                  <>
                    <Trophy size={15} />
                    <span className="visually-hidden">1</span>
                  </>
                ) : (
                  rank
                )}
              </span>
              <span>
                {e.length} letter{e.length === 1 ? '' : 's'}
                {partial && <small>so far</small>}
              </span>
              <small>{dateTime(e.time, zone, { month: 'short', year: 'numeric' })}</small>
              <i aria-hidden="true" className={partial ? 'partial' : ''}>
                <b style={{ width: (value / max) * 100 + '%' }} />
              </i>
              <strong>
                {fmt(value)}
                <span className="visually-hidden">{metric === 'First name fee' ? ' sats' : ' etches'}</span>
              </strong>
              <ChevronRight size={14} />
            </FeeButton>
          )
        })}
      </div>
      <div className="era-footnote">Choose a row to see the unlock range, fees and activity by quarter.</div>
    </section>
  )
}

function Detail({ era: e }: { era: Era }) {
  const { open, chain, zone, asOf } = useApp()
  const when = e.time ?? estimatedTime(chain, e.start, asOf)!
  const peak = Math.max(1, ...e.quarters.map((q) => q.count ?? 0))
  const wait = e.z ? blockOf(e.z) - e.firstBlock : null
  const next = estimatedTime(chain, e.firstBlock, asOf)
  return (
    <section className="panel era-detail" aria-labelledby="era-detail-heading">
      <div className="panel-heading">
        <h2 id="era-detail-heading">{eraTitle(e)}</h2>
        <span className={'tag ' + (e.complete ? 'ready' : e.future ? 'violet' : 'later')}>
          {e.complete && <Check size={13} />}
          {label(e)}
        </span>
      </div>
      <p>
        {e.future ? '~' : ''}
        {dateTime(when, zone, dateStyle)} · Blocks {fmt(e.start)}–{fmt(e.end)}
      </p>
      <div className="detail-meter">
        <div className="era-stat">
          <b>
            {fmt(e.blocks)} of {fmt(INTERVAL)} blocks
          </b>
          <strong>{percentage(e.blocks, INTERVAL)}</strong>
        </div>
        <Completion done={e.blocks} total={INTERVAL} title="Selected era progress" />
        <div className="era-stat name-progress">
          <span>Names unlocked</span>
          <b>{e.unlocked.toLocaleString('en-US')}</b>
        </div>
        {!e.complete && (
          <div className="era-stat name-progress">
            <span>Still locked</span>
            <b>{(e.total - e.unlocked).toLocaleString('en-US')}</b>
          </div>
        )}
      </div>
      <div className="era-limits">
        {[e.first, e.last].map((name, index) => (
          <button key={name} onClick={() => open(name)}>
            <small>{index === 0 ? 'First eligible name' : 'Last eligible name'}</small>
            <strong>
              {name}
              <ChevronRight size={14} />
            </strong>
            <span>#{fmt(index === 0 ? e.firstBlock : e.end)}</span>
          </button>
        ))}
      </div>
      {e.future && next && (
        <p className="next-name">
          The first {e.length}-letter name unlocks around {dateTime(next, zone, dateStyle)},{' '}
          {fmt(e.firstBlock - heightOf(chain))} blocks from now.{' '}
          {e.firstBlock > e.start && 'Some early blocks in this era unlock no names.'}
        </p>
      )}
      {e.etches !== null && (
        <div className="quarter-chart">
          <div className="era-stat">
            <h3>Etches by quarter</h3>
            <strong>
              {fmt(e.etches)} {e.inProgress ? 'so far' : 'total'}
            </strong>
          </div>
          <div className="quarter-bars">
            {e.quarters.map((q, i) => (
              <div key={q.from}>
                <b>{q.count === null ? '—' : fmt(q.count)}</b>
                <i aria-hidden="true" className={q.complete ? '' : 'partial'}>
                  <b style={{ height: ((q.count ?? 0) / peak) * 100 + '%' }} />
                </i>
                <span>
                  Q{i + 1}
                  {q.count !== null && !q.complete ? ' · partial' : ''}
                </span>
              </div>
            ))}
          </div>
          <small>Each quarter spans {fmt(QUARTER)} blocks.</small>
        </div>
      )}
      {e.z && (
        <div className="era-z">
          <button onClick={() => open(e.first)}>
            <Glyph name={e.first} size={36} />
            <span>
              <b>{e.first}</b>
              <small>{wait === 0 ? 'Etched at unlock' : 'Etched ' + fmt(wait!) + ' blocks later'}</small>
            </span>
          </button>
          {e.z.fee !== null && <EtchFee etch={e.z} />}
        </div>
      )}
      {e.start >= FIRST_SHORT && e.feeLeader && (
        <div className="era-fees">
          <div className="era-stat">
            <span>Highest named etch fee</span>
            <button onClick={() => open(e.feeLeader!.name)}>{e.feeLeader.name}</button>
          </div>
          <div className="era-stat">
            <small>
              {fmt(e.priced)} of {fmt(e.named)} fees verified
            </small>
            <EtchFee etch={e.feeLeader} />
          </div>
        </div>
      )}
      {e.future && (
        <button className="all-etches" onClick={() => open(e.first)}>
          Watch the first unlock <ArrowRight size={15} />
        </button>
      )}
    </section>
  )
}

function Records({ eras, inspect }: { eras: Era[]; inspect: Inspect }) {
  const largest = rankedEras(
    eras.filter((e) => e.complete),
    'All etches',
  )[0]
  const current =
    eras.find((e) => e.inProgress && e.opening !== null) ?? rankedEras(eras, 'First 144 blocks')[0]
  const openingRank = rankedEras(eras, 'First 144 blocks').indexOf(current) + 1
  const rebound = eras
    .slice(1)
    .filter((e) => e.complete && e.etches && eras[11 - e.length].etches)
    .map((e) => ({ era: e, ratio: e.etches! / eras[11 - e.length].etches! }))
    .sort((a, b) => b.ratio - a.ratio)[0]
  if (!largest || !current || !rebound) return null
  return (
    <section className="panel era-records" aria-label="Historical highlights">
      <button onClick={() => inspect(largest, true)}>
        <Trophy size={18} />
        <span>Most etches in a full era</span>
        <strong>{fmt(largest.etches!)}</strong>
        <small>
          {eraTitle(largest)} · {fmt(largest.quarters[0].count!)} in Q1
        </small>
      </button>
      <button onClick={() => inspect(rebound.era, true)}>
        <TrendingUp size={18} />
        <span>Biggest increase</span>
        <strong>{rebound.ratio.toFixed(1)}×</strong>
        <small>{eraTitle(rebound.era)} vs. the previous era</small>
      </button>
      <button onClick={() => inspect(current, true)}>
        <Timer size={18} />
        <span>{current.length}-letter opening rank</span>
        <strong>#{openingRank}</strong>
        <small>{fmt(current.opening!)} etches in the first 144 blocks</small>
      </button>
    </section>
  )
}

export function Eras() {
  const { chain, section, choose, zone, setZone } = useApp()
  const tip = heightOf(chain)
  const eras = useMemo(() => eraHistory(chain), [chain])
  const selected = eras.find((e) => String(e.length) === section) ?? eras[schedule(tip).index]
  const detail = useRef<HTMLDivElement>(null)
  const inspect: Inspect = (e, scroll = false) => {
    choose(String(e.length))
    const target = detail.current
    if (!target) return
    const rect = target.getBoundingClientRect()
    if (
      scroll &&
      (rect.top < 0 || rect.top > innerHeight * 0.45 || matchMedia('(max-width: 900px)').matches)
    ) {
      target.focus({ preventScroll: true })
      target.scrollIntoView({
        block: 'start',
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })
    }
  }
  return (
    <div className="eras-page">
      <div className="intro">
        <div>
          <h1>Unlock eras</h1>
          <p>Follow 12 waves of shorter Rune names from the 2024 halving to the final A.</p>
        </div>
        <div className="row gap6">
          <Pick label="Time zone" value={zone} options={['UTC', 'Local'] as const} onChange={setZone} />
          <button className="button secondary small" onClick={() => exportHistory(eras, tip, chain.indexed)}>
            <Download size={15} />
            Export CSV
          </button>
        </div>
      </div>
      <Schedule eras={eras} active={selected} inspect={inspect} />
      <div className="era-workspace">
        <Rankings eras={eras} active={selected} inspect={inspect} />
        <div className="era-inspector" tabIndex={-1} ref={detail} aria-live="polite">
          <Detail era={selected} />
        </div>
      </div>
      <Records eras={eras} inspect={inspect} />
      <details className="method">
        <summary>How unlocks, etches and fees are counted</summary>
        <p>
          An era spans {fmt(INTERVAL)} blocks. Its length describes the names becoming eligible. Longer names
          remain eligible. Progress counts mined blocks. Name totals use the exact integer rules in{' '}
          <Out href="https://github.com/ordinals/ord/blob/master/crates/ordinals/src/rune.rs">ord</Out>. Dates
          marked ~ assume ten minutes per future block.
        </p>
        <p>
          We compare consecutive Rune numbers on both sides of each boundary. Counts cover all etches from
          block {fmt(GENESIS)}, excluding the protocol entry at 1:0. History is indexed through{' '}
          <Out href={blockUrl(chain.indexed)}>block {fmt(chain.indexed)}</Out>. An empty entry means the
          period has not started or its data is pending.
        </p>
        <p>
          The first-name chart compares only the etches of each era’s all-Z name. Full transaction fee
          rankings for user-chosen names start at block {fmt(FIRST_SHORT)}. Separate commitments and mints are
          excluded.
        </p>
      </details>
    </div>
  )
}
