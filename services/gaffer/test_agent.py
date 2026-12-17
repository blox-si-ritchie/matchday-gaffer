"""Runs the full agent loop with a scripted stand-in for Bedrock, so it needs no AWS access."""
import json, agent
from strands import Agent
from strands.models import Model

class Scripted(Model):
    def __init__(self, turns): self.turns = turns
    def update_config(self, **k): pass
    def get_config(self): return {}
    def structured_output(self, *a, **k): raise NotImplementedError
    async def stream(self, messages, *a, **k):
        t = self.turns.pop(0); yield {"messageStart": {"role": "assistant"}}
        if isinstance(t, str):
            yield {"contentBlockStart": {"start": {}}}; yield {"contentBlockDelta": {"delta": {"text": t}}}
            yield {"contentBlockStop": {}}; yield {"messageStop": {"stopReason": "end_turn"}}
        else:
            yield {"contentBlockStart": {"start": {"toolUse": {"name": t[0], "toolUseId": f"t{len(self.turns)}"}}}}
            yield {"contentBlockDelta": {"delta": {"toolUse": {"input": json.dumps(t[1])}}}}
            yield {"contentBlockStop": {}}; yield {"messageStop": {"stopReason": "tool_use"}}

def play(turns, text):
    agent._agent = Agent(model=Scripted(turns), tools=agent.TOOLS, callback_handler=None)
    return agent.invoke({"action": "say", "text": text})

agent.invoke({"action": "reset"}); agent.invoke({"action": "advance"})
r = play([("report_disruption", dict(leg="travel", option="district", extra_min=25, uncertainty_min=8, why="District line suspended")),
          ("what_did_fans_do", {}), ("get_substitutes", {}), ("make_substitution", dict(sub_id=1)),
          ("draft_text_to_mates", dict(message="Tube's off. See you at half-time.")), "Take the train."], "District line is suspended")
assert r["forecast"]["chance_pct"] < 20 and r["needs_approval"] and len(r["offers"]) == 3 and r["draft"], r
r = agent.invoke({"action": "choose", "sub_id": 1})
assert r["forecast"]["chance_pct"] > 90 and not r["needs_approval"]
agent.invoke({"action": "advance"}); agent.invoke({"action": "advance"})
r = play([("report_disruption", dict(leg="gate", option="t14", extra_min=18, why="Turnstiles slow")),
          ("get_substitutes", {}), ("make_substitution", dict(sub_id=1)), "Switched you to 16-17."], "Turnstile queue is huge")
assert r["forecast"]["plan"]["gate"] == "t16" and r["forecast"]["chance_pct"] > 90 and not r["offers"]
for _ in range(4): r = agent.invoke({"action": "advance"})
assert "Told you" in r["reply"], r["reply"]
tr = agent.data.track(r["session_id"]); json.dumps(r)
assert min(x["chance_after"] for x in tr) < 20 and len(tr) >= 8, tr
print("ok", [(agent.engine.clock(x["minute"]), x["event"], x["chance_after"]) for x in tr])
