"""Matchday Gaffer API for the React app.   uvicorn api:app --port 8000
Screens read ClickHouse through data.py. The agent runs on AgentCore (AGENT_ARN set) or locally on :8080."""
import json, os, urllib.request
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
import data

app = FastAPI(title="Matchday Gaffer")

class Act(BaseModel):
    session_id: str = Field(min_length=33, max_length=100)
    action: str = Field(pattern="^(reset|view|advance|say|choose|alert)$")
    text: str | None = Field(default=None, max_length=500)
    sub_id: int | None = None
    event: dict | None = None        # judge's panel: {kind, target, status, minutes?, text?}

@app.post("/api/act")
def act(a: Act) -> dict:
    body = json.dumps(a.model_dump(exclude_none=True, exclude={"session_id"})).encode()
    try:
        if os.getenv("AGENT_ARN"):
            import boto3
            r = boto3.client("bedrock-agentcore", region_name=os.environ["AWS_REGION"]).invoke_agent_runtime(
                agentRuntimeArn=os.environ["AGENT_ARN"], runtimeSessionId=a.session_id, payload=body)
            out = json.loads(r["response"].read())
        else:
            req = urllib.request.Request("http://localhost:8080/invocations", data=body, headers={"Content-Type": "application/json"})
            out = json.loads(urllib.request.urlopen(req, timeout=60).read())
    except Exception as e:
        raise HTTPException(502, "The Gaffer lost signal. Try again.") from e
    if a.action == "reset": data.rewind()
    data.fill_to(out["minute"])                         # tonight's crowd catches up with the fan
    return out

@app.get("/api/march")
def march(minute: int = data.START): return data.march(minute)
@app.get("/api/pubs")
def pubs(minute: int = data.START): return data.pubs(minute)
@app.get("/api/games")
def games(): return data.games()
@app.get("/api/track/{session_id}")
def track(session_id: str): return data.track(session_id)          # session_id from the act response, not the AgentCore one
@app.get("/api/league")
def league(): return data.league()
@app.get("/api/gaffer")
def gaffer(): return data.gaffer()
@app.get("/api/stats")
def stats(): return data.stats()
