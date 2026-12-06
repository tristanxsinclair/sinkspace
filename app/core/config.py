import os
from pydantic import BaseModel
from dotenv import load_dotenv

load_dotenv()

class Settings(BaseModel):
    anthropic_api_key: str = os.getenv("ANTHROPIC_API_KEY", "")
    anthropic_workspace_id: str = os.getenv("ANTHROPIC_WORKSPACE_ID", "")
    audit_hmac_secret: str = os.getenv("AUDIT_HMAC_SECRET", "lake_yange_prod_secret_v1")
    default_model: str = "claude-sonnet-5-5"

    def validate_env(self) -> None:
        if not self.anthropic_api_key.startswith("sk-ant-"):
            raise ValueError("Invalid ANTHROPIC_API_KEY format.")
        if not self.anthropic_workspace_id.startswith("wrkspc_"):
            raise ValueError("Invalid ANTHROPIC_WORKSPACE_ID format.")

settings = Settings()
