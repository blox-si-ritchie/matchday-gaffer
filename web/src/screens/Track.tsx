import { useEffect, useState } from 'react'
import type { Ctx } from '../App'
import { clock, get, type TrackPoint } from '../api'
import { BackHeader, Footer, Nav } from '../components/ui'

const W = 350, H = 180

export function TrackScreen({ view, go, stats }: Ctx) {
  const [pts, setPts] = useState<TrackPoint[] | null>(null)
  const sid = view?.session_id
  useEffect(() => { if (sid) get<TrackPoint[]>(`/api/track/${sid}`).then(setPts).catch(() => setPts([])) }, [sid, view?.minute, view?.history.length])

  if (!view) return null
  const p = pts ?? []
  const t0 = p[0]?.minute ?? 0, t1 = Math.max(t0 + 1, p[p.length - 1]?.minute ?? t0 + 1)
  const x = (m: number) => ((m - t0) / (t1 - t0)) * W
  const y = (c: number) => H - 2 - (c / 100) * (H - 14)
  // Step line: each event drops or lifts the odds at its minute.
  const line: [number, number][] = []
  p.forEach((e, i) => {
    if (i === 0) line.push([x(e.minute), y(e.chance_before)])
    line.push([x(e.minute), y(e.chance_before)]); line.push([x(e.minute) + (e.chance_after !== e.chance_before ? 4 : 0), y(e.chance_after)])
  })
  if (line.length) line.push([W, line[line.length - 1][1]])
  const poly = line.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(' ')
  const drops = p.filter(e => e.chance_after < e.chance_before - 20)
  const low = p.length ? Math.min(...p.map(e => e.chance_after)) : 0
  const end = p.length ? p[p.length - 1].chance_after : 0
  const seated = view.forecast.timeline.every(s => s.status === 'done')
  const subs = p.filter(e => e.event.startsWith('Sub:')).length
  const f = view.forecast

  return (
    <>
      <BackHeader title="Your track" sub="Fulham v Visitors · 17 Dec" onBack={() => go('next')} label="Leave this match, back to your next match" />
      <main className="flex-1 min-h-0 overflow-y-auto px-5 pb-4 flex flex-col gap-3.5">
        <section className="font-head text-[34px] font-bold leading-[1.05]">
          {p.length === 0 ? 'Loading your night…' : low < 50 ? <>From {low}% to {end}%.<br />What a comeback.</> : <>{end}% and steady.<br />Boring. Brilliant.</>}
        </section>
        <section className="relative h-[214px]">
          <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Chance of making kick-off through the night: ${p.map(e => e.chance_after + '%').join(', ')}`}>
            <path d={`M0,${y(50)} H${W}`} stroke="#2C3B58" strokeWidth="1" strokeDasharray="3 5" />
            {line.length > 0 && <>
              <polygon points={`0,${H - 2} ${poly} ${W},${H - 2}`} fill="#C6F432" opacity=".16" />
              <polyline points={poly} fill="none" stroke="#C6F432" strokeWidth="3.5" strokeLinejoin="round" />
            </>}
            {drops.map(e => <circle key={e.minute + e.event} cx={x(e.minute) + 2} cy={y(e.chance_after)} r="6" fill="#FF6B6B" stroke="#0A0F1C" strokeWidth="2" />)}
          </svg>
          {drops.map((e, i) => (
            <div key={e.event} className="absolute text-[13px] font-semibold leading-tight max-w-[120px]"
              style={{ left: Math.min(x(e.minute) + 12, W - 120), top: y(e.chance_after) - 40 - i * 4 }}>{e.event}</div>
          ))}
          <div className="absolute left-0 right-0 bottom-1.5 flex justify-between font-num text-xs text-[#A7B3CA]">
            <span>{p.length ? clock(t0) : ''} front door</span><span>{seated ? `${view.now} seat` : `${view.now} now`}</span>
          </div>
        </section>
        <section className="grid grid-cols-2 gap-2.5">
          {[[seated ? `${view.minute - t0} min` : `${f.seated_at}`, seated ? 'door to seat' : 'seated at'],
            [`${Math.round(f.slack_min)} min`, 'to spare'],
            [`${end}%`, 'chance now'],
            [String(subs), subs === 1 ? 'sub made' : 'subs made']].map(([a, b]) => (
            <div key={b} className="bg-card border border-line rounded-2xl px-4 py-3.5">
              <div className="font-num text-[26px] font-bold leading-[1.1]">{a}</div>
              <div className="text-[13px] text-soft mt-1">{b}</div>
            </div>
          ))}
        </section>
        {low < 50 && end >= 80 && (
          <section className="bg-amber text-bg rounded-2xl px-[18px] py-3.5">
            <div className="font-head text-lg font-bold">Comeback of the night</div>
            <div className="text-sm font-medium mt-0.5 leading-[1.4]">+{end - low} points won back by the Gaffer’s subs.</div>
          </section>
        )}
      </main>
      <Footer stats={stats} />
      <Nav current="track" go={go} match />
    </>
  )
}
