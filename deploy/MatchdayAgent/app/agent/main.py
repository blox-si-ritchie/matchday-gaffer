"""AgentCore entrypoint. The agent itself is services/gaffer/agent.py, copied here by deploy/sync.sh."""
from agent import app

if __name__ == "__main__":
    app.run()
