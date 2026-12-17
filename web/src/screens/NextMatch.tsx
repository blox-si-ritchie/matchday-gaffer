import { useEffect, useState } from 'react'
import type { Ctx } from '../App'
import { get, type Games } from '../api'
import { ErrorLine, Footer, Nav, useAnimatedNumber } from '../components/ui'

const fmtDay = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

export function NextMatch({ view, busy, error, go, send, stats }: Ctx) {
  const [games, setGames] = useState<Games | null>(null)
  useEffect(() => { get<Games>('/api/games').then(setGames).catch(() => {}) }, [])
  const pct = useAnimatedNumber(view?.forecast.chance_pct ?? 0)
  const after = games?.upcoming[1]

  const start = async () => {
    // A fresh journey every time the march starts, so the demo always begins at the front door.
    const v = await send('reset')
    if (v) go('march')
  }

  return (
    <>
      <header className="flex-none flex items-center gap-3 px-5 pt-5 pb-4">
        <div className="w-[42px] h-[42px] rounded-xl bg-lime flex items-center justify-center">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0A0F1C" strokeWidth="2.2" strokeLinejoin="round" aria-hidden="true"><path d="M8 4l4 2 4-2 5 4-3 4-1-1v9H7v-9l-1 1-3-4z" /></svg>
        </div>
        <div className="flex-1 font-head text-xl font-bold">Matchday Gaffer</div>
        <div className="font-num font-bold text-lg text-soft">{view?.now ?? '--:--'}</div>
      </header>
      <main className="flex-1 min-h-0 px-5 pb-4 flex flex-col justify-between gap-3.5">
        <section aria-label="Your next match" className="bg-[#F4F7FC] text-bg rounded-3xl">
          <div className="px-6 pt-6 pb-5">
            <div className="text-[15px] font-semibold text-[#3A4660]">Tonight, 20:00 · Craven Cottage</div>
            <h1 className="mt-1.5 mb-0 font-head text-[32px] leading-[1.1]">Fulham v Visitors</h1>
            <div className="font-num text-[124px] font-bold leading-none tracking-[-8px] mt-[22px] mb-2.5 -ml-1">{view ? `${pct}%` : '…'}</div>
            <div className="font-head text-[22px] font-bold leading-tight">to make kick-off, if you leave by {view?.now ?? '…'}</div>
          </div>
          <div className="flex items-center" aria-hidden="true">
            <div className="w-[13px] h-[26px] rounded-r-[13px] bg-bg" /><div className="flex-1 border-t-2 border-dashed border-[#A9B5CB] mx-2" /><div className="w-[13px] h-[26px] rounded-l-[13px] bg-bg" />
          </div>
          <div className="grid gap-2.5 px-6 pt-3.5 pb-[22px]" style={{ gridTemplateColumns: '1.5fr 1fr 1fr 1.2fr' }}>
            {[['Stand', 'Putney End'], ['Row', 'F'], ['Seat', '112'], ['Turnstile', '14–15']].map(([k, v]) => (
              <div key={k}><div className="text-xs text-[#4A5770]">{k}</div><div className="text-base font-bold mt-0.5">{v}</div></div>
            ))}
          </div>
        </section>
        <div className="text-[15px] leading-[1.45] min-h-[44px]">
          <strong className="text-lime">Gaffer:</strong> {view?.reply || (busy ? 'Gaffer’s looking at the bench…' : '')}
        </div>
        <button onClick={start} disabled={busy || !view}
          className="flex items-center justify-center min-h-[60px] rounded-2xl bg-lime text-bg text-[19px] font-bold border-0">
          Start the march
        </button>
        <button onClick={() => go('games')} hidden className="flex justify-between items-center min-h-[44px] text-ink text-sm bg-transparent border-0 p-0">
          <span><span className="text-[#A7B3CA]">After that</span>&nbsp; {after ? `${after.opponent} (${after.home ? 'H' : 'A'}), ${fmtDay(after.day)}` : '…'}</span>
          <span className="font-semibold text-lime">All games</span>
        </button>
      </main>
      <ErrorLine error={error} />
      <Footer stats={stats} />
      <Nav current="next" go={go} />
    </>
  )
}
