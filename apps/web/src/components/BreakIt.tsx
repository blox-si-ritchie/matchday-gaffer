import { useState } from 'react'
import type { Ctx } from '../App'
import type { FeedEvent } from '../api'

type Btn = [string, FeedEvent]
// The judge's panel. Each button pushes one event into the live feed; the Gaffer only hears "[ALERT] Live feed update".
const FEED: { name: string; buttons: Btn[] }[] = [
  { name: 'District line', buttons: [
    ['Delayed', { kind: 'train', target: 'district', status: 'delayed', minutes: 15, text: 'District line delayed' }],
    ['Suspended', { kind: 'train', target: 'district', status: 'cancelled', text: 'District line suspended' }],
    ['Broken down', { kind: 'train', target: 'district', status: 'broken_down', minutes: 30, text: 'District line train broken down' }],
  ] },
  { name: 'Train to Putney', buttons: [
    ['Delayed', { kind: 'train', target: 'rail', status: 'delayed', minutes: 15, text: 'Train to Putney delayed' }],
    ['Cancelled', { kind: 'train', target: 'rail', status: 'cancelled', text: 'Train to Putney cancelled' }],
    ['Broken down', { kind: 'train', target: 'rail', status: 'broken_down', minutes: 30, text: 'Train to Putney broken down' }],
  ] },
  { name: 'Turnstiles 14-15', buttons: [
    ['Jammed', { kind: 'gate', target: 't14', status: 'delayed', minutes: 18, text: 'Turnstiles 14-15 jammed' }],
    ['Closed', { kind: 'gate', target: 't14', status: 'closed', text: 'Turnstiles 14-15 closed' }],
  ] },
  { name: 'Turnstiles 16-17', buttons: [
    ['Jammed', { kind: 'gate', target: 't16', status: 'delayed', minutes: 18, text: 'Turnstiles 16-17 jammed' }],
    ['Closed', { kind: 'gate', target: 't16', status: 'closed', text: 'Turnstiles 16-17 closed' }],
  ] },
  { name: 'P Bar', buttons: [
    ['Slow bar', { kind: 'food', target: 'pbar', status: 'delayed', minutes: 15, text: 'P Bar queue is huge' }],
    ['Closed', { kind: 'food', target: 'pbar', status: 'closed', text: 'P Bar closed' }],
  ] },
]

export function BreakIt({ busy, send, go }: Ctx) {
  const [text, setText] = useState('')
  const after = (v: unknown) => { if (v) go('sub') }
  const say = async (t: string) => after(await send('say', { text: t }))
  const alert = async (e: FeedEvent) => after(await send('alert', { event: e }))
  return (
    <aside aria-label="Break it" className="w-[340px] flex-none rounded-3xl bg-card border border-line p-5 flex flex-col gap-3 sticky top-6 max-sm:w-full max-sm:rounded-none max-sm:static max-sm:border-x-0">
      <div>
        <h2 className="m-0 font-head text-2xl">Break it</h2>
        <div className="text-sm text-soft mt-1">Go on, break my day. Each button goes into the live feed.</div>
      </div>
      <div className="flex flex-col gap-2">
        {FEED.map(row => (
          <div key={row.name} className="flex items-center gap-2">
            <span className="w-[112px] flex-none text-[13px] font-semibold">{row.name}</span>
            {row.buttons.map(([label, ev]) => (
              <button key={label} onClick={() => alert(ev)} disabled={busy}
                className="flex-1 min-h-[40px] rounded-[10px] px-1 text-[13px] font-bold border-2 border-[#5A2630] bg-[#2A1219] text-[#FFD2D2]">{label}</button>
            ))}
          </div>
        ))}
      </div>
      <button onClick={() => say('Tom is running 20 minutes late.')} disabled={busy}
        className="min-h-[44px] rounded-[12px] text-left px-4 text-[14px] font-bold border-2 border-[#5A4A26] bg-[#2A2112] text-[#FFE2B0]">Tom’s 20 minutes late</button>
      <form onSubmit={e => { e.preventDefault(); if (text.trim()) { say(text.trim()); setText('') } }} className="flex flex-col gap-2">
        <label htmlFor="gaffer-input" className="text-sm font-semibold">Tell the Gaffer what’s gone wrong</label>
        <textarea id="gaffer-input" value={text} onChange={e => setText(e.target.value)} disabled={busy} maxLength={500} rows={2}
          placeholder="The bridge is shut and it's chucking it down"
          className="rounded-xl bg-bg border border-line text-ink p-3 text-[15px] resize-none" />
        <button type="submit" disabled={busy || !text.trim()} className="min-h-[44px] rounded-[14px] bg-red text-bg text-[15px] font-bold border-0">Tell the Gaffer</button>
      </form>
      {busy && <div className="thinking text-sm text-lime">Gaffer’s looking at the bench…</div>}
    </aside>
  )
}
