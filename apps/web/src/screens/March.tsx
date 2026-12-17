import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Ctx } from '../App'
import { get, type March } from '../api'
import { BackHeader, ErrorLine, Footer, Nav, Odds } from '../components/ui'

// The map's world: the stadium close-up sits in 0..390 x 0..424; home and the routes there reach out to the north-east.
const HOME = { x: 1480, y: -640 }
const COTTAGE = { x: 186, y: 160 }
// Each route from the front door to the Putney End (schematic, not to scale).
const ROUTE_PATH: Record<string, string> = {
  district: 'M1480,-640 L1380,-560 L1180,-420 L900,-200 L620,60 L282,308 L262,300 C226,262 204,226 188,176',
  rail: 'M1480,-640 L1380,-560 L1180,-420 L1120,80 L1250,620 L800,720 L330,690 L222,424 L240,352 L262,300 C226,262 204,226 188,176',
  cab: 'M1480,-640 L1440,-600 L1000,-330 L700,-80 L400,70 L190,110 L184,150',
  bus: 'M1480,-640 L1440,-600 L1100,-260 L760,40 L400,170 L206,180 L184,150',
  walk: 'M170,-400 L170,-10 L186,104 L184,150',
}
// Where you are after 0, 1, 2 or 3 travel steps of each plan (front door, station or stop, off the train or cab, at the Cottage).
const WAYPOINTS: Record<string, { x: number; y: number }[]> = {
  district: [HOME, { x: 1380, y: -560 }, { x: 282, y: 308 }, { x: 188, y: 176 }],
  rail: [HOME, { x: 1380, y: -560 }, { x: 222, y: 424 }, { x: 188, y: 176 }],
  cab: [HOME, { x: 1440, y: -600 }, { x: 190, y: 110 }, { x: 184, y: 150 }],
  bus: [HOME, { x: 1440, y: -600 }, { x: 206, y: 180 }, { x: 184, y: 150 }],
}
const STATIONS = [
  { name: "Earl's Court", x: 1380, y: -560 }, { name: 'West Brompton', x: 1180, y: -420 }, { name: 'Fulham Broadway', x: 900, y: -200 },
  { name: 'Parsons Green', x: 620, y: 60 }, { name: 'Clapham Junction', x: 1250, y: 620 }, { name: 'Putney', x: 330, y: 690 },
]
const MAP_H = 340
// The SVG's viewBox is 390x424, sliced into the map box: world point -> map pixels at zoom 1.
const baseScale = (w: number) => Math.max(w / 390, MAP_H / 424)
const toBox = (w: number, p: { x: number; y: number }) => { const s = baseScale(w); return { x: p.x * s, y: p.y * s + (MAP_H - 424 * s) / 2 } }
const MATE_COLOUR = '#E8EDF7'
const ptrsIdle = (_: unknown) => 'transform .12s ease-out'

function useRoutePoints() {
  const refs = useRef<Record<string, SVGPathElement | null>>({})
  const [ready, setReady] = useState(false)
  useLayoutEffect(() => setReady(true), [])
  const at = (route: string, p: number) => {
    const el = refs.current[route] ?? refs.current.district
    if (!el || !ready) return { x: -50, y: -50 }
    const L = el.getTotalLength(), pt = el.getPointAtLength(Math.max(0, Math.min(1, p)) * L)
    return { x: pt.x, y: pt.y }
  }
  return { refs, at }
}

type PZ = { k: number; x: number; y: number }
/** Drag to pan, wheel or pinch to zoom, on the map's own SVG coordinates. */
function usePanZoom() {
  const [pz, setPz] = useState<PZ>({ k: 1, x: 0, y: 0 })
  const ptrs = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<number | null>(null)
  const clampK = (k: number) => Math.max(0.12, Math.min(6, k))
  const zoomAt = (f: number, cx: number, cy: number) => setPz(p => {
    const k = clampK(p.k * f), r = k / p.k
    return { k, x: cx - (cx - p.x) * r, y: cy - (cy - p.y) * r }
  })
  const local = (e: { clientX: number; clientY: number; currentTarget: Element }) => {
    const b = e.currentTarget.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }
  }
  const handlers = {
    onWheel: (e: React.WheelEvent) => { const p = local(e); zoomAt(e.deltaY < 0 ? 1.2 : 1 / 1.2, p.x, p.y) },
    onPointerDown: (e: React.PointerEvent) => { (e.currentTarget as Element).setPointerCapture(e.pointerId); ptrs.current.set(e.pointerId, local(e)) },
    onPointerMove: (e: React.PointerEvent) => {
      const prev = ptrs.current.get(e.pointerId); if (!prev) return
      const cur = local(e); ptrs.current.set(e.pointerId, cur)
      const all = [...ptrs.current.values()]
      if (all.length === 2) {
        const d = Math.hypot(all[0].x - all[1].x, all[0].y - all[1].y)
        if (pinch.current) zoomAt(d / pinch.current, (all[0].x + all[1].x) / 2, (all[0].y + all[1].y) / 2)
        pinch.current = d
      } else setPz(p => ({ ...p, x: p.x + cur.x - prev.x, y: p.y + cur.y - prev.y }))
    },
    onPointerUp: (e: React.PointerEvent) => { ptrs.current.delete(e.pointerId); pinch.current = null },
  }
  return { pz, setPz, zoomAt, handlers }
}

