"""Matchday Gaffer. Matchday journey engine.

Pure Python, no dependencies. The model decides; this file does ALL the maths.
Every duration and price below is MOCK demo data.
"""
from __future__ import annotations
from copy import deepcopy
from itertools import product
from math import erf, sqrt

KICKOFF = 20 * 60          # minutes after midnight
CLOSED_MIN = 90            # a closed option in the plan is as good as a missed kick-off
OFF_AT_NEXT_STOP = (6, 2)  # broken down on board: minutes to get off before any switch
LEG_ORDER = ["travel", "meet", "gate", "seat"]

# option: steps = [(label, mean_min, sd_min)], cost in GBP, joy = 0-10 (what the fan cares about)
OPTIONS = {
    "travel": {
        "district": dict(label="District line to Putney Bridge, walk through Bishops Park", cost=3, joy=3,
                         steps=[("Walk to station", 8, 1), ("District line", 18, 3), ("Walk to the Cottage", 15, 2)]),
        "rail": dict(label="Train to Putney, walk over the bridge", cost=4, joy=2,
                     steps=[("Walk to station", 8, 1), ("Train via Clapham Junction", 30, 5), ("Walk over Putney Bridge", 25, 2)]),
        "bus": dict(label="Bus to Putney Bridge, then walk", cost=2, joy=1,
                    steps=[("Walk to stop", 8, 1), ("Bus", 42, 9), ("Walk to the Cottage", 15, 2)]),
        "cab": dict(label="Cab to Fulham Palace Road", cost=24, joy=2,
                    steps=[("Walk to pick-up", 8, 1), ("Cab", 30, 7), ("Walk to the Cottage", 6, 1)]),
    },
    "meet": {
        "pint": dict(label="Pint with Priya and Tom at P Bar", cost=7, joy=10, steps=[("Pint with mates", 25, 3)]),
        "quick": dict(label="Quick half with Priya and Tom at P Bar", cost=4, joy=7, steps=[("Quick half", 12, 2)]),
        "halftime": dict(label="Meet at half-time, drinks pre-ordered", cost=7, joy=5, steps=[("Straight past the bar", 0, 0)]),
    },
    "gate": {
        "t14": dict(label="Turnstiles 14-15", cost=0, joy=0, steps=[("Turnstiles 14-15", 6, 2)]),
        "t16": dict(label="Turnstiles 16-17", cost=0, joy=0, steps=[("Walk round to 16-17", 3, 1), ("Turnstiles 16-17", 4, 1)]),
    },
    "seat": {"seat": dict(label="Putney End, your seat", cost=0, joy=0, steps=[("Find your seat", 4, 1)])},
}


def clock(m: float) -> str:
    m = int(round(m)); return f"{m // 60:02d}:{m % 60:02d}"


def new_state(leave: int = 18 * 60 + 35, budget: float = 40) -> dict:
    return dict(now=leave, done_steps=0, budget=budget, spent=0.0,
                plan=dict(travel="district", meet="pint", gate="t14", seat="seat"),
                disruptions=[], history=[], closed=[], on_board=None, plan_no=1, changes=[])


def _steps(state: dict, plan: dict) -> list[dict]:
    out = []
    for leg in LEG_ORDER:
        steps = OPTIONS[leg][plan[leg]]["steps"]
        longest = max(steps, key=lambda s: s[1])[0]
        for label, mean, sd in steps:
            for d in state["disruptions"]:
                # a delay lands once per leg, on its longest step; a skipped leg (0 min) can't be delayed
                if d["leg"] == leg and d["option"] in (plan[leg], "any") and label == longest and mean > 0:
                    mean += d["extra_min"]; sd = sqrt(sd ** 2 + d["extra_sd"] ** 2)
            if [leg, plan[leg]] in state.get("closed", []) and label == longest and mean > 0:
                mean += CLOSED_MIN; label += " (closed)"
            if leg == "travel" and state.get("on_board") not in (None, plan[leg]) and label == steps[1][0]:
                mean += OFF_AT_NEXT_STOP[0]; sd = sqrt(sd ** 2 + OFF_AT_NEXT_STOP[1] ** 2); label = "Off at the next stop, then " + label.lower()
            out.append(dict(leg=leg, option=plan[leg], label=label, mean=mean, sd=sd))
    return out


def forecast(state: dict, plan: dict | None = None) -> dict:
    """Timeline plus chance of being in the seat by kick-off, from where the fan is now."""
    plan = plan or state["plan"]
    t, var, line = state["now"], 0.0, []
    for i, s in enumerate(_steps(state, plan)):
        if i < state["done_steps"]:
            line.append({**s, "status": "done"}); continue
        start = t; t += s["mean"]; var += s["sd"] ** 2
        line.append({**s, "status": "next", "start": clock(start), "end": clock(t)})
    sd = sqrt(var)
    slack = KICKOFF - t
    p = 0.5 * (1 + erf(slack / (sd * sqrt(2)))) if sd else float(slack >= 0)
    return dict(plan=plan, seated_at=clock(t), slack_min=round(slack, 1),
                chance_pct=max(1, min(99, round(p * 100))),
                cost=sum(OPTIONS[l][plan[l]]["cost"] for l in LEG_ORDER),
                joy=sum(OPTIONS[l][plan[l]]["joy"] for l in LEG_ORDER), timeline=line)


