from app.engine.agent_runner import AutonomousAgentEngine

def main():
    print("=" * 80)
    print("LAKE YANGE CONTROL V1.0 -- AUTONOMOUS AGENT RUNNER TEST")
    print("=" * 80)

    user_session = {
        "user_id": "tristan_sinclair",
        "role": "QUALITY_HSE_DIRECTOR",
        "authenticated": True
    }

    goal = "Create a file named `hello_world.py` that prints 'Lake Yange Autonomous Execution', run it using python3, and read back the file."

    runner = AutonomousAgentEngine()
    result = runner.run_autonomous_loop(
        high_level_goal=goal,
        required_role="QUALITY_HSE_DIRECTOR",
        user_session=user_session,
        max_steps=5
    )

    print(f"\nStatus: {result['status']}")
    print(f"Steps Completed: {result.get('steps_completed')}")
    print("\n--- Executed Tool Actions ---")
    for action in result.get("executed_actions", []):
        print(f"Step {action['step']} | Tool: {action['tool']} | Input: {action['input']}")

    if result.get("receipt"):
        print(f"\nHMAC Signature: {result['receipt']['hmac_signature']}")
    print("=" * 80)

if __name__ == "__main__":
    main()
