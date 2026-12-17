# Deploy to Bedrock AgentCore

`MatchdayAgent/` is an AgentCore CLI project (`npm install -g @aws/agentcore`, 1.6 or later). Its runtime runs our `services/gaffer/agent.py` through `app/agent/main.py`.

```bash
deploy/sync.sh                                      # copy agent.py, engine.py, data.py in; build agentcore.json with env vars from the root .env
cd deploy/MatchdayAgent && agentcore deploy --region us-west-2
agentcore invoke --runtime agent --region us-west-2 --session-id <33+ chars> --payload '{"action":"reset"}'
```

Run `sync.sh` before every deploy. `agentcore.json` holds secrets and the copied files are build output, so both are gitignored; edit `agentcore/agentcore.base.json` instead. Every AWS resource the deploy made, and how to remove it, is in `docs/AWS-CHANGES.md`.
