import { useState, useEffect } from 'react'
import { ArrowDown, ArrowUp, ChartNoAxesColumn, ChevronRight, RefreshCw, Store } from 'lucide-react'
import { readMarkets, readOffers, type MarketData, type Markets, type OrderBook } from '../shared/market'
import { useApp } from './model'
import { Glyph } from './ui'
import { clock, fmt, stamp } from './utils'

const memory = new Map<string, MarketData>()
const pending = new Map<string, Promise<MarketData>>()

function load(ticker: string) {
  const cached = memory.get(ticker)
  const ttl = ticker ? 30 : 120
  if (cached && Date.now() / 1000 - cached.checked < ttl) return Promise.resolve(cached)
  const queued = pending.get(ticker)
  if (queued) return queued
  async function request() {
    if (!__HOSTED__ || location.protocol !== 'https:') return ticker ? readOffers(ticker) : readMarkets()
    const path = '/api/market' + (ticker ? '?ticker=' + encodeURIComponent(ticker) : '')
    const response = await fetch(path, { credentials: 'omit', signal: AbortSignal.timeout(8500) })
    if (!response.ok) throw new Error('Market unavailable')
    const data: MarketData = await response.json()
    if (ticker ? data.kind !== 'offers' || data.name !== ticker : data.kind !== 'markets')
      throw new Error('Market mismatch')
    return data
  }
  const result = request()
    .then((data) => {
      if (memory.size > 80) memory.delete(memory.keys().next().value!)
      memory.set(ticker, data)
      return data
    })
    .finally(() => pending.delete(ticker))
  pending.set(ticker, result)
  return result
}

function useMarket<T extends MarketData>(ticker: string) {
  const [retry, refresh] = useState(0)
  const [data, setData] = useState<T | null>(() => (memory.get(ticker) as T) ?? null)
  const [failed, error] = useState(false)
  const [busy, busyState] = useState(!data)
  useEffect(() => {
    let active = true
    let timer: number
    let running = false
    async function sync() {
      if (!active || running) return
      running = true
      busyState(true)
      try {
        const result = await load(ticker)
        if (active) {
          setData(result as T)
          error(false)
        }
      } catch {
        if (active) error(true)
      } finally {
        running = false
        if (active) {
          busyState(false)
          timer = window.setTimeout(
            () => {
              if (!document.hidden) void sync()
            },
            ticker ? 60_000 : 180_000,
          )
        }
      }
    }
    const wake = () => {
      if (!document.hidden) {
        window.clearTimeout(timer)
        void sync()
      }
    }
    void sync()
    document.addEventListener('visibilitychange', wake)
    return () => {
      active = false
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [ticker, retry])
  return {
    data,
    failed,
    busy,
    reload: () => {
      memory.delete(ticker)
      refresh((r) => r + 1)
    },
  }
}
const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 20 })
const units = (amount: string) => {
  const [whole, fraction] = amount.split('.')
  return BigInt(whole).toLocaleString('en-US') + (fraction ? '.' + fraction : '')
}

