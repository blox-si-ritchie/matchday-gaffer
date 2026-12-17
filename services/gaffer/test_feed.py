"""Live feed: closures, on-board breakdowns and events that miss the plan. Scripted model, no AWS needed."""
import agent
from strands import Agent
from test_agent import Scripted   # also re-runs the main demo test

def alert(turns, **ev):
    agent._agent = Agent(model=Scripted(turns), tools=agent.TOOLS, callback_handler=None)
    return agent.invoke({"action": "alert", "event": ev})

# 1+2. District line closed at the station: plan collapses, the District line is never offered again.
agent.invoke({"action": "reset"}); agent.invoke({"action": "advance"})
r = alert([("check_live_feed", {}), ("get_substitutes", {}), ("make_substitution", dict(sub_id=1)), "Line's shut. Train?"],
          kind="train", target="district", status="closed", text="District line closed")
assert r["forecast"]["chance_pct"] < 10 and r["offers"] and r["needs_approval"], r
assert all(o["plan"]["travel"] != "district" for o in r["offers"]), r["offers"]
# 4. Turnstiles 16-17 closed: not on the plan, nothing changes.
before, offers, pending, draft = r["forecast"]["plan"], r["offers"], r["needs_approval"], r["draft"]
r = alert([("check_live_feed", {}), "Nothing changes, you're on 14-15."], kind="gate", target="t16", status="closed", text="Turnstiles 16-17 closed")
# the plan stays, and the District subs still waiting for approval are not lost
assert r["forecast"]["plan"] == before and r["offers"] == offers and r["needs_approval"] == pending and r["draft"] == draft, r
# 3. Broken down on board: switching costs getting off at the next stop.
agent.invoke({"action": "reset"}); agent.invoke({"action": "advance"})
r = alert([("check_live_feed", {}), ("get_substitutes", {}), "Off at the next stop and grab a cab."],
          kind="train", target="district", status="broken_down", minutes=30, text="District line train broken down")
assert agent.S["state"]["on_board"] == "district" and r["offers"], r
f = agent.engine.forecast(agent.S["state"], r["offers"][0]["plan"])
assert any(s["label"].startswith("Off at the next stop") for s in f["timeline"]), f["timeline"]
# 2. P Bar closed: pint and quick half never offered again.
agent.invoke({"action": "reset"})
r = alert([("check_live_feed", {}), ("get_substitutes", {}), "P Bar's shut. Meet at half-time."], kind="food", target="pbar", status="closed", text="P Bar closed")
assert r["offers"] and all(o["plan"]["meet"] == "halftime" for o in r["offers"]), r["offers"]
print("feed ok")
