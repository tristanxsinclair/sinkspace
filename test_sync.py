import os
from anthropic import Anthropic
from dotenv import load_dotenv

load_dotenv()

client = Anthropic(
    default_headers={
        "anthropic-workspace-id": os.getenv("ANTHROPIC_WORKSPACE_ID")
    }
)

response = client.messages.create(
    model="claude-sonnet-5-5",
    max_tokens=300,
    messages=[{"role": "user", "content": "System operational check. Confirm sync."}],
)

# Extract text content while filtering out thinking blocks
text_blocks = [block.text for block in response.content if hasattr(block, "text")]
print("\n".join(text_blocks))
