import { useState } from 'react'
import type { Ctx } from '../App'

const BREAKS = [
  ['District line suspended', 'The District line is suspended.'],
  ['Turnstiles 14-15 jammed', 'Turnstiles 14-15 are jammed, the queue is huge.'],
  ['Tom’s 20 minutes late', 'Tom is running 20 minutes late.'],
] as const

export function BreakIt({ busy, send, go }: Ctx) {
  const [text, setText] = useState('')
  const say = async (t: string) => { const v = await send('say', { text: t }); if (v) go('sub') }
  return (
    <aside aria-label="Break it" className="w-[340px] flex-none rounded-3xl bg-card border border-line p-5 flex flex-col gap-3 sticky top-6 max-sm:w-full max-sm:rounded-none max-sm:static max-sm:border-x-0">
      <div>
        <h2 className="m-0 font-head text-2xl">Break it</h2>
        <div className="text-sm text-soft mt-1">Go on, break my day.</div>
      </div>
      {BREAKS.map(([label, t]) => (
        <button key={label} onClick={() => say(t)} disabled={busy}
          className="min-h-[52px] rounded-[14px] text-left px-4 text-[15px] font-bold border-2 border-[#5A2630] bg-[#2A1219] text-[#FFD2D2]">{label}</button>
      ))}
      <form onSubmit={e => { e.preventDefault(); if (text.trim()) { say(text.trim()); setText('') } }} className="flex flex-col gap-2">
        <label htmlFor="gaffer-input" className="text-sm font-semibold">Tell the Gaffer what’s gone wrong</label>
        <textarea id="gaffer-input" value={text} onChange={e => setText(e.target.value)} disabled={busy} maxLength={500} rows={3}
          placeholder="The bridge is shut and it's chucking it down"
          className="rounded-xl bg-bg border border-line text-ink p-3 text-[15px] resize-none" />
        <button type="submit" disabled={busy || !text.trim()} className="min-h-[48px] rounded-[14px] bg-red text-bg text-[15px] font-bold border-0">Tell the Gaffer</button>
      </form>
      {busy && <div className="thinking text-sm text-lime">Gaffer’s looking at the bench…</div>}
    </aside>
  )
}
