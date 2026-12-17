#!/usr/bin/env bash
# Copy the Gaffer from services/gaffer into the AgentCore project and build agentcore.json
# from agentcore.base.json plus the runtime env vars in the root .env.
# agentcore.json holds secrets, so it is gitignored. Prints no values.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PROJ="$ROOT/deploy/MatchdayAgent"
cp "$ROOT/services/gaffer/"{agent.py,engine.py,data.py} "$PROJ/app/agent/"
set -a; source "$ROOT/.env"; set +a
export AWS_REGION="${AWS_REGION:-us-west-2}" BEDROCK_MODEL_ID="${BEDROCK_MODEL_ID:-global.anthropic.claude-sonnet-5-5}" CH_PORT="${CH_PORT:-8443}"
python3 - "$PROJ/agentcore" <<'PY'
import json, os, sys
d = sys.argv[1]
spec = json.load(open(f"{d}/agentcore.base.json"))
names = ["AWS_REGION", "BEDROCK_MODEL_ID", "CH_HOST", "CH_USER", "CH_PASSWORD", "CH_PORT",
         "LANGFUSE_PUBLIC_KEY", "LANGFUSE_SECRET_KEY", "LANGFUSE_BASE_URL"]
# Only send traces once the Langfuse header is set, or every span export fails with 401.
if os.getenv("OTEL_EXPORTER_OTLP_HEADERS"):
    names += ["OTEL_EXPORTER_OTLP_ENDPOINT", "OTEL_EXPORTER_OTLP_HEADERS"]
env = [{"name": n, "value": os.environ[n]} for n in names if os.getenv(n)]
env.append({"name": "DISABLE_ADOT_OBSERVABILITY", "value": "true"})
spec["runtimes"][0]["envVars"] = env
fd = os.open(f"{d}/agentcore.json", os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
with os.fdopen(fd, "w") as f: json.dump(spec, f, indent=2)
print("agentcore.json env vars:", ", ".join(e["name"] for e in env))
PY
