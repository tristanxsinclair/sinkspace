import os
import uuid
from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.responses import HTMLResponse
from pydantic import BaseModel
from typing import Dict, Any, Optional
from app.engine.execution import GovernedWorkflowRunner
from app.engine.agent_runner import AutonomousAgentEngine
from app.engine.async_runner import run_agent_background, active_tasks

app = FastAPI(
    title="YYIC Core API",
    description="Yange Hyper-Intelligence Core with Out-of-Band RBAC and HMAC Receipts.",
    version="1.0.0"
)

workflow_runner = GovernedWorkflowRunner()
agent_engine = AutonomousAgentEngine()

class WorkflowRequest(BaseModel):
    task_prompt: str
    technical_spec_doc: str
    required_role: str = "QUALITY_HSE_DIRECTOR"
    user_session: Dict[str, Any]

class AgentRequest(BaseModel):
    high_level_goal: str
    required_role: str = "QUALITY_HSE_DIRECTOR"
    user_session: Dict[str, Any]
    max_steps: int = 10

@app.get("/", response_class=HTMLResponse)
@app.get("/dashboard", response_class=HTMLResponse)
def get_dashboard():
    template_path = os.path.join(os.path.dirname(__file__), "templates", "dashboard.html")
    if os.path.exists(template_path):
        with open(template_path, "r", encoding="utf-8") as f:
            return HTMLResponse(content=f.read())
    return HTMLResponse(content="<h1>Dashboard Template Not Found</h1>", status_code=404)

@app.post("/api/v1/execute-agent")
def execute_agent(request: AgentRequest):
    """Direct synchronous route expected by the YYIC Dashboard."""
    result = agent_engine.run_autonomous_loop(
        high_level_goal=request.high_level_goal,
        required_role=request.required_role,
        user_session=request.user_session,
        max_steps=request.max_steps
    )
    if result.get("status") == "BLOCKED":
        raise HTTPException(status_code=403, detail=result.get("message"))
    return result

@app.post("/api/v1/execute-agent-async")
async def execute_agent_async(request: AgentRequest, background_tasks: BackgroundTasks):
    """Asynchronous background worker route."""
    task_id = f"TASK-{uuid.uuid4().hex[:8]}"
    background_tasks.add_task(
        run_agent_background,
        task_id,
        request.high_level_goal,
        request.required_role,
        request.user_session
    )
    return {"task_id": task_id, "status": "QUEUED", "message": "YYIC dispatch acknowledged."}

@app.get("/api/v1/task-status/{task_id}")
async def get_task_status(task_id: str):
    if task_id not in active_tasks:
        return {"status": "NOT_FOUND"}
    return active_tasks[task_id]
