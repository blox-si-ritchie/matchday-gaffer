"""Matchday Gaffer. Strands agent for Amazon Bedrock AgentCore Runtime, traced in Langfuse.

Local:  python agent.py      then POST JSON to http://localhost:8080/invocations
Env:    BEDROCK_MODEL_ID, AWS_REGION, OTEL_EXPORTER_OTLP_ENDPOINT, OTEL_EXPORTER_OTLP_HEADERS,
        LANGFUSE_PUBLIC_KEY, LANGFUSE_SECRET_KEY, LANGFUSE_BASE_URL, CH_HOST, CH_USER, CH_PASSWORD
"""
import base64, json, logging, os, urllib.request, uuid
from bedrock_agentcore.runtime import BedrockAgentCoreApp
from strands import Agent, tool
from strands.models import BedrockModel
from strands.telemetry import StrandsTelemetry
from opentelemetry import trace
import data, engine

app = BedrockAgentCoreApp()
if os.getenv("OTEL_EXPORTER_OTLP_ENDPOINT"):
    StrandsTelemetry().setup_otlp_exporter()

# One AgentCore session = one fan, so this lives as long as the session does.
S = {}

def fresh() -> None:
    S.clear(); S.update(state=engine.new_state(), offers=[], pending=False, id=str(uuid.uuid4()), seq=0, trace=None, feed=[])

fresh()


def safely(fn, *a):
    """ClickHouse logging and Langfuse scoring must never break the fan's journey."""
    try: return fn(*a)
    except Exception as e: logging.warning("%s failed: %s", getattr(fn, "__name__", "call"), e)

def remember(event: str, before: int, after: int) -> None:
    S["seq"] += 1
    safely(data.log_event, S["id"], S["seq"], S["state"]["now"], event, before, after)

_lf = None

def score(name: str, value: float, comment: str = "", session: bool = False) -> None:
    """Mark the Gaffer's last call (or, with session=True, the whole journey) in Langfuse, with the SDK's create_score."""
    global _lf
    pk, sk = os.getenv("LANGFUSE_PUBLIC_KEY"), os.getenv("LANGFUSE_SECRET_KEY")
    if not (pk and sk and (S["trace"] or session)): return
    def send():
        global _lf
        if _lf is None:
            from langfuse import Langfuse
            from opentelemetry.sdk.trace import TracerProvider
            # tracing must stay on or create_score is a no-op; a private provider keeps Langfuse off the global one Strands exports through
            _lf = Langfuse(public_key=pk, secret_key=sk, host=os.getenv("LANGFUSE_BASE_URL", "https://cloud.langfuse.com"), tracer_provider=TracerProvider())
        target = {"session_id": S["id"]} if session else {"trace_id": S["trace"]}      # trace scores roll up to the session via the trace
        _lf.create_score(**target, name=name, value=float(value), data_type="NUMERIC", comment=comment)
        _lf.flush()
    safely(send)

SYSTEM = """You are the Gaffer: a calm, funny football manager getting ONE fan to their seat by kick-off at 20:00.
When something goes wrong:
1. Call report_disruption. Work out which leg it hits and a sensible delay from the fan's words.
   Legs: travel (district, rail, bus, cab), meet (pint, quick, halftime), gate (t14, t16), seat.
   Use option "any" only if it hits every way of doing that leg. Closed or cancelled means 25+ minutes.
2. Call get_substitutes. Compare chance, cost and what the fan gives up.
   If it is a travel problem on the District line, also call what_did_fans_do and quote one number from it.
   An injury, sore foot, pushchair or step-free need is a disruption too: never ask the fan how slow they are.
   Estimate it yourself (about 10 minutes, uncertainty 5) on the legs still ahead: travel if it has not started, otherwise gate.
   No step-free data exists, so say you have assumed lifts and ramps add time.
   Only the [Now] line says whether a sub is waiting for approval. Trust it over anything said earlier.
3. Call make_substitution with your pick. If the tool says the fan must approve, recommend it and stop.
4. If a change affects mates or the meeting point, call draft_text_to_mates.
When a message is "[ALERT] Live feed update", call check_live_feed first: it already records the closures and
delays and returns what they did to the fan's odds. If no event affects the fan's plan, say nothing changes,
keep the plan and stop. Otherwise go to step 2. A closed or cancelled option is never offered again.
If the fan is on board a train that has broken down, the subs already include getting off at the next stop.
Never work out times, odds or prices yourself: quote only what tools return. If the fan reports a safety
problem, tell them to follow stewards or call 999 first. Reply in 2 short sentences, plain English."""


