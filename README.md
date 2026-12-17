# Matchday Gaffer

Gets one fan from their front door to their seat by kick-off, and makes a substitution when the day breaks.

> Every plan survives until the District line. The Gaffer reforecasts your matchday and makes the sub.

The model makes the call, code does the maths, and it never spends your money without asking.

## Layout

| Path | What it is |
|---|---|
| `apps/web` | The phone app, all eight screens: React + TypeScript + Vite + Tailwind |
| `services/gaffer` | The Strands agent for Bedrock AgentCore (`agent.py`), journey maths (`engine.py`), the ClickHouse layer (`data.py`, `schema.sql`, `seed.sql`), the FastAPI backend for the app (`api.py`) and the demo test (`test_agent.py`) |
| `docs` | The spec, with the demo script in §11 (`SPEC.md`), and the AWS teardown list (`AWS-CHANGES.md`) |

**Stack:** Amazon Bedrock (Claude Sonnet) · Bedrock AgentCore · Strands Agents · ClickHouse Cloud · Langfuse · FastAPI · React

## Run

Keys go in `.env` at the repo root. It is gitignored; see `docs/SPEC.md` §9 for the variables.

```bash
make venv     # .venv with Python 3.12 and the service requirements
make setup    # wipe and rebuild the gaffer database on ClickHouse Cloud
make test     # the demo journey end to end; prints ok
make agent    # the Gaffer agent on :8080
make api      # the app's API on :8001
make web      # the phone app on :5174
```

Run `agent`, `api` and `web` in three terminals. `make help` lists every target.

On a phone on the same wifi, open `http://<Mac IP>:5174` (`ipconfig getifaddr en0` gives the IP). Venue wifi often blocks devices from reaching each other; a phone hotspot avoids that.

---

All travel times and prices are demo data. All fans are synthetic.
