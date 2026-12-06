import pytest
from app.core.security import SecurityEngine
from app.core.permissions import OutOfBandPolicyEngine

def test_sha256_hashing():
    content = "AS/NZS 1554.1 Grounding Context"
    hash_1 = SecurityEngine.sha256_text(content)
    hash_2 = SecurityEngine.sha256_text(content)
    assert hash_1 == hash_2
    assert len(hash_1) == 64

def test_rbac_policy_enforcement():
    session = {"user_id": "agent_llm", "role": "AI_AGENT", "authenticated": True}
    authorized = OutOfBandPolicyEngine.enforce_authorization("QUALITY_HSE_DIRECTOR", session)
    assert authorized is False

    human_session = {"user_id": "tristan", "role": "QUALITY_HSE_DIRECTOR", "authenticated": True}
    authorized_human = OutOfBandPolicyEngine.enforce_authorization("QUALITY_HSE_DIRECTOR", human_session)
    assert authorized_human is True

def test_signed_receipt_integrity():
    receipt = SecurityEngine.generate_signed_receipt(
        action_id="ACT-TEST-001",
        proposed_output_hash="hash_out",
        source_doc_hashes=["hash_in"],
        approved_by="tristan",
        hmac_secret="secret_key"
    )
    assert receipt["verified"] is True
    assert "hmac_signature" in receipt
    assert len(receipt["hmac_signature"]) == 64