@tool
def get_journey() -> str:
    """Current plan, timeline and chance of being seated by kick-off."""
    return json.dumps(engine.forecast(S["state"]))

@tool
def report_disruption(leg: str, extra_min: float, why: str, option: str = "any", uncertainty_min: float = 4) -> str:
    """Record a problem. leg: travel|meet|gate|seat. option: the affected choice in that leg, or "any".
    extra_min: expected delay in minutes. why: short plain-English reason."""
    r = engine.add_disruption(S["state"], leg, extra_min, uncertainty_min, option, why)
    S["offers"] = []
    remember(why, r["before"], r["after"])
    return json.dumps(r)

# Judge's panel events: kind + target -> the leg and options they hit. Durations here are demo data.
FEED = {"train": ("travel", {"district": ["district"], "rail": ["rail"], "bus": ["bus"]}),
        "gate": ("gate", {"t14": ["t14"], "t16": ["t16"]}),
        "food": ("meet", {"pbar": ["pint", "quick"]})}

def apply_event(ev: dict) -> dict:
    """Code, not the model, turns a live feed event into closures and delays."""
    leg, targets = FEED[ev["kind"]]; opts = targets[ev["target"]]; st = S["state"]
    live = [x for x in engine.forecast(st)["timeline"] if x["status"] == "next"]
    affects = st["plan"][leg] in opts and any(x["leg"] == leg for x in live)
    why = ev.get("text") or f"{ev['target']} {ev['status']}"
    if ev["status"] in ("closed", "cancelled"):
        r = engine.close(st, leg, opts, why)
    elif not affects:
        before = engine.forecast(st)["chance_pct"]; r = dict(before=before, after=before)
    else:
        if ev["status"] == "broken_down" and leg == "travel" and live and live[0]["leg"] == "travel" and live[0]["option"] == st["plan"]["travel"]:
            st["on_board"] = st["plan"]["travel"]
        mins = float(ev.get("minutes") or 15)
        r = engine.add_disruption(st, leg, mins, max(3, mins / 3), st["plan"][leg], why)
    if affects: S["offers"] = []                          # an event that misses the plan leaves pending subs alone
    S["alert_hit"] = S.get("alert_hit") or affects
    remember(why, r["before"], r["after"])
    return dict(event=why, affects_your_plan=affects, chance_before=r["before"], chance_after=r["after"],
                on_board=bool(st.get("on_board")), closed_never_offered=[o for l, o in st["closed"]])

@tool
def check_live_feed() -> str:
    """Read new events from the live matchday feed (trains, gates, pubs). Records them and returns their effect on the fan."""
    new, S["feed"] = S["feed"], []
    if not new: return "No new events."
    return json.dumps([apply_event(e) for e in new])

@tool
def get_substitutes() -> str:
    """Up to 3 other plans still possible, with chance, extra cost and change in matchday joy."""
    S["offers"] = engine.substitutes(S["state"])
    return json.dumps(S["offers"])

@tool
def what_did_fans_do() -> str:
    """District line problems only. What fans are doing tonight, and how it worked out for fans like this one in past seasons."""
    now = int(S["state"]["now"])
    return json.dumps(dict(tonight_last_15_min=data.crowd_choice(now), past_matches_fans_at_my_pace=data.fans_like_me(now)))

def make_sub(sub: dict) -> dict:
    before = engine.forecast(S["state"])["chance_pct"]
    f = engine.apply_plan(S["state"], sub["plan"]); S["offers"], S["pending"] = [], False
    remember("Sub: " + ", ".join(sub["changes"]), before, f["chance_pct"])
    score("chance_regained", f["chance_pct"] - before, ", ".join(sub["changes"]))
    return f

@tool
def make_substitution(sub_id: int) -> str:
    """Switch to a substitute plan. Free swaps with nothing lost happen at once; anything else needs the fan's OK."""
    sub = next((o for o in S["offers"] if o["id"] == sub_id), None)
    if not sub: return "Unknown id. Call get_substitutes first."
    if sub["extra_cost"] > 0 or sub["joy_change"] < 0:      # enforced in code, not left to the prompt
        S["pending"] = True
        return f"FAN MUST APPROVE: costs £{sub['extra_cost']} more, joy {sub['joy_change']}. Recommend it and stop."
    return json.dumps(make_sub(sub))

