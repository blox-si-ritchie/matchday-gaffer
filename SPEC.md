# Matchday Gaffer

Build spec for Cursor. AWS table, Cottage Clásico hack, 17 Dec 2026. Solo build.
**Submit by 17:45. Judging is at 17:45, two minutes, no slides.**

## 1. What it is
An agent that gets one fan from their front door to their seat, and makes a substitution when the day breaks.
Line to say: *"Every plan survives until the District line. The Gaffer reforecasts your matchday and makes the sub."*

Brief → answer:
- Agent + companion front end → Strands agent on AgentCore, phone-shaped React screen
- Front door to seat → one timeline: travel, mates, turnstile, seat
- Reroutes when it goes wrong → free swaps happen at once; anything that costs money or joy needs the fan's tap
- AWS's wish (recover mid-journey) → the judge breaks it themselves, live
- Langfuse → every disruption, option and choice is a traced step
- ClickHouse → every fan position and journey step, read back by the live map and the agent

## 2. Already built and tested (do not rewrite)
| File | What it does |
|---|---|
| `engine.py` | Options, odds, disruptions, subs. All the maths |
| `agent.py` | The Gaffer: Strands agent, 6 tools, AgentCore entrypoint, Langfuse scores |
| `schema.sql`, `seed.sql` | ClickHouse tables, views and data generator (about 53 million rows) |
| `data.py` | One function per screen. All the SQL |
| `api.py` | FastAPI for the React app |
| `test_agent.py` | The full demo journey with a scripted model. Run after every change |

Tested on an embedded ClickHouse with a stand-in model. Not yet run on ClickHouse Cloud, Bedrock, AgentCore or Langfuse, so connect those first.
Still to build: the React app, all eight screens, in `./web`.

## 3. Architecture
```
React (phone) ─▶ api.py ─┬─ /api/act ─▶ AgentCore (agent.py + engine.py + data.py) ─▶ Bedrock model
                         │                    ├─ ClickHouse: what did other fans do? + tonight's track
                         │                    └─ Langfuse: trace every reroute, then score it
                         └─ /api/march, pubs, games, league… ─▶ ClickHouse
```
- **Bedrock** is the brain: it reads "the tube's off", picks tools and chooses the sub.
- **AgentCore** is where the agent runs: one session = one fan at one match.
- **ClickHouse** is the memory of every fan. **Langfuse** is the record of every call the Gaffer makes.
- The browser never holds keys. If `AGENT_ARN` is not set, `api.py` uses the agent at `localhost:8080`. 
- No-wifi database fallback: `docker run -d -p 8123:8123 -e CLICKHOUSE_PASSWORD=gaffer clickhouse/clickhouse-server`, then `CH_HOST=localhost CH_PORT=8123 CH_SECURE=false CH_PASSWORD=gaffer` and `python data.py setup`. Not tested yet.
- If `CH_HOST` is not set, `data.py` uses an embedded ClickHouse (`pip install chdb`). Only one program can open it at a time, so it is for running tests, not for the demo.

## 4. API: `POST /api/act`
Request: `{session_id, action, text?, sub_id?}` where action = `reset | view | advance | say | choose`.
- Already written in `api.py`. In React, make `session_id` with `crypto.randomUUID()` (AgentCore needs at least 33 characters) and keep it for the whole journey, because the agent's state lives in that session.
- The `session_id` that comes back in the response is a different one. Use it for `/api/track/{session_id}`.
- Use the response's `minute` for `/api/march?minute=` and `/api/pubs?minute=`, so the crowd matches the fan's clock.

Response:
```ts
interface View {
  reply: string; now: string; minute: number; session_id: string; needs_approval: boolean; draft: string | null;
  forecast: { plan: Record<string,string>; seated_at: string; slack_min: number; chance_pct: number; cost: number; joy: number;
    timeline: { leg: string; option: string; label: string; mean: number; sd: number; status: 'done'|'next'; start?: string; end?: string }[] };
  offers: { id: number; changes: string[]; chance_pct: number; seated_at: string; extra_cost: number; joy_change: number; plan: Record<string,string> }[];
  history: { at: string; event: string; before: number; after: number }[];
}
```

