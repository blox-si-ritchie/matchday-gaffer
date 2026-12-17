import { useEffect, useState } from 'react'
import type { Ctx } from '../App'
import { get, type Gaffer } from '../api'
import { Footer, Nav } from '../components/ui'

export function GafferScreen({ go, stats }: Ctx) {
  const [g, setG] = useState<Gaffer | null>(null)
  const [sel, setSel] = useState<number | null>(null)
  useEffect(() => { get<Gaffer>('/api/gaffer').then(setG).catch(() => {}) }, [])
  const errs = g?.errors ?? []
  const max = Math.max(1, ...errs.map(e => e.err))
  const pick = sel ?? errs.length - 1
  const cur = errs[pick]

  return (
    <>
      <header className="flex-none px-5 pt-5 pb-3.5">
        <h1 className="m-0 font-head text-[22px] leading-tight">The Gaffer</h1>
        <div className="text-[13px] text-[#A7B3CA] mt-0.5">How well does he know you?</div>
      </header>
      <main className="flex-1 min-h-0 overflow-y-auto px-5 pb-4 flex flex-col gap-3.5">
        {cur && <section>
          <div className="flex items-baseline gap-3">
            <span className="font-num text-[60px] font-bold leading-none text-lime">{cur.err}</span>
            <span className="text-base font-semibold leading-tight">{cur.err === 1 ? "minute" : "minutes"} out<br />at match {cur.n}</span>
          </div>
          <div className="flex items-end gap-[5px] h-[84px] mt-4" role="img" aria-label={`Minutes the Gaffer's arrival forecast was out, for each of ${errs.length} matches: ${errs.map(e => e.err).join(', ')}`}>
            {errs.map((e, i) => (
              <button key={e.n} onClick={() => setSel(i)} aria-label={`Match ${e.n}: ${e.err} minutes out`}
                className="flex-1 rounded-t border-0 p-0 transition-colors" style={{ height: `${Math.max(6, (e.err / max) * 100)}%`, background: i === pick ? '#C6F432' : '#2C3B58' }} />
            ))}
          </div>
          <div className="flex justify-between text-xs text-[#A7B3CA] mt-1.5"><span>Match 1</span><span>how far out his forecast was</span><span>{errs.length}</span></div>
        </section>}
        <section className="bg-card border border-line rounded-2xl px-[18px] py-1.5">
          <h2 className="mt-2.5 mb-0 text-sm text-soft font-semibold">What he’s learnt</h2>
          {g?.learnt.map(k => (
            <div key={k.who} className="flex gap-3 items-baseline py-[11px] text-[15px] leading-[1.4]">
              <span className="flex-none w-11 text-xs font-bold text-lime">{k.who}</span><span>{k.what}</span>
            </div>
          ))}
        </section>
        <section className="mt-auto">
          <div className="text-[15px] font-bold">Every call is marked after the match</div>
          <div className="text-[13px] text-soft mt-0.5">Each reroute is traced and scored in Langfuse: points won back, and whether you made kick-off.</div>
        </section>
      </main>
      <Footer stats={stats} />
      <Nav current="gaffer" go={go} />
    </>
  )
}