export function MarchScreen({ view, busy, error, go, send, stats }: Ctx) {
  const [march, setMarch] = useState<March | null>(null)
  const [layers, setLayers] = useState({ fans: true, mates: true, pubs: true })
  const { refs, at } = useRoutePoints()
  const { pz, setPz, zoomAt, handlers } = usePanZoom()
  const minute = view?.minute
  const boxRef = useRef<HTMLDivElement | null>(null)
  const [mapW, setMapW] = useState(390)
  useLayoutEffect(() => {
    const el = boxRef.current; if (!el) return
    const ro = new ResizeObserver(() => setMapW(el.clientWidth)); ro.observe(el); setMapW(el.clientWidth)
    return () => ro.disconnect()
  }, [view == null])
  const stepKey = view ? `${view.forecast.plan.travel}:${view.forecast.timeline.filter(s => s.leg === 'travel' && s.status === 'done').length}` : ''
  const follow = useRef<() => void>(() => {})
  useEffect(() => { follow.current() }, [stepKey, mapW])   // move the view with you as each leg finishes

  useEffect(() => {
    if (minute == null) return
    get<March>(`/api/march?minute=${minute}`).then(setMarch).catch(() => {})
  }, [minute])

  if (!view) return null
  const f = view.forecast
  const timeline = f.timeline
  const nextIdx = timeline.findIndex(s => s.status === 'next')
  const hasOffers = view.offers.length > 0
  const travelDone = timeline.filter(s => s.leg === 'travel' && s.status === 'done').length
  const wp = WAYPOINTS[f.plan.travel] ?? WAYPOINTS.district
  const me = wp[Math.min(travelDone, wp.length - 1)]
  // Fit points into the map, clear of the layer buttons (top), the "You" pill (bottom) and the zoom buttons (right).
  const fit = (pts: { x: number; y: number }[]) => {
    const w = mapW || 390, b = pts.map(p => toBox(w, p)), pad = { l: 36, r: 76, t: 92, b: 64 }
    const x0 = Math.min(...b.map(p => p.x)), x1 = Math.max(...b.map(p => p.x))
    const y0 = Math.min(...b.map(p => p.y)), y1 = Math.max(...b.map(p => p.y))
    const k = Math.max(0.12, Math.min(2.5, (w - pad.l - pad.r) / Math.max(1, x1 - x0), (MAP_H - pad.t - pad.b) / Math.max(1, y1 - y0)))
    setPz({ k, x: pad.l + (w - pad.l - pad.r) / 2 - k * (x0 + x1) / 2, y: pad.t + (MAP_H - pad.t - pad.b) / 2 - k * (y0 + y1) / 2 })
  }
  const findMe = () => fit(travelDone >= wp.length - 1 ? [{ x: me.x - 70, y: me.y - 70 }, { x: me.x + 70, y: me.y + 70 }] : [me, wp[travelDone + 1]])
  const wholeTrip = () => fit([HOME, COTTAGE, ...wp])
  follow.current = travelDone === 0 ? wholeTrip : findMe
  const zoomOut = Math.min(1, pz.k), markScale = 1 / zoomOut     // markers keep their size when zoomed out

  return (
    <>
      <BackHeader title="Fulham v Visitors" sub="The march · kick-off 20:00" onBack={() => go('next')} label="Leave this match, back to your next match"
        right={<div className="font-num font-bold text-xl text-lime">{view.now}</div>} />
      <div className="flex-1 overflow-y-auto">
        {/* Score card */}
        <section className="mx-5 mb-3 rounded-2xl bg-card border border-line px-4 py-3 flex items-center gap-4">
          <Odds pct={f.chance_pct} size={56} />
          <div>
            <div className="text-[15px] font-semibold">Chance of making kick-off <span className="font-num text-[12px] text-lime ml-1">PLAN {view.plan_no}</span></div>
            <div className="text-[13px] text-soft mt-0.5">Seated {f.seated_at} · {f.slack_min >= 0 ? `${Math.round(f.slack_min)} min to spare` : `${Math.round(-f.slack_min)} min late`}</div>
          </div>
        </section>

        {/* Live map */}
        <div ref={boxRef} className="relative h-[340px] overflow-hidden bg-[#0E1626] touch-none select-none cursor-grab active:cursor-grabbing" {...handlers}>
          <div className="absolute inset-0 origin-top-left" style={{ transform: `translate(${pz.x}px, ${pz.y}px) scale(${pz.k})`, transition: ptrsIdle(pz) }}>
          <svg width="100%" height="340" viewBox="0 0 390 424" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Live map of your journey from home to Craven Cottage" className="absolute inset-0" overflow="visible">
            <path d="M420,330 C520,300 700,420 900,380 C1050,350 1150,250 1300,200 C1450,150 1550,220 1760,170" fill="none" stroke="#1B3B66" strokeWidth="60" />
            <g fill="none" strokeLinecap="round" strokeLinejoin="round">
              {Object.entries(ROUTE_PATH).filter(([r]) => r !== 'walk').map(([r, d]) => (
                <path key={r} d={d} stroke={r === f.plan.travel ? '#C6F432' : '#2A3A5A'} strokeWidth={(r === f.plan.travel ? 7 : 5) * markScale}
                  strokeDasharray={r === 'district' || r === 'rail' ? undefined : `${14 * markScale} ${10 * markScale}`} opacity={r === f.plan.travel ? 0.8 : 1} />
              ))}
            </g>
            {STATIONS.map(st => (
              <g key={st.name} style={{ transform: `translate(${st.x}px, ${st.y}px) scale(${markScale})` }}>
                <circle r="6" fill="#0E1626" stroke="#E8EDF7" strokeWidth="3" />
                <text x="10" y="5" fill="#A7B3CA" fontSize="13" fontWeight="600" paintOrder="stroke" stroke="#0E1626" strokeWidth="4">{st.name}</text>
              </g>
            ))}
            <g style={{ transform: `translate(${HOME.x}px, ${HOME.y}px) scale(${markScale})` }}>
              <path d="M-11,2 L0,-9 L11,2 V12 H-11 Z" fill="#E8EDF7" stroke="#0E1626" strokeWidth="2" />
              <text x="16" y="6" fill="#E8EDF7" fontSize="14" fontWeight="700" paintOrder="stroke" stroke="#0E1626" strokeWidth="4">Home</text>
            </g>
            {zoomOut < 0.6 && <g style={{ transform: `translate(${COTTAGE.x}px, ${COTTAGE.y}px) scale(${markScale})` }}>
              <rect x="-9" y="-9" width="18" height="18" rx="4" fill="#1E5236" stroke="#C6F432" strokeWidth="3" />
              <text x="14" y="5" fill="#C6F432" fontSize="14" fontWeight="700" paintOrder="stroke" stroke="#0E1626" strokeWidth="4">Craven Cottage</text>
            </g>}
            <g stroke="#18233A" strokeWidth="5" fill="none" strokeLinecap="round">
              <path d="M170,-10 L190,110 L210,200 L262,300" /><path d="M400,70 L190,110" /><path d="M400,170 L206,180" /><path d="M300,-10 L320,160 L290,290" /><path d="M400,262 L262,300" /><path d="M-10,300 L120,360 L222,424" /><path d="M60,424 L120,360" />
            </g>
            <path d="M96,-20 C70,70 92,130 104,190 C118,262 150,322 236,350 C300,371 350,362 420,330" fill="none" stroke="#1B3B66" strokeWidth="50" />
            <path d="M146,190 C158,250 182,290 226,314 L242,296 C212,262 196,226 190,184 Z" fill="#143524" />
            <path d="M262,300 L222,392" stroke="#7C8BA8" strokeWidth="7" />
            <rect x="136" y="104" width="46" height="68" rx="5" fill="#1E5236" stroke="#C6F432" strokeWidth="2.5" />
            <path d="M136,138 H182" stroke="#C6F432" strokeWidth="1" /><circle cx="159" cy="138" r="8" fill="none" stroke="#C6F432" strokeWidth="1" />
            {Object.entries(ROUTE_PATH).map(([r, d]) => <path key={r} ref={el => { refs.current[r] = el }} d={d} fill="none" stroke="none" />)}
            {layers.fans && march?.dots.map((d, i) => {
              const p = at(d.route, d.progress), j = (i * 7919) % 13 - 6, k = (i * 104729) % 11 - 5
              return <circle key={i} className="dot" r={2.4} fill={d.team === 'away' ? '#6EA8FF' : '#F4F7FC'} opacity={0.8}
                style={{ transform: `translate(${p.x + j}px, ${p.y + k}px)` }} />
            })}
            <text x="84" y="312" fill="#A9CBFF" fontSize="12" fontWeight="600">Thames</text>
            <text x="194" y="136" fill="#C6F432" fontSize="14" fontWeight="700">Craven Cottage</text>
            <text x="194" y="154" fill="#E8EDF7" fontSize="12" fontWeight="600">Putney End, your seat</text>
            <text x="228" y="234" fill="#8FCBA6" fontSize="12" fontWeight="600">Bishops Park</text>
            <circle cx="281" cy="308" r="4" fill="none" stroke="#6EA8FF" strokeWidth="3" />
            <text x="296" y="312" fill="#A7B3CA" fontSize="12" fontWeight="600">Putney Bridge</text>
            {layers.pubs && <>
              <rect x="145" y="75" width="10" height="10" rx="3" fill="#FFB547" /><text x="160" y="84" fill="#FFD08A" fontSize="12" fontWeight="600">The Crabtree</text>
              <rect x="261" y="263" width="10" height="10" rx="3" fill="#FFB547" /><text x="276" y="272" fill="#FFD08A" fontSize="12" fontWeight="600">Golden Lion</text>
            </>}
            {layers.mates && march?.mates.map((m, mi) => {
              const q = at(m.route, m.progress), p = { x: q.x + mi * 10, y: q.y - mi * 22 }
              return <g key={m.name} style={{ transform: `translate(${p.x}px, ${p.y}px)`, transition: 'transform 1.2s ease-in-out' }}>
                <circle r="14" fill={MATE_COLOUR} stroke="#0A0F1C" strokeWidth="3" />
                <text textAnchor="middle" y="4.5" fontSize="13" fontWeight="700" fill="#0A0F1C">{m.name[0]}</text>
                <text x="18" y="4.5" fontSize="12" fontWeight="600" fill="#FFFFFF" paintOrder="stroke" stroke="#0A0F1C" strokeWidth="4">{m.name}</text>
              </g>
            })}
            <g style={{ transform: `translate(${me.x}px, ${me.y}px) scale(${markScale})`, transition: 'transform 1.2s ease-in-out' }}>
              <circle r="16" fill="#C6F432" opacity=".25"><animate attributeName="r" values="10;22;10" dur="2s" repeatCount="indefinite" /><animate attributeName="opacity" values=".45;0;.45" dur="2s" repeatCount="indefinite" /></circle>
              <circle r="9" fill="#C6F432" stroke="#0A0F1C" strokeWidth="3" />
              <text x="-14" y="-16" fontSize="13" fontWeight="800" fill="#C6F432" paintOrder="stroke" stroke="#0A0F1C" strokeWidth="4">You</text>
            </g>
          </svg>
          </div>
          <div className="absolute right-3 bottom-3 flex flex-col gap-1.5" role="group" aria-label="Zoom">
            {([['+', () => zoomAt(1.4, mapW / 2, MAP_H / 2)], ['−', () => zoomAt(1 / 1.4, mapW / 2, MAP_H / 2)], ['◎', findMe], ['⤢', wholeTrip]] as const).map(([l, fn]) => (
              <button key={l} onClick={fn} onPointerDown={e => e.stopPropagation()} aria-label={({ '◎': 'Find me', '+': 'Zoom in', '−': 'Zoom out', '⤢': 'Whole journey' } as const)[l]}
                className="w-10 h-10 rounded-xl bg-[#0A0F1C]/90 border border-line text-ink text-lg font-bold">{l}</button>
            ))}
          </div>
          <div className="absolute left-4 right-4 top-3 flex gap-2" role="group" aria-label="Map layers">
            {([['fans', march ? `${march.fans.toLocaleString('en-GB')} fans` : 'Fans'], ['mates', `${march?.mates.length ?? 0} mates`], ['pubs', 'Pubs']] as const).map(([k, label]) => (
              <button key={k} onPointerDown={e => e.stopPropagation()} onClick={() => setLayers(l => ({ ...l, [k]: !l[k] }))} aria-pressed={layers[k]}
                className="flex-1 min-h-[40px] rounded-xl text-[13px] font-semibold"
                style={layers[k] ? { border: '1px solid #E8EDF7', background: '#E8EDF7', color: '#0A0F1C' } : { border: '1px solid #3A4A6A', background: '#0A0F1C', color: '#E8EDF7' }}>{label}</button>
            ))}
          </div>
          <div className="absolute left-4 bottom-3 flex items-center gap-2 bg-lime text-bg rounded-full px-3.5 py-2 text-[13px] font-bold">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0A0F1C" strokeWidth="3.5" strokeLinecap="round" aria-hidden="true"><path d="M19 5L5 19M5 8v11h11" /></svg>
            You · {nextIdx > 0 ? timeline[nextIdx - 1].label : nextIdx === -1 ? 'In your seat' : 'Front door'}
          </div>
        </div>

        {/* Timeline */}
        <section aria-label="Your timeline" className="px-5 pt-4">
          <ol className="m-0 p-0 list-none flex flex-col gap-1.5">
            {timeline.map((s, i) => (
              <li key={`${s.option}-${s.label}`} className={`slide-in flex items-center gap-3 rounded-xl px-3 py-2 ${i === nextIdx ? 'bg-card border border-line' : ''}`}
                style={{ opacity: s.status === 'done' ? 0.45 : 1, animationDelay: `${i * 30}ms` }}>
                <span className="font-num text-[13px] w-11 text-soft">{s.start ?? ''}</span>
                <span className="w-5 text-center" aria-hidden="true">{s.status === 'done' ? <span className="text-lime">✓</span> : <span className="inline-block w-2 h-2 rounded-full" style={{ background: i === nextIdx ? '#C6F432' : '#3A4A6A' }} />}</span>
                <span className="flex-1 text-sm">{s.label}</span>
                <span className="font-num text-xs text-muted">{s.mean ? `${Math.round(s.mean)}m` : ''}</span>
              </li>
            ))}
          </ol>
        </section>

        {view.plan_no > 1 && view.plan_changes.length > 0 && (
          <section className="mx-5 mt-4 rounded-2xl border border-lime/40 bg-[#1B2A12] px-4 py-3 fade-up" key={view.plan_no}>
            <div className="font-num text-xs font-bold text-lime">PLAN {view.plan_no} · WHAT CHANGED</div>
            <ul className="m-0 mt-1.5 p-0 list-none flex flex-col gap-1 text-[13px] leading-snug">
              {view.plan_changes.map(c => { const [a, b] = c.split(' -> '); return <li key={c}><span className="line-through text-muted">{a}</span><br /><span className="text-ink">→ {b}</span></li> })}
            </ul>
          </section>
        )}

        {/* The Gaffer says */}
        <section className="mx-5 mt-4 rounded-2xl bg-card border border-line px-4 py-3 text-[15px] leading-[1.45]" aria-live="polite">
          <strong className="text-lime">Gaffer:</strong>{' '}
          {busy ? <span className="thinking">Gaffer’s looking at the bench…</span> : <span key={view.reply} className="fade-up inline-block">{view.reply || 'All on track. Enjoy the walk.'}</span>}
        </section>

        <div className="px-5 pt-3 pb-4 flex flex-col gap-2.5">
          {hasOffers && <button onClick={() => go('sub')} className="min-h-[50px] rounded-[14px] bg-lime text-bg text-base font-bold border-0">See the sub ({view.offers.length} options)</button>}
          <div className="flex gap-2.5">
            <button onClick={() => send('advance')} disabled={busy} className="flex-1 min-h-[48px] rounded-[14px] bg-chip text-ink text-[15px] font-bold border border-line">Next step</button>
            <button onClick={() => send('reset')} disabled={busy} className="min-h-[48px] px-4 rounded-[14px] bg-transparent text-soft text-[15px] font-semibold border border-line">Reset</button>
          </div>
          <button onClick={() => document.getElementById('gaffer-input')?.focus()} className="min-h-[50px] rounded-[14px] bg-red text-bg text-base font-bold border-0">Something’s gone wrong</button>
        </div>
      </div>
      <ErrorLine error={error} />
      <Footer stats={stats} demo />
      <Nav current="march" go={go} match />
    </>
  )
}
