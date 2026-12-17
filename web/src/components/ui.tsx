import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Ctx, Screen } from '../App'
import { oddsColour } from '../api'

const ICONS: Record<string, ReactNode> = {
  next: <><path d="M3 7h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4z" /><path d="M14 7v12" /></>,
  games: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  league: <path d="M5 21V12M12 21V4M19 21v-6" />,
  gaffer: <path d="M8 4l4 2 4-2 5 4-3 4-1-1v9H7v-9l-1 1-3-4z" />,
  march: <><path d="M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11z" /><circle cx="12" cy="10" r="2.5" /></>,
  pubs: <><path d="M6 4h10v15a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z" /><path d="M16 8h2a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2" /></>,
  track: <path d="M3 8l4 0 3 10 4-13 3 6h4" />,
}
// Screens not finished yet stay out of the menu.
const HIDDEN = new Set<Screen>(['games', 'league', 'gaffer', 'pubs'])
const MAIN: [Screen, string][] = [['next', 'Next'], ['games', 'Games'], ['league', 'League'], ['gaffer', 'Gaffer']]
const MATCH: [Screen, string][] = [['march', 'March'], ['pubs', 'Pubs'], ['track', 'Track']]

export function Nav({ current, go, match }: { current: Screen; go: (s: Screen) => void; match?: boolean }) {
  const items = (match ? MATCH : MAIN).filter(([s]) => !HIDDEN.has(s))
  return (
    <nav aria-label={match ? 'This match' : 'App'} className="mt-auto flex-none grid bg-nav border-t border-line px-2 pt-1.5 pb-2.5"
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map(([s, label]) => {
        const on = s === current || (s === 'march' && current === 'sub')
        return (
          <button key={s} onClick={() => go(s)} aria-current={on ? 'page' : undefined}
            className="flex flex-col items-center justify-center gap-1 min-h-[52px] text-xs font-semibold bg-transparent border-0"
            style={{ color: on ? '#C6F432' : '#A7B3CA' }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[s]}</svg>
            <span>{label}</span>
          </button>
        )
      })}
    </nav>
  )
}

export function Footer({ stats, demo }: { stats: Ctx['stats']; demo?: boolean }) {
  return (
    <div className="px-5 pb-2 text-[11px] text-muted flex justify-between gap-2 font-num">
      <span>{stats ? `${Number(stats.rows).toLocaleString('en-GB')} rows · ${stats.last_ms} ms` : 'ClickHouse…'}</span>
      {demo && <span className="font-body">Demo data for travel times and prices.</span>}
    </div>
  )
}

export function BackHeader({ title, sub, right, onBack, label }: { title: string; sub: string; right?: ReactNode; onBack: () => void; label: string }) {
  return (
    <header className="relative z-[2] flex-none flex justify-between items-center gap-3 px-5 pt-5 pb-3">
      <button onClick={onBack} aria-label={label} className="flex-none w-11 h-11 rounded-xl bg-chip border-0 flex items-center justify-center text-ink">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
      </button>
      <div className="flex-1">
        <h1 className="m-0 font-head text-[22px] leading-tight">{title}</h1>
        <div className="text-[13px] text-[#A7B3CA] mt-0.5">{sub}</div>
      </div>
      {right}
    </header>
  )
}

/** Counts from the old value to the new one. */
export function useAnimatedNumber(target: number, ms = 900) {
  const [n, setN] = useState(target)
  const from = useRef(target)
  useEffect(() => {
    const start = performance.now(), a = from.current
    let raf = 0
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / ms), e = 1 - Math.pow(1 - k, 3)
      const v = Math.round(a + (target - a) * e); setN(v); from.current = v
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return n
}

export function Odds({ pct, size, colour = true }: { pct: number; size: number; colour?: boolean }) {
  const n = useAnimatedNumber(pct)
  return <span className="font-num font-bold leading-none" style={{ fontSize: size, color: colour ? oddsColour(n) : undefined, transition: 'color .4s' }}>{n}%</span>
}

export function ErrorLine({ error }: { error: string | null }) {
  return error ? <div role="alert" className="mx-5 mb-2 rounded-xl bg-[#3A1620] text-red text-sm font-semibold px-3 py-2">{error}</div> : null
}
