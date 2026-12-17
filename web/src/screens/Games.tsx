import { useEffect, useState } from 'react'
import type { Ctx } from '../App'
import { get, type Games } from '../api'
import { Footer, Nav } from '../components/ui'

const on = { border: '1px solid #C6F432', background: '#C6F432', color: '#0A0F1C' }
const off = { border: '1px solid #3A4A6A', background: 'transparent', color: '#E8EDF7' }
const d = (s: string) => new Date(s + 'T12:00:00')

export function GamesScreen({ view, go, stats }: Ctx) {
  const [g, setG] = useState<Games | null>(null)
  const [past, setPast] = useState(false)
  const [all, setAll] = useState(false)
  useEffect(() => { get<Games>('/api/games').then(setG).catch(() => {}) }, [])
  const been = g ? (all ? g.been : g.been.slice(0, 5)) : []

  return (
    <>
      <header className="flex-none px-5 pt-5 pb-3.5"><h1 className="m-0 font-head text-[28px] leading-[1.1]">Your games</h1></header>
      <main className="flex-1 min-h-0 overflow-y-auto px-5 pb-4 flex flex-col gap-3.5">
        <div className="flex gap-2" role="group" aria-label="Which games">
          {([['Upcoming', false], ['Been to', true]] as const).map(([label, v]) => (
            <button key={label} onClick={() => setPast(v)} aria-pressed={past === v} className="flex-1 min-h-[46px] rounded-xl text-[15px] font-semibold" style={past === v ? on : off}>{label}</button>
          ))}
        </div>
        {!past && <section aria-label="Upcoming games" className="flex flex-col gap-2.5">
          {g?.upcoming.map((u, i) => {
            const tonight = i === 0
            return (
              <button key={u.day} onClick={() => tonight && go('next')} className="flex items-stretch rounded-2xl min-h-[84px] text-left p-0 border-0"
                style={tonight ? { background: '#F4F7FC', color: '#0A0F1C' } : { background: '#121A2B', color: '#E8EDF7', cursor: 'default' }}>
                <div className="flex-none w-[70px] flex flex-col items-center justify-center border-r-2 border-dashed" style={{ borderColor: tonight ? '#A9B5CB' : '#3A4A6A' }}>
                  <span className="font-num text-2xl font-bold leading-none">{String(d(u.day).getDate()).padStart(2, '0')}</span>
                  <span className="text-xs font-semibold mt-1" style={{ color: tonight ? '#3A4660' : '#B8C3D9' }}>{tonight ? 'Tonight' : d(u.day).toLocaleDateString('en-GB', { month: 'short' })}</span>
                </div>
                <div className="flex-1 min-w-0 px-3.5 py-3 flex flex-col justify-center">
                  <div className="flex justify-between items-baseline gap-2"><span className="text-base font-bold">{u.opponent}</span><span className="text-xs font-semibold" style={{ color: tonight ? '#3A4660' : '#B8C3D9' }}>{u.home ? 'Home' : 'Away'}</span></div>
                  <div className="text-[13px] mt-0.5" style={{ color: tonight ? '#3A4660' : '#B8C3D9' }}>{tonight && view ? `${view.forecast.chance_pct}% if you leave by 18:35` : u.note}</div>
                </div>
              </button>
            )
          })}
        </section>}
        {past && g && <section aria-label="Games you have been to" className="flex flex-col gap-2.5">
          <div className="grid grid-cols-3 gap-2.5">
            {[[String(g.totals.games), `games, ${g.been.filter(b => !b.home).length} away`], [g.totals.miles.toLocaleString('en-GB'), 'miles'], [`${g.totals.in_time}/${g.totals.games}`, 'seated in time']].map(([a, b]) => (
              <div key={b} className="bg-card border border-line rounded-2xl px-3 py-3"><div className="font-num text-[22px] font-bold">{a}</div><div className="text-xs text-soft mt-0.5">{b}</div></div>
            ))}
          </div>
          {been.map(b => (
            <div key={b.match_id} className="bg-card border border-line rounded-2xl px-4 py-3">
              <div className="flex justify-between text-base font-bold"><span>{b.opponent} {b.home ? '' : '(A)'}</span><span className="font-num">{b.gf}–{b.ga}</span></div>
              <div className="flex justify-between text-[13px] text-soft mt-0.5">
                <span style={{ color: b.in_time ? undefined : '#FF6B6B' }}>{!b.in_time ? 'Missed kick-off' : b.low_chance >= 80 ? 'Never in doubt' : `Back from ${b.low_chance}%`}</span>
                <span>{d(b.day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
              </div>
            </div>
          ))}
          {!all && g.been.length > 5 && <button onClick={() => setAll(true)} className="min-h-[46px] rounded-xl bg-transparent border border-line text-ink text-sm font-semibold">Show all {g.been.length}</button>}
        </section>}
      </main>
      <Footer stats={stats} />
      <Nav current="games" go={go} />
    </>
  )
}
