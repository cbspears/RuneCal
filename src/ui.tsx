import { useEffect, useRef, useState, type ReactNode, type CSSProperties, type ComponentProps } from 'react'
import { ArrowUpRight, Check, ChevronDown, ChevronLeft, ChevronRight, Copy, Star, X } from 'lucide-react'
import { useApp } from './model'
import { copy, fmt } from './utils'
import { canonical } from '../shared/types'

export function Mark() {
  return (
    <svg width="33" height="35" viewBox="0 0 34 36" fill="none" aria-hidden="true">
      <path d="M2 8 17 0 32 8v19l-15 9L2 27Z" fill="currentColor" />
      <path d="M12 9v18M12 16l11-7M12 22l11-7" stroke="white" strokeWidth="3.2" strokeLinecap="square" />
    </svg>
  )
}

const palettes = [
  ['#ffe0c4', '#b2490b', '#ff812d'],
  ['#e5ddff', '#5841aa', '#9684e9'],
  ['#d5f4e8', '#097f62', '#38b998'],
  ['#dceaff', '#2967b4', '#6998eb'],
  ['#ffe0e6', '#ab405d', '#f4798e'],
  ['#fcf0bf', '#996718', '#ebb228'],
  ['#def0f6', '#246d8a', '#52b1c6'],
  ['#f2dfef', '#8d488f', '#c17abc'],
]

// Compact, deterministic visual IDs. They do not claim to be token logos.
export function Glyph({ name, size = 32 }: { name: string; size?: number }) {
  let seed = 11711
  for (const letter of canonical(name)) seed = Math.imul(seed ^ letter.charCodeAt(0), 16777619) >>> 0
  const colors = palettes[(seed >>> 4) % palettes.length]
  let primary = '',
    secondary = ''
  for (let y = 0; y < 7; y++) {
    for (let x = 0; x < 4; x++) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      const val = seed >>> 28
      if (val < 6 && !(x === 3 && y === 3)) continue
      let d = 'M' + x + ' ' + y + 'h1v1h-1Z'
      if (x < 3) d += 'M' + (6 - x) + ' ' + y + 'h1v1h-1Z'
      if (val > 11) secondary += d
      else primary += d
    }
  }
  return (
    <span
      className="glyph"
      style={{ '--size': size + 'px', background: colors[0] } as CSSProperties}
      aria-hidden="true"
    >
      <svg viewBox="-2 -2 11 11" shapeRendering="crispEdges">
        <path fill={colors[1]} d={primary} />
        <path fill={colors[2]} d={secondary} />
      </svg>
    </span>
  )
}

export function SaveStar({ name, label = false }: { name: string; label?: boolean }) {
  const { saved, toggle } = useApp()
  const isSaved = saved.includes(canonical(name))
  const title = isSaved ? 'Remove ' + name + ' from watchlist' : 'Watch ' + name
  return (
    <button
      className={(label ? 'button secondary ' : 'icon-button ') + 'save' + (isSaved ? ' is-saved' : '')}
      title={title}
      aria-label={isSaved && label ? 'Watching ' + name + ' · Remove from watchlist' : title}
      aria-pressed={isSaved}
      onClick={() => toggle(name)}
    >
      <Star size={17} fill={isSaved ? 'currentColor' : 'none'} />
      {label && (isSaved ? 'Watching' : 'Watch')}
    </button>
  )
}

export function CopyButton({ value, what, label }: { value: string; what: string; label?: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      className={label ? 'button secondary' : 'icon-button'}
      title={'Copy ' + what}
      aria-label={'Copy ' + what}
      onClick={async () => {
        if (await copy(value)) {
          setDone(true)
          window.setTimeout(() => setDone(false), 1800)
        }
      }}
    >
      {done ? <Check size={16} /> : <Copy size={16} />}
      {label && (done ? 'Copied' : label)}
    </button>
  )
}

export function Out({ children, ...props }: ComponentProps<'a'>) {
  return (
    <a {...props} target="_blank" rel="noopener noreferrer">
      {children}
      <ArrowUpRight size={14} aria-hidden="true" />
    </a>
  )
}