## 5. All eight screens
Mockup: https://claude.ai/artifact/Hezsu1pcF8Wci6h5yy8zfa
Build them in this order, and finish each one before starting the next. 1 to 4 are the demo, and 5 to 8 can be thinner.

| Order | Screen | Data | What matters |
|---|---|---|---|
| 1 | **Next match** (opens here) | `act: reset` | Ticket, huge odds, leave by 18:35, "Start the march" |
| 2 | **The march** | `act`, `/api/march` | Section 6. Live dots and the odds |
| 3 | **The sub** | `act: say`, `choose` | Substitution board: old odds in red, new odds in lime |
| 4 | **Your track** | `/api/track/{id}` | The odds line for tonight, "From 5% to 98%" |
| 5 | **Games** | `/api/games` | Upcoming and Been to |
| 6 | **Pubs** | `/api/pubs` | Fans, home/away split, bar wait |
| 7 | **League** | `/api/league` | Best comeback, furthest, finest cut, on time; stand v stand |
| 8 | **The Gaffer** | `/api/gaffer` | Forecast error falling match by match, what he has learnt |

- Next, Games, League and Gaffer share one menu. **Start the march opens that one match**, and the menu changes to March, Pubs and Track. The back arrow returns to Next match.
- Show the numbers the API returns. They won't match the mockup's, which were made up.
- Footer on every data screen, from `/api/stats`: real row count and query time. Never hard-code them.

## 6. The march and the sub (React + TypeScript + Vite + Tailwind)
One page. Phone column 390px wide; on a laptop, put the "Break it" panel beside it.
Match the Matchday Gaffer mockup. Theme: bg `#0A0F1C`, card `#121A2B`, border `#22304A`, text `#E8EDF7`, muted `#93A0B8`,
lime `#C6F432`, amber `#FFB547`, red `#FF6B6B`. Space Grotesk headings, Inter body, JetBrains Mono numbers.

Top to bottom:
1. Header: back arrow, "Fulham v Visitors", clock (`now`), kick-off 20:00.
2. **Score card**: "Chance of making kick-off", huge number. Lime ≥80, amber 50–79, red <50. Animate between values. Under it: "Seated 19:51 · 9 min to spare".
3. **Live map**: the mockup's river, ground and park as SVG. Place each dot from `/api/march` along its route's path by `progress` (0 = home, 1 = seat). Named pins for mates only. Below it, the **Timeline**: steps with start times, done ones ticked and dimmed. Replaced steps animate out, new ones slide in.
4. **The Gaffer says**: `reply` as a speech card. While waiting: "Gaffer's looking at the bench…".
5. **Sub cards** (open the sub screen) (`offers`): changes, chance, extra cost, "what you give up" (from joy_change), button "Make the sub" → `choose`. First card gets a lime border.
6. **Draft text** with a Copy button, if `draft` is set. Never send it.
7. **Break it** panel: District line suspended · Turnstiles 14-15 jammed · Tom's 20 minutes late · a free-text box "Tell the Gaffer what's gone wrong". Each sends `say` with plain English.
8. Controls: Next step (`advance`), Reset.
Footer: "Demo data for travel times and prices."

Disable inputs while a request is running. On an error show "The Gaffer lost signal. Try again." and keep the last view.

## 7. ClickHouse
```
python data.py setup     # wipes and rebuilds the gaffer database, all generated inside ClickHouse
python data.py check     # runs every screen's query and prints timings
```
Locally, setup took 15 seconds and every query ran in under 25 ms. Expect different timings on Cloud.

- `matches` (109), `fans` (8,000), `journeys` (about 680,000), `fan_positions` (about 52 million: each fan, each minute, each match).
- Two materialized views do the heavy lifting: `route_minute` (live crowd by route) and `fan_season` (the mates league).
- Tonight's fans are inserted as the demo clock moves (`fill_to`). Reset rewinds them to 18:15.
- Best query to show: `fans_like_me`. It asks what fans at your pace did in past matches when the tube was off, and how many made kick-off.
- All fans are synthetic. Strangers are only ever dots, and mates are the only names.

