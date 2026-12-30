import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  BookOpen,
  Box,
  CircleHelp,
  CalendarDays,
  ChartNoAxesColumn,
  Clock3,
  Grid2X2,
  Moon,
  Layers3,
  Sparkles,
  Radio,
  Search,
  Star,
  Store,
  Sun,
  Zap,
} from 'lucide-react'
import { TickerMap } from './Map'
import { Calendar } from './Calendar'
import { EtchingGuide } from './EtchingGuide'
import { Eras } from './Eras'
import { Picks } from './Picks'
import { Etches, Market, Watchlist } from './Explore'
import { Overlays } from './Overlays'
import { pagePath, pages, Provider, useApp } from './model'
import { Mark, Out } from './ui'
import { blockUrl, duration, fmt, stamp, storeLocal } from './utils'
import { heightOf } from '../shared/types'
import { namesAt } from '../shared/runes'
import { nowSeconds } from '../shared/feed'
import './styles.css'
import './discovery.css'
import './learn.css'

function Header() {
  const { page, saved, show } = useApp()
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme !== 'light')
  const icons = {
    Calendar: CalendarDays,
    Eras: Layers3,
    Picks: Sparkles,
    Map: Grid2X2,
    Etches: ChartNoAxesColumn,
    Market: Store,
    Watchlist: Star,
  }
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#111213' : '#fafaf8')
  }, [dark])
  return (
    <header className="top">
      <div className="wrap head-inner">
        <a href={pagePath('Calendar')} className="brand">
          <Mark />
          RuneCal
        </a>
        <nav id="navigation" className="nav" aria-label="Main">
          {pages.map((p) => (
            <a key={p} href={pagePath(p)} aria-current={page === p ? 'page' : undefined}>
              {React.createElement(icons[p], { size: 17, className: p.toLowerCase() })} {p}
              {p === 'Watchlist' && saved.length > 0 && <em>{saved.length}</em>}
            </a>
          ))}
        </nav>
        <div className="tools">
          <button className="find" aria-label="Search tickers" onClick={() => show('search')}>
            <Search size={17} />
            <span>Search tickers</span>
            <kbd>/</kbd>
          </button>
          <button
            className="icon-button help-button"
            aria-label="How RuneCal works"
            title="How RuneCal works"
            onClick={() => show('about')}
          >
            <CircleHelp size={19} />
          </button>
          <button
            className="icon-button"
            onClick={() => {
              storeLocal('theme-choice', dark ? 'light' : 'dark')
              setDark(!dark)
            }}
            aria-label={dark ? 'Light mode' : 'Dark mode'}
            title={dark ? 'Light mode' : 'Dark mode'}
          >
            {dark ? <Sun size={19} /> : <Moon size={18} />}
          </button>
        </div>
      </div>
    </header>
  )
}

function BlockAge({ time }: { time: number }) {
  const [now, setNow] = useState(nowSeconds)
  useEffect(() => {
    const handle = window.setInterval(() => setNow(nowSeconds()), 1000)
    return () => window.clearInterval(handle)
  }, [])
  return <span>{now > time ? duration(now - time) + ' ago' : 'Just mined'}</span>
}

function Hero() {
  const { chain, online, catchingUp, show, jump, zone, error } = useApp()
  const height = heightOf(chain)
  const next = namesAt(height + 1)
  return (
    <section className="hero" aria-labelledby="calendar-title">
      <div className="scene" aria-hidden="true" />
      <div className="hero-copy">
        <div className="hero-kicker">
          <button onClick={() => show('network')} className="eyebrow chain-status">
            <span className={'beacon' + (online ? '' : ' waiting')} />
            {online ? 'Bitcoin mainnet' : error ? 'Cached snapshot' : 'Syncing Bitcoin'}
            {online && catchingUp && <span className="catch-up"> · indexing</span>}
          </button>
          <a href={pagePath('Etching')} className="learn-etching">
            <BookOpen size={14} />
            How to etch
          </a>
        </div>
        <h1 id="calendar-title">Rune Calendar</h1>
        <div className="metrics">
          <div>
            <span>
              <Box size={14} />
              Latest block
            </span>
            <Out href={blockUrl(height)}>{fmt(height)}</Out>
          </div>
          <div>
            <span>
              <Clock3 size={14} />
              {online ? 'Block age' : 'Last checked'}
            </span>
            <strong>
              {online ? <BlockAge time={chain.times.at(-1)!} /> : stamp(chain.checked, zone).split(',')[0]}
            </strong>
          </div>
          {next.length > 0 && (
            <div>
              <span>
                <Zap size={14} />
                Next unlock
              </span>
              <button onClick={() => jump(height + 1)} title={'Jump to block ' + fmt(height + 1)}>
                {next[0]}
                {next.length > 1 && (
                  <>
                    <ArrowRight size={14} />
                    {next.at(-1)}
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function App() {
  const { page, show, online, error, chain, zone, catchingUp } = useApp()
  const stale = error || !online || catchingUp
  const [waiting, setWaiting] = useState(false)
  useEffect(() => {
    if (!catchingUp) {
      setWaiting(false)
      return
    }
    const timer = window.setTimeout(() => setWaiting(true), 15000)
    return () => window.clearTimeout(timer)
  }, [catchingUp])
  return (
    <>
      <a
        href="#main"
        className="skip"
        onClick={(event) => {
          event.preventDefault()
          const main = document.getElementById('main')
          main?.focus({ preventScroll: true })
          main?.scrollIntoView()
        }}
      >
        Skip to content
      </a>
      <Header />
      <main id="main" className="wrap" tabIndex={-1}>
        {page === 'Calendar' && <Hero />}
        {(error || (catchingUp && waiting)) && (
          <button className="sync-warning" onClick={() => show('network')}>
            <Radio size={16} />
            {!online
              ? 'Showing saved data as of ' + stamp(chain.checked, zone) + ' ' + zone
              : 'Etches verified through block ' + fmt(chain.indexed) + '. Updating the Rune index…'}
            <span>Data status</span>
          </button>
        )}
        {page === 'Calendar' && <Calendar />}
        {page === 'Etching' && <EtchingGuide />}
        {page === 'Picks' && <Picks />}
        {page === 'Eras' && <Eras />}
        {page === 'Map' && <TickerMap />}
        {page === 'Etches' && <Etches />}
        {page === 'Market' && <Market />}
        {page === 'Watchlist' && <Watchlist />}
      </main>
      <footer className="wrap foot">
        <div>
          <span className="mini-brand">
            <Mark />
            RuneCal
          </span>
          <button onClick={() => show('network')}>
            <span className={'beacon' + (stale ? ' waiting' : '')} />
            {stale ? 'Data status' : 'Mainnet live'} · {fmt(heightOf(chain))}
          </button>
        </div>
        <div>
          <button onClick={() => show('about')}>How it works</button>
          <a href={pagePath('Etching')}>Etching guide</a>
          <button onClick={() => show('network')}>Data sources</button>
        </div>
      </footer>
      <Overlays />
    </>
  )
}
createRoot(document.getElementById('root')!).render(
  <Provider>
    <App />
  </Provider>,
)
