import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowRightLeft,
  Box,
  CalendarPlus,
  Check,
  CircleHelp,
  Clock3,
  CornerDownLeft,
  Download,
  Link2,
  Radio,
  RefreshCw,
  Search,
  Star,
  Store,
  Upload,
  X,
} from 'lucide-react'
import { site, cardPath } from '../shared/links'
import { canonical, FIRST_SHORT, heightOf, type RuneInfo } from '../shared/types'
import { estimatedTime, namesAt, unlockHeight, validTicker } from '../shared/runes'
import { fetchRune, withFee } from '../shared/sources'
import { pagePath, useApp } from './model'
import { Tokenomics } from './Tokenomics'
import { EtchFee } from './Fees'
import { Offers } from './Trading'
import { CopyButton, Dialog, Glyph, Out, SaveStar } from './ui'
import { blockUrl, calendarEvent, copy, fmt, marketUrl, ordUrl, saveFile, stamp, tickerUrl } from './utils'

function SearchSheet() {
  const { open, etches, saved, chain, zone, asOf } = useApp()
  const [input, setInput] = useState('')
  const [cursor, move] = useState(0)
  const valid = validTicker(input.trim())
  const key = valid ? canonical(input.trim()) : ''
  const next = namesAt(heightOf(chain) + 1)
  const list = [
    ...new Set(
      key
        ? [
            key,
            ...saved.filter((t) => t.includes(key)),
            ...next.filter((t) => t.startsWith(key)),
            ...[...etches.keys()].filter((t) => t.startsWith(key)),
          ]
        : [...saved.slice(0, 3), ...next.slice(0, 1), 'XMAS', 'ZZZZ', 'BTC', 'SATS', 'RUNE'],
    ),
  ].slice(0, 7)
  const invalid = !!input.trim() && !valid
  const rowRefs = useRef<(HTMLButtonElement | null)[]>([])
  function highlight(i: number) {
    const x = (list.length + i) % list.length
    move(x)
    rowRefs.current[x]?.scrollIntoView({ block: 'nearest' })
  }
  return (
    <Dialog title="Find a ticker" className="search-dialog">
      <div className="input-head">
        <Search size={21} />
        <input
          autoFocus
          type="search"
          value={input}
          maxLength={51}
          autoComplete="off"
          spellCheck={false}
          aria-label="Ticker name"
          aria-controls="matches"
          aria-activedescendant={!invalid ? 'match-' + cursor : undefined}
          role="combobox"
          aria-expanded={!invalid}
          aria-autocomplete="list"
          onKeyDown={(e) => {
            if (invalid) return
            if (e.key === 'Enter' && list[cursor]) {
              e.preventDefault()
              open(list[cursor])
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              highlight(cursor + (e.key === 'ArrowDown' ? 1 : -1))
            }
          }}
          onChange={(e) => {
            setInput(e.target.value)
            move(0)
          }}
          placeholder="Search any Rune ticker…"
        />
      </div>
      {invalid ? (
        <div className="search-error">Use 1–26 letters A–Z. A dot or • can separate letters.</div>
      ) : (
        <>
          <div className="result-label">{key ? 'Exact match and suggestions' : 'Explore tickers'}</div>
          <div role="listbox" id="matches" aria-label="Tickers">
            {list.map((name, i) => {
              const h = unlockHeight(name)
              const e = etches.get(name)
              const future = h > heightOf(chain)
              const eta = estimatedTime(chain, h, asOf)
              return (
                <button
                  key={name}
                  id={'match-' + i}
                  className="result"
                  onClick={() => open(name)}
                  ref={(el) => {
                    rowRefs.current[i] = el
                  }}
                  onMouseMove={() => move(i)}
                  role="option"
                  aria-selected={cursor === i}
                >
                  <Glyph name={name} size={36} />
                  <span className="result-name">
                    <b>{e?.name ?? name}</b>
                    <span>{future && eta ? '~' + stamp(eta, zone) : 'Unlock block ' + fmt(h)}</span>
                  </span>
                  {saved.includes(name) && <Star size={13} className="accent" fill="currentColor" />}
                  <span className={'tag ' + (future ? 'later' : e ? 'violet' : 'ready')}>
                    {future ? 'Upcoming' : e ? 'Etched' : 'Unlocked'}
                  </span>
                  <CornerDownLeft size={15} className="enter" />
                </button>
              )
            })}
          </div>
        </>
      )}
      <div className="search-foot">
        <span>
          <kbd>↑</kbd>
          <kbd>↓</kbd> navigate
        </span>
        <span>
          <kbd>↵</kbd> open ticker
        </span>
        <span>
          <kbd>esc</kbd> close
        </span>
      </div>
    </Dialog>
  )
}