@tool
def draft_text_to_mates(message: str) -> str:
    """Draft a short text for the fan to send to Priya and Tom. It is never sent automatically."""
    S["draft"] = message
    return "Draft shown to the fan."


TOOLS = [get_journey, check_live_feed, report_disruption, get_substitutes, what_did_fans_do, make_substitution, draft_text_to_mates]
_agent = None

def gaffer() -> Agent:
    global _agent
    if _agent is None:
        kw = {"model_id": os.environ["BEDROCK_MODEL_ID"]} if os.getenv("BEDROCK_MODEL_ID") else {}
        _agent = Agent(model=BedrockModel(region_name=os.getenv("AWS_REGION", "us-west-2"), **kw),
                       system_prompt=SYSTEM, tools=TOOLS, callback_handler=None,
                       trace_attributes={"langfuse.trace.name": "matchday-reroute", "langfuse.trace.tags": ["matchday-gaffer"]})
    return _agent

def view(reply: str = "") -> dict:
    return dict(reply=reply, forecast=engine.forecast(S["state"]), offers=S["offers"], needs_approval=S["pending"],
                draft=S.get("draft"), session_id=S["id"], plan_no=S["state"].get("plan_no", 1), plan_changes=S["state"].get("changes", []), minute=int(S["state"]["now"]), history=S["state"]["history"], now=engine.clock(S["state"]["now"]))


@app.entrypoint
def invoke(payload: dict) -> dict:
    """actions: reset | view | advance | choose {sub_id} | say {text}"""
    global _agent
    a = payload.get("action", "say")
    if a == "reset":
        fresh(); _agent = None
        c = engine.forecast(S["state"])["chance_pct"]; remember("Front door", c, c)
        return view("Boots on. Leave at 18:35 and you're in your seat with time to spare.")
    if a == "view": return view()
    if a == "advance":
        left = [x for x in engine.forecast(S["state"])["timeline"] if x["status"] == "next"]
        if not left: return view("You're in your seat. Enjoy it.")
        before = engine.forecast(S["state"])["chance_pct"]; f = engine.advance(S["state"])
        remember(left[0]["label"], before, f["chance_pct"])
        if len(left) == 1:
            made = S["state"]["now"] <= engine.KICKOFF
            score("made_kickoff", int(made), f"Seated {engine.clock(S['state']['now'])}")
            score("journey_made_kickoff", int(made), f"Seated {engine.clock(S['state']['now'])}", session=True)
            return view(f"Seated at {engine.clock(S['state']['now'])}. " + ("Told you." if made else "That one's on me."))
        return view()
    if a == "choose":                                        # the fan's tap IS the approval
        sub = next((o for o in S["offers"] if o["id"] == payload.get("sub_id")), None)
        if not sub: return view("That option has gone. Ask me again.")
        f = make_sub(sub)
        return view(f"Sub made. You're seated at {f['seated_at']}, {f['chance_pct']}% to make kick-off.")
    S["prev_offers"] = (S["offers"], S["pending"], S.get("draft"))   # restored if an alert turns out not to touch the plan
    S["draft"] = None
    if a == "alert":                                         # judge's panel: the model only hears that something happened
        ev = payload.get("event") or {}
        if ev.get("kind") not in FEED or ev.get("target") not in FEED[ev["kind"]][1]: return view("I didn't catch that alert.")
        S["feed"].append(ev); S["alert_hit"] = False; msg = "[ALERT] Live feed update"
    else:
        text = str(payload.get("text", ""))[:500]
        if not text: return view("Tell me what's gone wrong.")
        msg = f"Fan says: {text}"
    with trace.get_tracer("matchday-gaffer").start_as_current_span("matchday-reroute") as span:
        S["trace"] = format(span.get_span_context().trace_id, "032x")
        span.set_attribute("session.id", S["id"]); span.set_attribute("langfuse.session.id", S["id"])   # one Langfuse session per journey
        waiting = "a sub is waiting for the fan's OK" if S["pending"] else "nothing is waiting for approval"
        reply = str(gaffer()(f"[Now {engine.clock(S['state']['now'])} | Plan {S['state'].get('plan_no', 1)} | {waiting}] {msg}"))
    if a == "alert" and not S.get("alert_hit"): S["offers"], S["pending"], S["draft"] = S["prev_offers"]   # untouched plan: nothing changes
    return view(reply)


if __name__ == "__main__":
    app.run()
