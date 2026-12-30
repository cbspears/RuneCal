import { useEffect, useId, useLayoutEffect, useRef, useState, type ComponentProps } from 'react'
import { btcQuote, usdValue, type Quote } from '../shared/prices'
import type { Etch } from '../shared/types'
import { Out } from './ui'
import { fmt, stamp, txUrl } from './utils'

function useQuote(time?: number) {
  const [quote, setQuote] = useState<Quote | null>()
  useEffect(() => {
    let active = true
    function update() {
      void btcQuote(time).then((q) => {
        if (active) setQuote(q)
      })
    }
    update()
    const timer = time === undefined ? window.setInterval(update, 90_000) : undefined
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [time])
  return quote
}

function estimate(sats: number, rate: number) {
  const amount = usdValue(sats, rate)
  return amount.startsWith('<') ? amount : '≈ ' + amount
}

export function CurrentFee({ sats }: { sats: number }) {
  const rate = useQuote()
  return rate ? <span>{estimate(sats, rate.USD)} today</span> : null
}

function QuoteRow({ sats, time }: { sats: number; time?: number }) {
  const quote = useQuote(time)
  return (
    <span className="quote-entry">
      <span>
        {time ? 'When etched' : 'Today'}
        <strong>{quote ? estimate(sats, quote.USD) : quote === null ? 'Unavailable' : '…'}</strong>
      </span>
      {quote && <small>{time ? stamp(quote.time, 'UTC') + ' UTC' : '$' + fmt(quote.USD) + ' per BTC'}</small>}
    </span>
  )
}

type PriceProps = ComponentProps<'button'> & { sats?: number; time?: number }

// A pinned quote and a second row's hover must never cover each other.
let dismissActive: (() => void) | undefined

// Native top-layer popovers escape both clipped leaderboard rows and the
// scrolling ticker dialog. Mouse, touch and keyboard share the same content.
export function FeeButton({ sats, time, onClick, children, ...props }: PriceProps) {
  const trigger = useRef<HTMLButtonElement>(null)
  const tip = useRef<HTMLSpanElement>(null)
  const timer = useRef(0)
  const [visible, setVisible] = useState(false)
  const pinned = useRef(false)
  const id = useId()
  function close() {
    window.clearTimeout(timer.current)
    pinned.current = false
    setVisible(false)
  }
  function leave() {
    window.clearTimeout(timer.current)
    if (!pinned.current) timer.current = window.setTimeout(close, 140)
  }
  useEffect(() => () => window.clearTimeout(timer.current), [])
  useLayoutEffect(() => {
    const bubble = tip.current
    const anchor = trigger.current
    if (!visible || !bubble || !anchor) return
    dismissActive?.()
    dismissActive = close
    bubble.showPopover?.()
    const position = () => {
      const rect = anchor.getBoundingClientRect()
      const { offsetHeight: height, offsetWidth: width } = bubble
      const left = Math.max(10, Math.min(innerWidth - width - 10, rect.right - width))
      const top = rect.top >= height + 18 ? rect.top - height - 6 : rect.bottom + 6
      bubble.style.left = left + 'px'
      bubble.style.top = Math.max(8, Math.min(top, innerHeight - height - 8)) + 'px'
    }
    position()
    const observer = new ResizeObserver(position)
    observer.observe(bubble)
    const outside = (event: Event) => {
      if (!anchor.contains(event.target as Node) && !bubble.contains(event.target as Node)) close()
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        close()
      }
    }
    document.addEventListener('keydown', escape, true)
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      if (dismissActive === close) dismissActive = undefined
      observer.disconnect()
      document.removeEventListener('keydown', escape, true)
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [visible])
  if (sats === undefined)
    return (
      <button {...props} onClick={onClick}>
        {children}
      </button>
    )
  return (
    <>
      <button
        {...props}
        ref={trigger}
        aria-describedby={visible ? id : undefined}
        onPointerEnter={(event) => {
          if (event.pointerType !== 'mouse') return
          window.clearTimeout(timer.current)
          timer.current = window.setTimeout(() => setVisible(true), 90)
        }}
        onPointerLeave={leave}
        onFocus={(event) => {
          if (event.currentTarget.matches(':focus-visible')) setVisible(true)
        }}
        onBlur={close}
        onClick={(event) => {
          window.clearTimeout(timer.current)
          if (onClick || pinned.current) {
            close()
            onClick?.(event)
          } else {
            pinned.current = true
            setVisible(true)
          }
        }}
      >
        {children}
      </button>
      {visible && (
        <span
          ref={tip}
          popover="manual"
          id={id}
          className="usd-tip"
          role="tooltip"
          aria-live="polite"
          onPointerEnter={() => window.clearTimeout(timer.current)}
          onPointerLeave={leave}
        >
          {time !== undefined && <QuoteRow key={time} sats={sats} time={time} />}
          <QuoteRow sats={sats} />
          <small>{time ? 'Hourly USD estimate' : 'USD estimate'} · mempool.space</small>
        </span>
      )}
    </>
  )
}

export function EtchFee({ etch }: { etch: Etch }) {
  const title = 'View the ' + etch.name + ' transaction'
  if (etch.fee === null)
    return (
      <Out className="fee" href={txUrl(etch.tx)} aria-label={title}>
        View tx
      </Out>
    )
  return (
    <span className="fee">
      <FeeButton
        className="fee-amount"
        sats={etch.fee}
        time={etch.time}
        aria-label={fmt(etch.fee) + ' sats · Show USD for ' + etch.name}
      >
        <b>{fmt(etch.fee)}</b> sats
      </FeeButton>
      <Out className="fee-tx" href={txUrl(etch.tx)} aria-label={title} title={title} />
    </span>
  )
}