async function lookup(name: string): Promise<RuneInfo | null> {
  if (__HOSTED__ && location.protocol === 'https:') {
    try {
      const response = await fetch('/api/rune?ticker=' + name, {
        credentials: 'omit',
        signal: AbortSignal.timeout(3500),
      })
      if (response.ok) {
        const record = await response.json()
        if (record === null || (canonical(record.etch.name) === name && typeof record.maxSupply === 'string'))
          return record
      }
    } catch {
      /* A direct lookup still works if the host is unavailable. */
    }
  }
  return fetchRune(name)
}

function RuneSheet({ name }: { name: string }) {
  const { chain, etches, zone, asOf, jump, online, remember, page, open, offers } = useApp()
  const tip = heightOf(chain)
  const height = unlockHeight(name)
  const future = height > tip
  const time = estimatedTime(chain, height, asOf)
  const [copied, setCopied] = useState(false)
  const [manualLink, setManualLink] = useState('')
  const [preview, setPreview] = useState(false)
  const viewOffers = (value: boolean) => {
    setCopied(false)
    setManualLink('')
    setPreview(false)
    open(name, value ? 'offers' : undefined)
  }
  const [info, setInfo] = useState<RuneInfo | null | undefined>(undefined)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const cached = etches.get(name)
  const e = info?.etch ?? cached
  const title = e?.name ?? name
  const genesis = e?.id === '1:0'
  const verified = online && chain.indexed === tip && (height >= FIRST_SHORT || info === null)
  useEffect(() => {
    if (future) return
    let alive = true
    setFailed(false)
    lookup(name)
      .then(async (data) => {
        if (!alive) return
        if (data && cached?.tx === data.etch.tx && cached.fee !== null) data.etch = cached
        if (data && !cached) remember(data.etch)
        setInfo(data)
        if (data && data.etch.fee === null && data.etch.id !== '1:0') {
          // The transaction explorer can be down while ord is up.
          const etch = await withFee(data.etch).catch(() => null)
          if (alive && etch) setInfo({ ...data, etch })
        }
      })
      .catch(() => {
        if (alive) setFailed(true)
      })
    return () => {
      alive = false
    }
  }, [name, future, chain.indexed, retry])

  return (
    <Dialog title={title + ' details'} className="rune-dialog">
      <div className="rune-name">
        <Glyph name={name} size={55} />
        <div>
          <div className="row">
            <h2 className={title.length > 12 ? 'long-name' : undefined}>
              {title.split('•').map((part, i) => (
                <span key={i}>
                  {i > 0 ? '•' : ''}
                  {part}
                </span>
              ))}
            </h2>
            <CopyButton value={title} what="ticker" />
          </div>
          <span className={'tag ' + (future ? 'later' : e ? 'violet' : 'ready')}>
            {future ? 'Upcoming' : e ? 'Etched' : verified ? 'Unlocked · no etch found' : 'Unlocked'}
          </span>
        </div>
      </div>
      {e && (
        <div className="seg detail-tabs">
          <button aria-pressed={!offers} onClick={() => viewOffers(false)}>
            Details
          </button>
          <button aria-pressed={offers} onClick={() => viewOffers(true)}>
            Listings
          </button>
        </div>
      )}
      {e && offers ? (
        <Offers name={e.name} id={e.id} />
      ) : (
        <>
          {e ? (
            <Tokenomics etch={e} info={info} tip={chain.indexed} />
          ) : (
            <div className="detail-highlight">
              <div>
                {future ? <Clock3 /> : <Box />}
                {future ? 'Estimated unlock' : 'Unlocked'}
              </div>
              <strong>{time ? stamp(time, zone) + ' ' + zone : 'Block ' + fmt(height)}</strong>
              <span>
                {future
                  ? fmt(height - tip) +
                    (height - tip === 1 ? ' block away' : ' blocks away') +
                    ' · About 10 minutes per block'
                  : name.length > 12
                    ? 'Eligible since Runes launched'
                    : 'First eligible Bitcoin block'}
              </span>
            </div>
          )}
          <dl className="facts">
            <dt>{e && time ? 'Unlocked' : 'Unlock block'}</dt>
            <dd className="unlock-value">
              {e && time && (
                <span>
                  {stamp(time, zone)} {zone}
                </span>
              )}
              {future ? '#' + fmt(height) : <Out href={blockUrl(height)}>#{fmt(height)}</Out>}
            </dd>
            {e && (
              <>
                <dt>Rune ID</dt>
                <dd>
                  <Out href={ordUrl(name)}>{e.id}</Out>
                </dd>
                {genesis ? (
                  <>
                    <dt>Origin</dt>
                    <dd>Protocol genesis</dd>
                  </>
                ) : (
                  <>
                    <dt>Etched</dt>
                    <dd>
                      {stamp(e.time, zone)} {zone}
                    </dd>
                    <dt>Etching fee</dt>
                    <dd>
                      <EtchFee etch={e} />
                    </dd>
                    {e.vsize && e.fee !== null && (
                      <>
                        <dt>Fee rate</dt>
                        <dd>{(e.fee / e.vsize).toFixed(2)} sat/vB</dd>
                      </>
                    )}
                  </>
                )}
              </>
            )}
          </dl>
          {!future && (!info || failed) && (
            <div className="detail-note">
              {failed ? (
                <>
                  {info
                    ? 'Supply may be out of date.'
                    : cached
                      ? 'Live supply unavailable. Showing saved etch data.'
                      : 'Couldn’t refresh the Rune record.'}{' '}
                  <button className="link-button" onClick={() => setRetry((n) => n + 1)}>
                    Retry
                  </button>
                </>
              ) : info === undefined ? (
                cached ? (
                  'Checking live supply…'
                ) : (
                  'Checking the public Rune index…'
                )
              ) : cached ? (
                <>
                  The latest record is unavailable. Showing the saved etch.{' '}
                  <button className="link-button" onClick={() => setRetry((n) => n + 1)}>
                    Retry
                  </button>
                </>
              ) : verified ? (
                'No confirmed etch was found. A pending transaction may still claim this name.'
              ) : (
                'The index may be behind. Verify availability before etching.'
              )}
            </div>
          )}
          {future && (
            <p className="detail-note">
              The height is fixed. Timing can shift as blocks arrive. A named etching needs a prior commitment
              with at least six confirmations.
            </p>
          )}
        </>
      )}
      <div className="actions">
        <SaveStar label name={name} />
        <button
          className="button secondary"
          onClick={async () => {
            const link = tickerUrl(name, page, !!e && offers)
            setPreview(true)
            const ok = await copy(link).catch(() => false)
            setManualLink(ok ? '' : link)
            setCopied(ok)
            window.setTimeout(() => setCopied(false), 1700)
          }}
        >
          {copied ? <Check size={16} /> : <Link2 size={16} />}
          {copied ? 'Copied' : 'Share'}
        </button>
        {future && time ? (
          <button className="button primary" onClick={() => calendarEvent(name, time)}>
            <CalendarPlus size={16} />
            Calendar
          </button>
        ) : e ? (
          <Out className="button primary" href={marketUrl(title)}>
            UniSat market
          </Out>
        ) : (
          <Out className="button primary" href={ordUrl(name)}>
            Check ord
          </Out>
        )}
      </div>
      {manualLink && (
        <label className="manual-link">
          Copy this link
          <input readOnly value={manualLink} onFocus={(event) => event.currentTarget.select()} autoFocus />
        </label>
      )}
      {preview && <CardPreview name={name} dismiss={() => setPreview(false)} />}
      {!offers && height >= FIRST_SHORT && (
        <button className="jump" onClick={() => jump(height)}>
          View unlock block in calendar
          <ArrowRight size={15} />
        </button>
      )}
      {!offers && !e && page !== 'Etching' && (
        <a className="jump" href={pagePath('Etching')}>
          How to etch a Rune <ArrowRight size={15} />
        </a>
      )}
      {!future && !e && !failed && verified && (
        <Out className="jump" href="https://unisat.io/runes/inscribe">
          Explore etching on UniSat
        </Out>
      )}
    </Dialog>
  )
}

function CardPreview({ name, dismiss }: { name: string; dismiss: () => void }) {
  const wrap = useRef<HTMLDivElement>(null)
  const src = (__HOSTED__ && location.protocol === 'https:' ? '' : site) + cardPath(name)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    wrap.current?.scrollIntoView({ block: 'nearest' })
  }, [])
  return (
    <div className="card-preview" ref={wrap}>
      <div className="row">
        <b>Social card</b>
        <a
          href={src}
          className="row gap6"
          download={'runecal-' + name + '.png'}
          target="_blank"
          rel="noreferrer noopener"
        >
          <Download size={14} /> Save PNG
        </a>
        <button className="icon-button" onClick={dismiss} aria-label="Hide social card">
          <X size={15} />
        </button>
      </div>
      <p className="embed-hint">
        Paste the ticker link into your post or chat. Apps with link previews enabled load this card
        automatically.
      </p>
      {failed ? (
        <p className="detail-note">Preview unavailable. The ticker link still works.</p>
      ) : (
        <img
          src={src}
          width="1200"
          height="630"
          alt={name + ' social card'}
          onError={() => setFailed(true)}
        />
      )}
    </div>
  )
}

