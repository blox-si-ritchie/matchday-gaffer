export interface Step { leg: string; option: string; label: string; mean: number; sd: number; status: 'done' | 'next'; start?: string; end?: string }
export interface Forecast { plan: Record<string, string>; seated_at: string; slack_min: number; chance_pct: number; cost: number; joy: number; timeline: Step[] }
export interface Offer { id: number; changes: string[]; chance_pct: number; seated_at: string; extra_cost: number; joy_change: number; plan: Record<string, string> }
export interface View {
  reply: string; now: string; minute: number; session_id: string; needs_approval: boolean; draft: string | null; plan_no: number; plan_changes: string[];
  forecast: Forecast; offers: Offer[]; history: { at: string; event: string; before: number; after: number }[]
}
export type Action = 'reset' | 'view' | 'advance' | 'say' | 'choose' | 'alert'
export interface FeedEvent { kind: 'train' | 'gate' | 'food'; target: string; status: 'closed' | 'delayed' | 'cancelled' | 'broken_down'; minutes?: number; text: string }

export async function act(session_id: string, action: Action, extra: { text?: string; sub_id?: number; event?: FeedEvent } = {}): Promise<View> {
  const r = await fetch('/api/act', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ session_id, action, ...extra }) })
  if (!r.ok) throw new Error(`act ${r.status}`)
  return r.json()
}

export async function get<T>(path: string): Promise<T> {
  const r = await fetch(path)
  if (!r.ok) throw new Error(`${path} ${r.status}`)
  return r.json()
}

export interface Stats { rows: number; last_ms: number }
export interface March { clock: string; fans: number; routes: { route: string; team: string; fans: number }[]; dots: { route: string; team: string; progress: number }[]; mates: { name: string; route: string; progress: number }[] }
export interface TrackPoint { minute: number; event: string; chance_before: number; chance_after: number }
export interface Games { upcoming: { day: string; opponent: string; home: number; note: string }[]; been: { match_id: number; day: string; opponent: string; home: number; gf: number; ga: number; low_chance: number; in_time: number; miles: number }[]; totals: { games: number; miles: number; in_time: number } }
export interface Pub { pub: string; fans: number; home_pct: number; wait_min: number }
export interface League { mates: { name: string; games: number; miles: number; comeback: number; finest_min: number; on_time: number }[]; stands: { stand: string; on_time_pct: number }[] }
export interface Gaffer { errors: { n: number; err: number }[]; learnt: { who: string; what: string }[] }

export const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.round(m) % 60).padStart(2, '0')}`
export const oddsColour = (p: number) => (p >= 80 ? '#C6F432' : p >= 50 ? '#FFB547' : '#FF6B6B')
