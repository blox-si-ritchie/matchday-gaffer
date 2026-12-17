import { useEffect, useState } from 'react'
import type { Ctx } from '../App'
import { get, type League } from '../api'
import { Footer, Nav } from '../components/ui'

type Row = League['mates'][number]
const TABS: { label: string; how: string; v: (r: Row) => number; show: (r: Row) => string; asc?: boolean }[] = [
  { label: 'Best comeback', how: 'The biggest swing in your odds of making kick-off, in one journey.', v: r => r.comeback, show: r => `+${r.comeback}` },
  { label: 'Furthest travelled', how: 'Miles covered for the club this season, home and away.', v: r => r.miles, show: r => `${r.miles.toLocaleString('en-GB')} mi` },
  { label: 'Finest cut', how: 'In your seat closest to kick-off, without missing it.', v: r => r.finest_min, show: r => `${r.finest_min} min`, asc: true },
  { label: 'On time', how: 'Matches this season in your seat before kick-off.', v: r => r.on_time, show: r => `${r.on_time}/${r.games}` },
]
const on = { border: '1px solid #C6F432', background: '#C6F432', color: '#0A0F1C' }
const off = { border: '1px solid #3A4A6A', background: 'transparent', color: '#E8EDF7' }

export function LeagueScreen({ go, stats }: Ctx) {
  const [l, setL] = useState<League | null>(null)
  const [t, setT] = useState(0)
  useEffect(() => { get<League>('/api/league').then(setL).catch(() => {}) }, [])
  const tab = TABS[t]
  const rows = l ? [...l.mates].sort((a, b) => tab.asc ? tab.v(a) - tab.v(b) : tab.v(b) - tab.v(a)) : []
  const mine = l?.stands.find(s => s.stand === 'Putney End')
  const rival = l?.stands.filter(s => s.stand !== 'Putney End').sort((a, b) => b.on_time_pct - a.on_time_pct)[0]

  return (
    <>
      <header className="flex-none px-5 pt-5 pb-3.5">
        <h1 className="m-0 font-head text-[22px] leading-tight">The Back Row</h1>
        <div className="text-[13px] text-[#A7B3CA] mt-0.5">You, Priya, Tom, Dev and Jess · 2026/27</div>
      </header>
      <main className="flex-1 min-h-0 overflow-y-auto px-5 pb-4 flex flex-col gap-3.5">
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Choose a challenge">
          {TABS.map((x, k) => <button key={x.label} onClick={() => setT(k)} aria-pressed={k === t} className="min-h-[46px] rounded-xl text-sm font-semibold" style={k === t ? on : off}>{x.label}</button>)}
        </div>
        <div className="text-sm leading-[1.45] text-soft min-h-[42px]">{tab.how}</div>
        <section className="flex flex-col">
          {rows.map((r, i) => (
            <div key={r.name} className="fade-up flex items-center gap-3.5 min-h-[62px] px-3.5 rounded-[14px]"
              style={r.name === 'You' ? { background: '#1B2A12', border: '1px solid #C6F432' } : {}}>
              <span className="w-5 font-num font-bold text-lg">{i + 1}</span>
              <div className="flex-1 min-w-0"><div className="text-base font-bold">{r.name}</div><div className="text-[13px] text-soft">{r.games} games</div></div>
              <span className="font-num font-bold text-xl whitespace-nowrap">{tab.show(r)}</span>
            </div>
          ))}
        </section>
        {mine && rival && <section className="bg-card border border-line rounded-2xl px-[18px] py-3.5 mt-auto">
          <div className="flex justify-between items-baseline gap-2"><h2 className="m-0 font-head text-[17px]">Stand against stand</h2><span className="text-[13px] text-soft">seated by kick-off</span></div>
          <div className="grid grid-cols-2 gap-3 mt-2.5">
            <div><div className="font-num text-[26px] font-bold text-lime">{mine.on_time_pct}%</div><div className="text-[13px]">Putney End, yours</div></div>
            <div><div className="font-num text-[26px] font-bold">{rival.on_time_pct}%</div><div className="text-[13px]">{rival.stand}</div></div>
          </div>
        </section>}
        <div className="text-xs leading-[1.45] text-[#A7B3CA]">No prizes for speeding or for pints. Just for getting there.</div>
      </main>
      <Footer stats={stats} />
      <Nav current="league" go={go} />
    </>
  )
}