export function Dialog({
  children,
  title,
  className = '',
}: {
  children: ReactNode
  title: string
  className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const { close } = useApp()
  useEffect(() => {
    const d = ref.current!
    const focused = document.activeElement as HTMLElement | null
    d.showModal()
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const input = d.querySelector('input')
    if (input?.type === 'search') input.focus()
    return () => {
      document.body.style.overflow = prev
      d.close()
      focused?.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={'dialog ' + className}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialog-inside">
        <button className="icon-button dismiss" aria-label="Close" onClick={close}>
          <X size={18} />
        </button>
        {children}
      </div>
    </dialog>
  )
}

export function Pick<T extends string>({
  label,
  value,
  options,
  onChange,
  className = '',
}: {
  label: string
  value: T
  options: readonly T[]
  onChange: (s: T) => void
  className?: string
}) {
  return (
    <label className={'pick ' + className}>
      <span>{value}</span>
      <ChevronDown size={14} />
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((opt) => (
          <option value={opt} key={opt}>
            {opt}
          </option>
        ))}
      </select>
    </label>
  )
}

export function Pager({
  start,
  limit,
  total,
  setStart,
  unit,
}: {
  start: number
  limit: number
  total: number
  setStart: (n: number) => void
  unit: string
}) {
  if (!total || total <= limit) return null
  return (
    <div className="pager">
      <span>
        {fmt(start + 1)}–{fmt(Math.min(start + limit, total))} of {fmt(total)} {unit}
      </span>
      <div className="row gap6">
        <button
          disabled={start <= 0}
          className="button secondary small"
          onClick={() => setStart(Math.max(0, start - limit))}
        >
          <ChevronLeft size={15} />
          Previous
        </button>
        <button
          disabled={start + limit >= total}
          className="button secondary small"
          onClick={() => setStart(start + limit)}
        >
          Next
          <ChevronRight size={15} />
        </button>
      </div>
    </div>
  )
}

export function Empty({
  icon,
  title,
  children,
  action,
}: {
  icon?: ReactNode
  title: string
  children: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="empty">
      {icon}
      <h2>{title}</h2>
      <p>{children}</p>
      {action}
    </div>
  )
}

// One full-size slider gives the entire chart a continuous hit area, including
// the gaps between bars. A drag previews intervals. Release selects one.
export function TimePlot({
  label,
  values,
  selected,
  hovered,
  hover,
  select,
  children,
}: {
  label: string
  values: string[]
  selected: number
  hovered: number | null
  hover: (value: number | null) => void
  select: (value: number) => void
  children: ReactNode
}) {
  const down = useRef<number | null>(null)
  const hide = useRef<number>(0)
  const max = values.length - 1
  const clamp = (n: number) => Math.max(0, Math.min(n, max))
  const position = clamp(hovered ?? selected)
  const at = (e: { currentTarget: HTMLDivElement; clientX: number }) => {
    const { left, width } = e.currentTarget.getBoundingClientRect()
    return clamp(Math.floor(((e.clientX - left) / width) * values.length))
  }
  useEffect(() => () => window.clearTimeout(hide.current), [])
  return (
    <div
      className="plot-area"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-orientation="horizontal"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={position}
      aria-valuetext={values[position]}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return
        window.clearTimeout(hide.current)
        down.current = e.pointerId
        e.currentTarget.setPointerCapture(e.pointerId)
        hover(at(e))
      }}
      onPointerMove={(e) => {
        if (e.isPrimary && (e.pointerType === 'mouse' || down.current === e.pointerId)) hover(at(e))
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse' && down.current === null) hover(null)
      }}
      onPointerUp={(e) => {
        if (down.current !== e.pointerId) return
        down.current = null
        const point = at(e)
        hover(point)
        select(point)
        if (e.pointerType !== 'mouse') hide.current = window.setTimeout(() => hover(null), 1700)
      }}
      onPointerCancel={() => {
        down.current = null
        hover(null)
      }}
      onFocus={(e) => {
        if (e.target.matches(':focus-visible')) hover(position)
      }}
      onBlur={() => hover(null)}
      onKeyDown={(e) => {
        const positions: Record<string, number> = {
          ArrowLeft: position - 1,
          ArrowDown: position - 1,
          ArrowRight: position + 1,
          ArrowUp: position + 1,
          Home: 0,
          End: max,
          PageUp: position + 4,
          PageDown: position - 4,
          Enter: position,
          ' ': position,
        }
        if (!Object.hasOwn(positions, e.key)) return
        e.preventDefault()
        const point = clamp(positions[e.key])
        if (point === position && !['Enter', ' ', 'Home', 'End'].includes(e.key)) return
        window.clearTimeout(hide.current)
        hover(point)
        select(point)
      }}
    >
      {children}
    </div>
  )
}
