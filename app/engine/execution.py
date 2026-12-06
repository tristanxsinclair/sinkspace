from typing import Dict, Any, List
from app.adapters.anthropic_adapter import AnthropicAdapter
from app.core.security import SecurityEngine
from app.core.permissions import OutOfBandPolicyEngine
from app.core.config import settings

class GovernedWorkflowRunner:
    def __init__(self):
        self.adapter = AnthropicAdapter()

    def execute_workflow(
        self,
        task_prompt: str,
        technical_spec_doc: str,
        required_role: str,
        user_session: Dict[str, Any]
    ) -> Dict[str, Any]:
        doc_hash = SecurityEngine.sha256_text(technical_spec_doc)
        
        # 1. Inference Execution
        generated_output = self.adapter.generate_grounded_response(
            prompt=task_prompt,
            context=technical_spec_doc
        )
        output_hash = SecurityEngine.sha256_text(generated_output)

        # 2. Out-of-Band Gate Evaluation
        is_authorized = OutOfBandPolicyEngine.enforce_authorization(
            required_role=required_role,
            user_session=user_session
        )

        if not is_authorized:
            return {
                "status": "BLOCKED",
                "error_code": 403,
                "message": f"Authorization failure. Session role '{user_session.get('role')}' cannot authorize action requiring '{required_role}'."
            }

        # 3. Cryptographic Receipt Generation
        receipt = SecurityEngine.generate_signed_receipt(
            action_id="ACT-PROD-LIVE-001",
            proposed_output_hash=output_hash,
            source_doc_hashes=[doc_hash],
            approved_by=user_session.get("user_id", "UNKNOWN"),
            hmac_secret=settings.audit_hmac_secret
        )

        return {
            "status": "SUCCESS",
            "output": generated_output,
            "receipt": receipt
        }
