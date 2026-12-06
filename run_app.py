from app.engine.execution import GovernedWorkflowRunner

def main():
    print("=" * 80)
    print("LAKE YANGE CONTROL V1.0 -- PRODUCTION ARCHITECTURE TEST")
    print("=" * 80)

    spec = "AS/NZS 1554.1: Structural steel welding compliance. All butt welds must be 100% NDT inspected."
    prompt = "Extract welding inspection requirements."
    
    user_session = {
        "user_id": "tristan_sinclair",
        "role": "QUALITY_HSE_DIRECTOR",
        "authenticated": True
    }

    runner = GovernedWorkflowRunner()
    result = runner.execute_workflow(
        task_prompt=prompt,
        technical_spec_doc=spec,
        required_role="QUALITY_HSE_DIRECTOR",
        user_session=user_session
    )

    print(f"\nExecution Status: {result['status']}")
    if result["status"] == "SUCCESS":
        print(f"\n--- Output ---\n{result['output']}\n")
        print(f"HMAC Signature: {result['receipt']['hmac_signature']}")
        print("=" * 80)

if __name__ == "__main__":
    main()