function TransferSheet() {
  const { saved, importSaved } = useApp()
  const field = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<string[]>([])
  const [error, setError] = useState('')
  const [reading, setReading] = useState(false)
  const existing = new Set(saved)
  const additions = preview.filter((name) => !existing.has(name))
  const home = new URL(site)
  async function selectFile(file: File) {
    setPreview([])
    setError('')
    if (file.size > 256 * 1024) {
      setError('Choose a text file up to 256 KB.')
      return
    }
    setReading(true)
    try {
      const lines = (await file.text())
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
      if (!lines.length || !lines.every((s) => s.length <= 51 && validTicker(s))) {
        setError('Use a plain text file with one Rune ticker per line.')
        return
      }
      const names = [...new Set(lines.map(canonical))]
      if (names.length > 5000) setError('Import up to 5,000 tickers at a time.')
      else setPreview(names)
    } catch {
      setError('Could not read the file. Choose a text file and try again.')
    } finally {
      setReading(false)
    }
  }
  return (
    <Dialog title="Transfer watchlist">
      <h2>
        <ArrowRightLeft className="accent" /> Transfer watchlist
      </h2>
      <div className="prose">
        <p>
          Save a text file here, then open Watchlist → Transfer on the other site or device. RuneCal reads the
          file locally and keeps your existing tickers.
        </p>
        {location.origin !== home.origin && (
          <Out href={new URL('#watchlist', home).href}>Open {home.hostname}</Out>
        )}
        {saved.length > 0 && (
          <button
            className="button secondary"
            onClick={() =>
              saveFile('runecal-watchlist.txt', saved.join('\n') + '\n', 'text/plain;charset=utf-8')
            }
          >
            <Download size={16} /> Export {fmt(saved.length)} {saved.length === 1 ? 'ticker' : 'tickers'}
          </button>
        )}
        <input
          type="file"
          ref={field}
          accept=".txt,text/plain"
          hidden
          aria-label="Watchlist file"
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) void selectFile(file)
          }}
        />
        <button className="button secondary" onClick={() => field.current?.click()} disabled={reading}>
          <Upload size={16} /> {reading ? 'Reading…' : 'Choose a text file'}
        </button>
        {error && (
          <p role="alert" className="bad">
            {error}
          </p>
        )}
        {preview.length > 0 && (
          <p className="transfer-preview" aria-live="polite">
            {additions.length
              ? additions.slice(0, 8).join(', ') +
                (additions.length > 8 ? ' and ' + fmt(additions.length - 8) + ' more' : '')
              : 'All these tickers are already on your watchlist.'}
          </p>
        )}
        {additions.length > 0 && (
          <button className="button primary" onClick={() => importSaved(additions)}>
            Add {fmt(additions.length)} {additions.length === 1 ? 'ticker' : 'tickers'}
          </button>
        )}
      </div>
    </Dialog>
  )
}

