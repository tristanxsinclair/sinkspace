import hmac
import hashlib
import json
from datetime import datetime, timezone
from typing import Dict, Any, List

class SecurityEngine:
    @staticmethod
    def sha256_text(content: str) -> str:
        return hashlib.sha256(content.encode('utf-8')).hexdigest()

    @staticmethod
    def generate_signed_receipt(
        action_id: str,
        proposed_output_hash: str,
        source_doc_hashes: List[str],
        approved_by: str,
        hmac_secret: str
    ) -> Dict[str, Any]:
        payload = {
            "action_id": action_id,
            "proposed_output_hash": proposed_output_hash,
            "source_doc_hashes": source_doc_hashes,
            "approved_by": approved_by,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "status": "APPROVED_AND_EXECUTED"
        }
        serialized = json.dumps(payload, sort_keys=True)
        signature = hmac.new(
            hmac_secret.encode('utf-8'),
            serialized.encode('utf-8'),
            hashlib.sha256
        ).hexdigest()
        return {
            "payload": payload,
            "hmac_signature": signature,
            "verified": True
        }
