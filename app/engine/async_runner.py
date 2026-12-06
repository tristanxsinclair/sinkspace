import asyncio
from typing import Dict, Any
from app.engine.agent_runner import AutonomousAgentEngine

agent_engine = AutonomousAgentEngine()

# Active background task store
active_tasks: Dict[str, Dict[str, Any]] = {}

async def run_agent_background(task_id: str, high_level_goal: str, required_role: str, user_session: Dict[str, Any]):
    """Executes YYIC autonomous loop in a background thread without blocking FastAPI."""
    active_tasks[task_id] = {"status": "RUNNING", "progress": "Initializing YYIC Core..."}
    
    # Run heavy agent loop in a thread pool executor
    loop = asyncio.get_event_loop()
    result = await loop.run_in_executor(
        None,
        agent_engine.run_autonomous_loop,
        high_level_goal,
        required_role,
        user_session,
        10
    )
    
    active_tasks[task_id] = {
        "status": result.get("status"),
        "result": result
    }