function AboutSheet() {
  const { page } = useApp()
  return (
    <Dialog title="About RuneCal">
      <h2>
        <CircleHelp className="accent" />
        How RuneCal works
      </h2>
      <div className="prose">
        {page !== 'Etching' && (
          <a className="button secondary" href={pagePath('Etching')}>
            How to etch a Rune <ArrowRight size={15} />
          </a>
        )}
        <h3>What is a drop?</h3>
        <p>
          Each Bitcoin block can unlock a range of shorter Rune tickers. The first four-letter names unlocked
          at block 980,000. Tap any name to see its exact block and add it to your watchlist.
        </p>
        <h3>Does unlocked mean available?</h3>
        <p>
          Unlocked means the protocol allows an etch. The first valid etch sets the Rune’s name and
          properties. A confirmed etch is marked with a purple dot. Spacers such as • don't create a new name.
        </p>
        <h3>How do I read the timeline?</h3>
        <p>
          Solid bars use Bitcoin block timestamps. Stripes show estimates at ten minutes per future block.
          Pick an hour to browse its drops. The UTC menu also offers your device’s local time.
        </p>
        <h3>What makes a pick?</h3>
        <p>
          Picks highlights recognizable words, memes, crypto references and letter patterns. It also checks
          related names against confirmed etches. A sparkle on an upcoming ticker marks an editorial pick.
        </p>
        <h3>What’s an unlock era?</h3>
        <p>
          The protocol unlocks one name length per 17,500 blocks. Eras tracks all twelve lengths and compares
          activity using every new Rune etched during each period, including longer names.
        </p>
        <h3>How do I share a ticker?</h3>
        <p>
          Open the ticker and select Share to copy its link. The preview includes the ticker’s own artwork.
          Choose Save PNG to keep the image.
        </p>
        <h3>What fees are ranked?</h3>
        <p>
          The full fee of each confirmed etching transaction, in satoshis, excluding separate commitment and
          mint transactions. The rankings cover user-chosen names since block 980,000 and omit automatically
          assigned names. “Era” starts at that block. Hover, focus or tap a fee for USD estimates. Individual
          fees use the hourly BTC price near confirmation and the current price from mempool.space. Totals and
          chart intervals use the current price. The arrow opens the transaction.
        </p>
        <h3>How current are market prices?</h3>
        <p>
          UniSat reports market activity over the past 24 hours. Open Listings for up to eight of the
          lowest-priced fixed offers at the indicated time. Prices are in satoshis per unit. Trades and
          signing happen on UniSat.
        </p>
        <h3>Where are my saved tickers?</h3>
        <p>
          Watchlists stay in this browser for each site address. Use Watchlist → Transfer before switching
          sites or clearing your data. Public Bitcoin services receive requests for live blocks and ticker
          details. This site has no account system or wallet connection.
        </p>
        <Out href="https://docs.ordinals.com/runes.html">Read the Ordinal Theory Handbook</Out>
      </div>
    </Dialog>
  )
}

