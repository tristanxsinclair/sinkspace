from anthropic import Anthropic
from app.adapters.base import BaseLLMAdapter
from app.core.config import settings

class AnthropicAdapter(BaseLLMAdapter):
    def __init__(self):
        settings.validate_env()
        self.client = Anthropic(
            api_key=settings.anthropic_api_key,
            default_headers={"anthropic-workspace-id": settings.anthropic_workspace_id}
        )
        self.model = settings.default_model

    def generate_grounded_response(self, prompt: str, context: str) -> str:
        formatted_prompt = f"Grounding Context:\n{context}\n\nTask:\n{prompt}"
        response = self.client.messages.create(
            model=self.model,
            max_tokens=600,
            messages=[{"role": "user", "content": formatted_prompt}]
        )
        text_blocks = [block.text for block in response.content if hasattr(block, "text")]
        return "\n".join(text_blocks).strip()
