import { useEffect, useState } from 'react'
import type { Ctx } from '../App'
import type { Offer } from '../api'
import { ErrorLine, Footer, Nav, useAnimatedNumber } from '../components/ui'

const SHORT: Record<string, Record<string, string>> = {
  travel: { district: 'District line', rail: 'Train to Putney', bus: 'Bus', cab: 'Cab' },
  meet: { pint: 'Pint', quick: 'Quick half', halftime: 'No pint' },
  gate: { t14: 'Turnstiles 14-15', t16: 'Turnstiles 16-17' },
  seat: { seat: 'Seat' },
}
const LEGS = ['travel', 'meet', 'gate', 'seat']
const changed = (o: Offer, cur: Record<string, string>) => LEGS.filter(l => o.plan[l] !== cur[l])
const title = (o: Offer, cur: Record<string, string>) => changed(o, cur).map(l => SHORT[l][o.plan[l]]).join(', ')

function giveUp(o: Offer, cur: Record<string, string>) {
  if (o.plan.meet !== cur.meet) {
    if (o.plan.meet === 'halftime') return 'See Priya and Tom at half-time'
    if (o.plan.meet === 'quick') return 'Time for one, not two'
  }
  if (o.joy_change < 0) return `${o.joy_change} matchday joy`
  return 'Nothing'
}

function Board({ off, on, offLabel, onLabel }: { off: number; on: number; offLabel: string; onLabel: string }) {
  const a = useAnimatedNumber(off), b = useAnimatedNumber(on)
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    <section aria-label="Substitution board" className="bg-[#05070D] border-[6px] border-[#2A3550] rounded-[22px] px-[18px] pt-3.5 pb-[18px]">
      <div className="grid grid-cols-2 gap-3.5 text-center">
        <div><div className="font-board font-black text-[96px] leading-none text-red">{pad(a)}</div><div className="text-xs font-bold text-[#FF8A8A] mt-1">OFF</div><div className="text-[15px] font-semibold mt-1">{offLabel}</div></div>
        <div><div className="font-board font-black text-[96px] leading-none text-lime">{pad(b)}</div><div className="text-xs font-bold text-lime mt-1">ON</div><div className="text-[15px] font-semibold mt-1">{onLabel}</div></div>
      </div>
      <div className="text-center text-xs text-[#A7B3CA] mt-3">% chance of making kick-off</div>
    </section>
  )
}

export function SubScreen({ view, busy, error, go, send, stats }: Ctx) {
  const [sel, setSel] = useState(0)
  const [copied, setCopied] = useState(false)
  useEffect(() => { setSel(0) }, [view?.offers])
  if (!view) return null
  const cur = view.forecast.plan
  const offers = view.offers
  const o = offers[sel]
  const last = view.history[view.history.length - 1]
  const lastProblem = [...view.history].reverse().find(h => !/^Plan( changed| \d+)$/.test(h.event))
  const firstLeg = o ? changed(o, cur)[0] : 'travel'

  return (
    <>
      <header className="flex-none px-5 pt-5 pb-3.5">
        <button onClick={() => go('march')} className="inline-flex items-center min-h-[44px] text-sm font-semibold text-soft bg-transparent border-0 p-0">‹ The march · Fulham v Visitors</button>
        <h1 className="mt-0.5 mb-0 font-head text-[28px] leading-[1.1]">{lastProblem?.event ?? 'The sub'}</h1>
        <div className="text-sm text-soft mt-1.5 font-num">{view.now} · <span className="font-body">{o ? 'stay on this plan and you’re seated at' : 'seated at'}</span> {view.forecast.seated_at}</div>
      </header>
      <main className="flex-1 min-h-0 overflow-y-auto px-5 pb-4 flex flex-col gap-3.5">
        {o ? <Board off={view.forecast.chance_pct} on={o.chance_pct} offLabel={SHORT[firstLeg][cur[firstLeg]]} onLabel={SHORT[firstLeg][o.plan[firstLeg]]} />
          : last && <Board off={last.before} on={view.forecast.chance_pct} offLabel="Before" onLabel="Now" />}
        <section className="bg-card border border-line rounded-2xl px-[18px] py-4" aria-live="polite">
          <h2 className="m-0 font-head text-lg leading-tight">The Gaffer says</h2>
          <div className="text-sm leading-[1.45] text-soft mt-1.5">{busy ? <span className="thinking">Gaffer’s looking at the bench…</span> : view.reply}</div>
        </section>
        {offers.length > 0 && (
          <div className="flex flex-col gap-2.5" role="group" aria-label="Choose a sub">
            {offers.map((s, k) => (
              <button key={s.id} onClick={() => setSel(k)} aria-pressed={k === sel}
                className="slide-in text-left rounded-[14px] px-3.5 py-3"
                style={k === sel ? { border: '2px solid #C6F432', background: '#1B2A12', color: '#F4F7FC' } : { border: '2px solid #2C3B58', background: '#121A2B', color: '#D5DDEC' }}>
                <div className="flex justify-between items-baseline gap-2">
                  <div className="text-[15px] font-bold"><span className="font-num text-[12px] text-muted mr-1.5">PLAN {view.plan_no + 1}{offers.length > 1 ? String.fromCharCode(96 + s.id) : ''}</span>{title(s, cur)}</div>
                  <div className="font-num text-lg font-bold" style={{ color: '#C6F432' }}>{s.chance_pct}%</div>
                </div>
                <div className="text-[13px] mt-1 leading-[1.35]">Give up: {giveUp(s, cur)}</div>
                <div className="font-num text-sm font-bold mt-1.5">{s.extra_cost >= 0 ? '+' : '−'}£{Math.abs(s.extra_cost)} · {s.seated_at}</div>
              </button>
            ))}
          </div>
        )}
        <div className="mt-auto flex flex-col gap-2.5">
          {view.draft && (
            <div className="bg-chip rounded-[14px] px-3.5 py-3 text-sm leading-[1.4]">
              <strong>Text for Priya and Tom:</strong> “{view.draft}”
              <button onClick={() => { navigator.clipboard?.writeText(view.draft!); setCopied(true); setTimeout(() => setCopied(false), 1500) }}
                className="ml-2 text-xs font-bold rounded-lg px-2 py-1 bg-transparent border border-line text-lime">{copied ? 'Copied' : 'Copy'}</button>
            </div>
          )}
          {o ? (
            <button onClick={async () => { const v = await send('choose', { sub_id: o.id }); if (v) go('march') }} disabled={busy}
              className="w-full min-h-[54px] border-0 rounded-[14px] bg-lime text-bg text-[17px] font-bold">Make the sub</button>
          ) : (
            <button onClick={() => go('march')} className="w-full min-h-[54px] border-0 rounded-[14px] bg-lime text-bg text-[17px] font-bold">Back to the march</button>
          )}
        </div>
      </main>
      <ErrorLine error={error} />
      <Footer stats={stats} demo />
      <Nav current="sub" go={go} match />
    </>
  )
}