function NetworkSheet() {
  const { chain, zone, online, streaming, refresh, error } = useApp()
  const [busy, setBusy] = useState(false)
  const lag = heightOf(chain) - chain.indexed
  return (
    <Dialog title="Data status">
      <h2>
        <Radio className="accent" />
        Data status
      </h2>
      <dl className="facts network">
        <dt>Bitcoin</dt>
        <dd>
          {online ? 'Live' : 'Saved snapshot'} · {fmt(heightOf(chain))}
        </dd>
        <dt>Block updates</dt>
        <dd>{streaming ? 'WebSocket + polling' : 'Polling'}</dd>
        <dt>Rune index</dt>
        <dd>
          {fmt(chain.indexed)} · {lag ? lag + ' behind' : online ? 'In sync' : 'Cached'}
        </dd>
        <dt>Latest check</dt>
        <dd>
          {stamp(chain.checked, zone)} {zone}
        </dd>
        {chain.runeCount !== undefined && (
          <>
            <dt>Etches since launch</dt>
            <dd>{fmt(chain.runeCount - 1)}</dd>
          </>
        )}
        <dt>Verified fees</dt>
        <dd>
          {fmt(chain.etches.filter((e) => e.fee !== null).length)} of {fmt(chain.etches.length)}
        </dd>
      </dl>
      <div className="prose">
        {error && <p className="bad">{error}. Last verified data is still available.</p>}
        <p>
          New blocks arrive through the mempool.space stream. A 30-second check covers interruptions. When the
          index is behind, RuneCal rechecks every five seconds.
        </p>
        <h3>Public data sources</h3>
        <Out href="https://mempool.space/">mempool.space · blocks, fees and BTC prices</Out>
        <Out href="https://blockstream.info/">Blockstream · fallback explorer</Out>
        <Out href="https://charlie.ordinals.net/runes">ord · confirmed Rune records</Out>
        <Out href="https://ordinals.unisat.io/runes">UniSat · fallback index</Out>
        <Out href="https://docs.unisat.io/developer-support/open-api-documentation/api-for-bitcoin/unisat-marketplace/runes-marketplace">
          UniSat · markets and listings
        </Out>
        <Out href="https://github.com/ordinals/ord/blob/master/crates/ordinals/src/rune.rs">
          ord · unlock algorithm
        </Out>
      </div>
      <button
        className="button secondary refresh"
        disabled={busy}
        onClick={() => {
          setBusy(true)
          refresh()
          window.setTimeout(() => setBusy(false), 1800)
        }}
      >
        <RefreshCw size={16} className={busy ? 'spin' : ''} />
        {busy ? 'Checking…' : 'Check now'}
      </button>
    </Dialog>
  )
}