## 8. Langfuse
- Every reroute is one trace, `matchday-reroute`, with each tool call inside it.
- Two scores are sent automatically: `chance_regained` (points won back by the sub) and `made_kickoff` (1 or 0, at the seat).
- Show both in the demo. That is the "he gets marked after every match" line.

## 9. Run and deploy
```
pip install -r requirements.txt
python test_agent.py                      # needs CH_HOST set, or pip install chdb
python agent.py                           # terminal 1, port 8080
uvicorn api:app --port 8000               # terminal 2
cd web && npm run dev                     # terminal 3, proxy /api to :8000
```
First real test, with agent.py running:
```
curl -X POST localhost:8080/invocations -H 'Content-Type: application/json' -d '{"action":"say","text":"The District line is suspended"}'
```
It works if you get a reply and a list of `offers`.

`.env` (load it before each command, add it to `.gitignore` before the first commit, because the repo link gets submitted):
```
AWS_REGION=            # ask the AWS table
BEDROCK_MODEL_ID=      # ask the AWS table
AGENT_ARN=             # after deploying
CH_HOST=
CH_USER=default
CH_PASSWORD=
LANGFUSE_PUBLIC_KEY=
LANGFUSE_SECRET_KEY=
LANGFUSE_BASE_URL=https://cloud.langfuse.com
OTEL_EXPORTER_OTLP_ENDPOINT=https://cloud.langfuse.com/api/public/otel
OTEL_EXPORTER_OTLP_HEADERS=
```
- `OTEL_EXPORTER_OTLP_HEADERS`: copy the format from https://langfuse.com/integrations/frameworks/amazon-agentcore and keep `x-langfuse-ingestion-version=4`. If you get a 401, try `Authorization=Basic <base64 of publickey:secretkey>`.
- Deploy `agent.py`, `engine.py`, `data.py` and `requirements.txt` to AgentCore with the AWS table's route, or the toolkit in that guide.
- Set the same variables on AgentCore, plus `DISABLE_ADOT_OBSERVABILITY=true`. Without it, traces don't reach Langfuse.
- ClickHouse Cloud must accept connections from AgentCore as well as your laptop, so check its IP access list.

## 10. Build order
| By | Done |
|---|---|
| 15:55 | Agent answers from a real Bedrock model; `data.py setup` run on ClickHouse Cloud; first trace in Langfuse |
| 16:15 | Agent deployed on AgentCore |
| 16:45 | Screens 1 to 4 work end to end. **This alone is a full demo** |
| 17:15 | Screens 5 to 8. **Feature freeze, whatever state they are in** |
| 17:30 | Two full rehearsals, repo pushed, **form submitted** |

If AgentCore isn't working by 16:15, ask Stanley, Prachi or Nakul for help and carry on building against localhost.
If 5 to 8 run late, hide the unfinished ones from the menu. Don't show a broken screen.

Not building: logins, live travel data, real maps, payments, sending messages.

## 11. Two-minute demo
1. (15s) "I'm in my kitchen. Kick-off's at eight, I want a pint with my mates first." 96%, seated 19:51.
2. (10s) Next step: at the station.
3. (40s) "Go on, break my day." Judge presses District line suspended: **96% → 5%**. The Gaffer offers train and skip the pint (98%, £1 more) or cab and a quick half (99%, £18 more). Judge picks.
4. (25s) Walk on to the ground, jam turnstiles 14-15: **99% → 10% → 99%**. It's free, so the Gaffer just does it.
5. (20s) Langfuse: that decision, tool by tool, and its score. ClickHouse: real row count and the "fans like me" query.
6. (10s) "The model makes the call, code does the maths, and it never spends your money without asking."

The numbers above come from `engine.py` if the judge takes the train. The model estimates the delay from plain English, so they can move by a few points.