export function ActiveMarkets() {
  const { open, zone } = useApp()
  const { data, failed, busy, reload } = useMarket<Markets>('')
  const [all, expand] = useState(false)
  const rows = data?.rows ?? []
  const updated = rows[0]?.updated || data?.checked
  return (
    <section className="panel volumes" aria-labelledby="volume-title">
      <div className="panel-heading">
        <h2 id="volume-title">
          <ChartNoAxesColumn size={20} className="accent" />
          Most traded <span>24h</span>
        </h2>
        <div className="volume-status">
          <span>
            {failed
              ? 'Update unavailable'
              : updated
                ? (data?.stale ? 'Saved · ' : 'UniSat · ') + clock(updated, zone) + ' ' + zone
                : 'UniSat'}
          </span>
          <button className="icon-button" aria-label="Refresh markets" disabled={busy} onClick={reload}>
            <RefreshCw size={14} className={busy ? 'spin' : ''} />
          </button>
        </div>
      </div>
      {!data && (
        <div className="volume-msg" role="status">
          {failed ? (
            <>
              UniSat markets are unavailable.{' '}
              <button className="link-button" onClick={reload}>
                Retry
              </button>
            </>
          ) : (
            'Checking UniSat markets…'
          )}
        </div>
      )}
      {data && !rows.length && (
        <div className="volume-msg">No trading volume reported in the last 24 hours.</div>
      )}
      {rows.length > 0 && (
        <>
          <div className="volume-row volume-head">
            <span>Rune</span>
            <span>Holders</span>
            <span>Price · sats</span>
            <span>24h volume · sats</span>
            <span />
          </div>
          {rows.slice(0, all ? 10 : 3).map((r) => (
            <button
              key={r.id}
              className="volume-row"
              onClick={() => open(r.name, 'offers')}
              title={'View ' + r.name + ' listings'}
            >
              <span className="rank-name">
                <Glyph name={r.name} size={29} />
                <span>{r.name}</span>
              </span>
              <span>{fmt(r.holders)}</span>
              <span>{decimal.format(r.price)}</span>
              <span className="volume-bar">
                <i>
                  <i style={{ width: (100 * r.volume) / rows[0].volume + '%' }} />
                </i>
                {fmt(r.volume)}
              </span>
              <ChevronRight size={15} />
            </button>
          ))}
        </>
      )}
      {rows.length > 3 && (
        <button className="compact-toggle" aria-expanded={all} onClick={() => expand(!all)}>
          {all ? 'Show less' : 'View top ' + rows.length + ' markets'}
          {all ? <ArrowUp size={13} /> : <ArrowDown size={13} />}
        </button>
      )}
    </section>
  )
}

export function Offers({ name, id }: { name: string; id: string }) {
  const { zone, now } = useApp()
  const { data, failed, busy, reload } = useMarket<OrderBook>(name)
  const stale = failed || data?.stale || (!!data && now - data.asOf > 300)
  return (
    <div className="order-book">
      <div className="book-head">
        <span>UniSat · #{id}</span>
        <button className="icon-button" aria-label="Refresh offers" onClick={reload} disabled={busy}>
          <RefreshCw size={15} className={busy ? 'spin' : ''} />
        </button>
      </div>
      {(!data || !data.offers.length) && (
        <div className="order-empty" role="status">
          <Store size={25} />
          <strong>
            {busy && !data
              ? 'Checking listings…'
              : failed
                ? 'Listings unavailable'
                : stale
                  ? 'No listings in the last update'
                  : 'No active listings'}
          </strong>
          <p>
            {failed
              ? 'UniSat could not refresh the order book.'
              : data
                ? 'Check back later or list units you hold on UniSat.'
                : 'Loading offers for ' + name + '.'}
          </p>
          {failed && (
            <button className="button secondary small" onClick={reload}>
              Retry
            </button>
          )}
        </div>
      )}
      {!!data?.offers.length && (
        <>
          <div className="book-summary">
            <div>
              <span>Lowest shown</span>
              <b>
                {decimal.format(data.offers[0].rate)} <small>sats / unit</small>
              </b>
            </div>
            <div>
              <span>Listings</span>
              <b>{fmt(data.count)}</b>
            </div>
          </div>
          <div className="offers" role="table" aria-label="Lowest priced listings">
            <div role="row" className="offer-row">
              <span role="columnheader">Sats / unit</span>
              <span role="columnheader">Units</span>
              <span role="columnheader">Total · sats</span>
            </div>
            {data.offers.map((o, i) => (
              <div key={i} role="row" className="offer-row">
                <span role="cell">{decimal.format(o.rate)}</span>
                <span role="cell">{units(o.amount)}</span>
                <span role="cell">{fmt(o.total)}</span>
              </div>
            ))}
          </div>
        </>
      )}
      {data && (
        <p className={'book-time' + (stale ? ' bad' : '')}>
          {stale ? 'Last available' : 'As of'} {stamp(data.asOf, zone)} {zone}
        </p>
      )}
      <p className="detail-note">
        Offers are for Rune units. Check the Rune ID, price and fees on UniSat before signing.
      </p>
    </div>
  )
}