function ListingSheet() {
  return (
    <Dialog title="How to list">
      <h2>
        <Store className="accent" />
        List Rune units
      </h2>
      <div className="prose">
        <p>
          A ticker is permanently attached to the etched Rune. A holder can sell their units, including the
          whole supply if they control it. The name and original etch stay on-chain.
        </p>
        <h3>1. Check the Rune ID</h3>
        <p>
          Open a card to compare its block and transaction index with the asset you hold. Review the supply
          and whether the mint is still open.
        </p>
        <h3>2. Open the UniSat market</h3>
        <p>
          Choose the ticker and select My Assets on UniSat. Choose the units to list and set a price. Inspect
          all fees, addresses, and amounts before signing there.
        </p>
        <h3>3. Manage the listing</h3>
        <p>
          Go to My Orders in UniSat to check, update, or cancel the listing. RuneCal never handles funds or
          asks for a seed phrase.
        </p>
        <Out href="https://docs.unisat.io/misc/knowledge-base/runes/how-to-trade-runes">
          UniSat trading guide
        </Out>
        <Out href="https://unisat.io/runes/market" className="button primary">
          Open UniSat
        </Out>
      </div>
    </Dialog>
  )
}

export function Overlays() {
  const { ticker, sheet } = useApp()
  if (ticker) return <RuneSheet key={ticker} name={ticker} />
  if (sheet === 'search') return <SearchSheet />
  if (sheet === 'about') return <AboutSheet />
  if (sheet === 'network') return <NetworkSheet />
  if (sheet === 'market-guide') return <ListingSheet />
  if (sheet === 'transfer') return <TransferSheet />
  return null
}
