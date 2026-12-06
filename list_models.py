import os
from anthropic import Anthropic
from dotenv import load_dotenv

load_dotenv()

client = Anthropic(
    default_headers={
        "anthropic-workspace-id": os.getenv("ANTHROPIC_WORKSPACE_ID")
    }
)

models = client.models.list()
print("Available Models for your Workspace:")
for model in models.data:
    print(f"- {model.id}")
