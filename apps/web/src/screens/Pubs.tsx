import { useEffect, useState } from 'react'
import type { Ctx } from '../App'
import { get, type Pub } from '../api'
import { BackHeader, Footer, Nav } from '../components/ui'

const on = { border: '1px solid #E8EDF7', background: '#E8EDF7', color: '#0A0F1C' }
const off = { border: '1px solid #3A4A6A', background: 'transparent', color: '#E8EDF7' }

export function PubsScreen({ view, go, stats }: Ctx) {
  const [pubs, setPubs] = useState<Pub[] | null>(null)
  const [i, setI] = useState(0)
  const minute = view?.minute
  useEffect(() => { if (minute != null) get<Pub[]>(`/api/pubs?minute=${minute}`).then(setPubs).catch(() => {}) }, [minute])
  const p = pubs?.[i]
  const home = p ? Math.round(p.fans * p.home_pct / 100) : 0

  return (
    <>
      <BackHeader title="Where’s your lot?" sub={`Fulham v Visitors · pubs at ${view?.now ?? ''}`} onBack={() => go('next')} label="Leave this match, back to your next match" />
      <main className="flex-1 min-h-0 overflow-y-auto px-5 pb-4 flex flex-col gap-3.5">
        <div className="flex gap-2" role="group" aria-label="Which pub">
          {pubs?.map((x, k) => <button key={x.pub} onClick={() => setI(k)} aria-pressed={k === i} className="flex-1 min-h-[44px] rounded-xl text-sm font-semibold" style={k === i ? on : off}>{x.pub}</button>)}
        </div>
        {p && <section className="bg-card border border-line rounded-2xl p-[18px] fade-up" key={p.pub}>
          <div className="flex justify-between items-baseline gap-2.5">
            <h2 className="m-0 font-head text-[26px] leading-[1.1]">{p.pub}</h2>
            <span className="text-[13px] font-semibold text-[#FFD08A] whitespace-nowrap">{p.home_pct >= 80 ? 'Home pub' : p.home_pct >= 40 ? 'Mixed' : 'Away pub'}</span>
          </div>
          <div className="flex h-3.5 rounded-[7px] overflow-hidden mt-4 bg-[#6EA8FF]">
            <div className="bg-[#F4F7FC] border-r-[3px] border-card transition-[width] duration-400" style={{ width: `${p.home_pct}%` }} />
          </div>
          <div className="flex justify-between mt-2 text-[13px] font-semibold"><span>{home} Fulham</span><span className="text-[#A9CBFF]">{p.fans - home} Visitors</span></div>
          <div className="grid grid-cols-2 gap-2.5 mt-[18px]">
            <div><div className="font-num text-2xl font-bold">{p.fans}</div><div className="text-xs text-soft mt-0.5">fans in there</div></div>
            <div><div className="font-num text-2xl font-bold">{p.wait_min} min</div><div className="text-xs text-soft mt-0.5">wait at the bar</div></div>
          </div>
        </section>}
        {pubs && pubs.every(x => x.fans === 0) && <div className="text-sm text-soft">Nobody’s in yet. The pubs fill up from about 18:45.</div>}
        <div className="text-xs text-[#A7B3CA] leading-[1.45] mt-auto">From fans who choose to share. You see crowds, never strangers’ names.</div>
      </main>
      <Footer stats={stats} />
      <Nav current="pubs" go={go} match />
    </>
  )
}