def add_disruption(state: dict, leg: str, extra_min: float, extra_sd: float = 3,
                   option: str = "any", why: str = "") -> dict:
    """Record something going wrong. Returns before/after forecasts."""
    if leg not in LEG_ORDER: raise ValueError(f"leg must be one of {LEG_ORDER}")
    if option != "any" and option not in OPTIONS[leg]: raise ValueError(f"option must be 'any' or one of {list(OPTIONS[leg])}")
    if not 0 <= extra_min <= 180: raise ValueError("extra_min must be 0-180")
    before = forecast(state)
    state["disruptions"].append(dict(leg=leg, option=option, extra_min=extra_min, extra_sd=extra_sd, why=why))
    after = forecast(state)
    state["history"].append(dict(at=clock(state["now"]), event=why, before=before["chance_pct"], after=after["chance_pct"]))
    return dict(before=before["chance_pct"], after=after["chance_pct"], seated_at=after["seated_at"])


def close(state: dict, leg: str, options: list[str], why: str) -> dict:
    """Something is closed or cancelled. It is never offered again; if it is in the plan, the plan collapses."""
    before = forecast(state)
    for o in options:
        if [leg, o] not in state.setdefault("closed", []): state["closed"].append([leg, o])
    after = forecast(state)
    state["history"].append(dict(at=clock(state["now"]), event=why, before=before["chance_pct"], after=after["chance_pct"]))
    return dict(before=before["chance_pct"], after=after["chance_pct"], seated_at=after["seated_at"])


def substitutes(state: dict, limit: int = 3) -> list[dict]:
    """Best different plans still possible from here, each with its trade-offs against the current plan."""
    cur, steps = forecast(state), _steps(state, state["plan"])
    started = {s["leg"] for s in steps[:state["done_steps"]]}
    done_travel = sum(1 for s in steps[:state["done_steps"]] if s["leg"] == "travel")
    choices = []
    for leg in LEG_ORDER:
        # after the first step (the walk to the station) travel can still change; later legs lock once started
        locked = leg in started and not (leg == "travel" and done_travel == 1)
        choices.append([state["plan"][leg]] if locked else list(OPTIONS[leg]))
    found = []
    for combo in product(*choices):
        plan = dict(zip(LEG_ORDER, combo))
        if plan == state["plan"]: continue
        if any([l, plan[l]] in state.get("closed", []) for l in LEG_ORDER): continue   # never offer what is closed
        f = forecast(state, plan)
        if f["cost"] > state["budget"]: continue
        changes = [OPTIONS[l][plan[l]]["label"] for l in LEG_ORDER if plan[l] != state["plan"][l]]
        found.append(dict(plan=plan, changes=changes, chance_pct=f["chance_pct"], seated_at=f["seated_at"],
                          extra_cost=f["cost"] - cur["cost"], joy_change=f["joy"] - cur["joy"],
                          _score=min(f["chance_pct"], 95) + 2.5 * f["joy"] - 0.5 * f["cost"] - 2 * len(changes)))
    # never offer a plan that will probably miss kick-off, unless nothing better exists
    found = [x for x in found if x["chance_pct"] >= 60] or found
    found.sort(key=lambda x: -x["_score"])
    # show real alternatives: at most one option per (travel, meet) pair
    out, seen = [], set()
    for x in found:
        k = (x["plan"]["travel"], x["plan"]["meet"])
        if k in seen: continue
        seen.add(k); x.pop("_score"); out.append({"id": len(out) + 1, **x})
        if len(out) == limit: break
    return out


def apply_plan(state: dict, plan: dict) -> dict:
    for l in LEG_ORDER:
        if plan.get(l) not in OPTIONS[l]: raise ValueError(f"bad option for {l}: {plan.get(l)}")
    old = state["plan"]; before = forecast(state); state["plan"] = deepcopy(plan); after = forecast(state)
    state["plan_no"] = state.get("plan_no", 1) + 1          # every plan is numbered, with what changed
    state["changes"] = [f"{OPTIONS[l][old[l]]['label']} -> {OPTIONS[l][plan[l]]['label']}" for l in LEG_ORDER if plan[l] != old[l]]
    state["history"].append(dict(at=clock(state["now"]), event=f"Plan {state['plan_no']}", before=before["chance_pct"], after=after["chance_pct"]))
    return after


def advance(state: dict) -> dict:
    """Demo control: complete the next step of the journey."""
    steps = _steps(state, state["plan"])
    if state["done_steps"] < len(steps):
        state["now"] += steps[state["done_steps"]]["mean"]; state["done_steps"] += 1
    return forecast(state)


if __name__ == "__main__":
    def show(t, f): print(f"{t:<34}{f['chance_pct']:>3}%  seated {f['seated_at']}  £{f['cost']}")
    def subs(s):
        for x in substitutes(s): print("   sub", x["id"], x["changes"], f"{x['chance_pct']}%", f"£{x['extra_cost']:+}", f"joy {x['joy_change']:+}")
    s = new_state(); show("Plan", forecast(s))
    show("At the station", advance(s))
    print("District line suspended", add_disruption(s, "travel", 25, 8, "district", why="District line suspended")); subs(s)
    show("Took sub 1", apply_plan(s, substitutes(s)[0]["plan"]))
    advance(s); show("Off the train or cab", advance(s))
    print("Turnstiles slow", add_disruption(s, "gate", 18, 4, "t14", why="Turnstiles 14-15 slow")); subs(s)
    show("Took sub 1", apply_plan(s, substitutes(s)[0]["plan"]))
    for name, a in {"Mate 20 min late": ("meet", 20, 5, "any"), "Closed gate": ("gate", 30, 5, "t14"), "Station evacuated": ("travel", 40, 10, "district")}.items():
        s = new_state(); advance(s); print(name, add_disruption(s, *a, why=name)); subs(s)
