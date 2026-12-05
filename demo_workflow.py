import os
import json
import hashlib
import hmac
from datetime import datetime, timezone
from anthropic import Anthropic
from dotenv import load_dotenv

load_dotenv()

# 1. Initialize Client via Adapter Pattern
client = Anthropic(
    default_headers={
        "anthropic-workspace-id": os.getenv("ANTHROPIC_WORKSPACE_ID")
    }
)

# 2. Mock Technical Context (e.g., WA Mining Safety Spec)
technical_spec = """
WA Heavy Industry Compliance Standard 2026:
- Section 4.2: High-pressure hydraulic lines must undergo hydrostatic testing at 1.5x working pressure for 30 minutes.
- Section 4.3: All welding personnel must hold AS/NZS 2980 certification.
"""
doc_hash = hashlib.sha256(technical_spec.encode('utf-8')).hexdigest()

print("=" * 80)
print("LAKE YANGE CONTROL V1.0 -- LIVE DEMO WORKFLOW")
print("=" * 80)
print(f"\n[1/4] Ingesting Technical Context (SHA-256: {doc_hash[:16]}...)")

# 3. Model Query (Claude Sonnet 5.5)
prompt = f"""
Based ONLY on the following context, extract the key compliance requirements for pressure testing and welding.

Context:
{technical_spec}
"""

print("\n[2/4] Generating Source-Grounded Proposal via Claude Sonnet 5.5...")
response = client.messages.create(
    model="claude-sonnet-5-5",
    max_tokens=300,
    messages=[{"role": "user", "content": prompt}],
)

# Extract text filtering out thinking blocks
text_output = "\n".join([b.text for b in response.content if hasattr(b, "text")])
print(f"\n--- PROPOSED OUTPUT ---\n{text_output.strip()}\n-----------------------")

# 4. Out-of-Band Approval Gate
action_request = {
    "action_id": "ACT-WA-2026-DEMO",
    "action_type": "APPROVE_TECHNICAL_SPEC",
    "required_role": "QUALITY_HSE_DIRECTOR"
}

user_role = "QUALITY_HSE_DIRECTOR"  # Simulated authenticated human session
print(f"\n[3/4] Evaluating Governance Gate for Role: {user_role}...")

if user_role == action_request["required_role"]:
    print("  [APPROVED] Human sign-off granted.")
    
    # 5. Generate HMAC Receipt
    timestamp = datetime.now(timezone.utc).isoformat()
    raw_receipt = {
        "action_id": action_request["action_id"],
        "proposed_output_hash": hashlib.sha256(text_output.encode('utf-8')).hexdigest(),
        "source_doc_hash": doc_hash,
        "approved_by": "tristan_sinclair",
        "timestamp": timestamp
    }
    
    secret = "lake_yange_audit_secret_v1".encode('utf-8')
    serialized = json.dumps(raw_receipt, sort_keys=True)
    signature = hmac.new(secret, serialized.encode('utf-8'), hashlib.sha256).hexdigest()
    
    print("\n[4/4] Generating Cryptographic Audit Log...")
    print(json.dumps({"receipt": raw_receipt, "signature": signature}, indent=2))
    print("\n" + "=" * 80)
    print("WORKFLOW EXECUTED WITH NON-REPUDIABLE PROVENANCE")
    print("=" * 80)
else:
    print("  [BLOCKED] HTTP 403: Unauthorized session.")
