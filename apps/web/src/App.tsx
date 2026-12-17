import { useCallback, useEffect, useRef, useState } from 'react'
import { act, get, type Action, type FeedEvent, type Stats, type View } from './api'
import { NextMatch } from './screens/NextMatch'
import { MarchScreen } from './screens/March'
import { SubScreen } from './screens/Sub'
import { TrackScreen } from './screens/Track'
import { GamesScreen } from './screens/Games'
import { PubsScreen } from './screens/Pubs'
import { LeagueScreen } from './screens/League'
import { GafferScreen } from './screens/Gaffer'
import { BreakIt } from './components/BreakIt'

export type Screen = 'next' | 'games' | 'league' | 'gaffer' | 'march' | 'sub' | 'pubs' | 'track'
export const MATCH_SCREENS: Screen[] = ['march', 'sub', 'pubs', 'track']

export interface Ctx {
  view: View | null; busy: boolean; error: string | null
  go: (s: Screen) => void
  send: (a: Action, extra?: { text?: string; sub_id?: number; event?: FeedEvent }) => Promise<View | null>
  stats: Stats | null
}

// crypto.randomUUID only exists on https or localhost; a phone on http://<LAN IP> has to fall back.
const newId = () => (globalThis.crypto && 'randomUUID' in crypto) ? crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16) })

export default function App() {
  const sessionId = useRef<string>(newId())
  const [screen, setScreen] = useState<Screen>('next')
  const [view, setView] = useState<View | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [stats, setStats] = useState<Stats | null>(null)

  const refreshStats = useCallback(() => { get<Stats>('/api/stats').then(setStats).catch(() => {}) }, [])

  const send = useCallback(async (a: Action, extra: { text?: string; sub_id?: number; event?: FeedEvent } = {}) => {
    setBusy(true); setError(null)
    try {
      const v = await act(sessionId.current, a, extra)
      setView(v); refreshStats(); return v
    } catch {
      setError('The Gaffer lost signal. Try again.'); return null
    } finally { setBusy(false) }
  }, [refreshStats])

  // Opens on Next match: a fresh journey for this fan.
  const started = useRef(false)
  useEffect(() => { if (!started.current) { started.current = true; send('reset') } }, [send])

  const go = useCallback((s: Screen) => { setScreen(s); window.scrollTo(0, 0) }, [])
  const ctx: Ctx = { view, busy, error, go, send, stats }
  const inMatch = MATCH_SCREENS.includes(screen)

  // When the Gaffer comes back with offers, open the sub screen.
  const lastOffers = useRef(0)
  useEffect(() => {
    const n = view?.offers.length ?? 0
    if (n > 0 && lastOffers.current === 0 && screen === 'march') setScreen('sub')
    lastOffers.current = n
  }, [view, screen])

  return (
    <div className="min-h-screen flex flex-wrap justify-center items-start gap-8 py-6 px-4 max-sm:p-0 max-sm:gap-0">
      <div className="w-[390px] h-[844px] flex-none flex flex-col bg-bg rounded-[28px] overflow-hidden border border-line relative max-sm:w-full max-sm:h-[100dvh] max-sm:rounded-none max-sm:border-0"
        style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
        {screen === 'next' && <NextMatch {...ctx} />}
        {screen === 'march' && <MarchScreen {...ctx} />}
        {screen === 'sub' && <SubScreen {...ctx} />}
        {screen === 'track' && <TrackScreen {...ctx} />}
        {screen === 'games' && <GamesScreen {...ctx} />}
        {screen === 'pubs' && <PubsScreen {...ctx} />}
        {screen === 'league' && <LeagueScreen {...ctx} />}
        {screen === 'gaffer' && <GafferScreen {...ctx} />}
      </div>
      {inMatch && <BreakIt {...ctx} />}
    </div>
  )
}
