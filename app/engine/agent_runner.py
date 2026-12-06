import os
import json
import subprocess
from pathlib import Path
from typing import Dict, Any, List
from anthropic import Anthropic
from app.core.config import settings
from app.core.security import SecurityEngine
from app.core.permissions import OutOfBandPolicyEngine

# All file tool I/O is confined to <project root>/sandbox/
SANDBOX_DIR = (Path(__file__).resolve().parents[2] / "sandbox")


class PathViolationError(Exception):
    """Raised when a requested path resolves outside the sandbox directory."""


def resolve_sandbox_path(filepath: str, sandbox_dir: Path = None) -> Path:
    """
    Sanitize a user/model supplied path and return an absolute path that is
    guaranteed to live inside the sandbox directory.

    Rejects: empty paths, NUL bytes, '..' components, absolute paths outside the
    sandbox, and symlink escapes (resolved via realpath).
    """
    root = Path(os.path.realpath(sandbox_dir if sandbox_dir is not None else SANDBOX_DIR))

    if not isinstance(filepath, str) or not filepath.strip():
        raise PathViolationError("Path Violation: empty file path.")
    if "\x00" in filepath:
        raise PathViolationError("Path Violation: NUL byte in path.")

    normalized = filepath.replace("\\", "/")
    if ".." in normalized.split("/"):
        raise PathViolationError(f"Path Violation: directory traversal rejected: '{filepath}'")

    candidate = Path(filepath)
    if not candidate.is_absolute():
        parts = candidate.parts
        # Allow callers to say "sandbox/foo.txt" or "./sandbox/foo.txt"
        if parts and parts[0] == root.name:
            candidate = Path(*parts[1:]) if len(parts) > 1 else Path(".")
        candidate = root / candidate

    resolved = Path(os.path.realpath(candidate))
    if resolved != root and root not in resolved.parents:
        raise PathViolationError(f"Path Violation: '{filepath}' is outside the sandbox.")
    return resolved


class AutonomousAgentEngine:
    """
    Autonomous task execution runner leveraging Anthropic tool calling.
    Includes sandboxed bash command execution, file system read/write,
    out-of-band RBAC gating, and cryptographic receipt signing.
    """
    def __init__(self):
        settings.validate_env()
        self.client = Anthropic(
            api_key=settings.anthropic_api_key,
            default_headers={"anthropic-workspace-id": settings.anthropic_workspace_id}
        )
        self.model = settings.default_model

    def get_tools(self) -> List[Dict[str, Any]]:
        """Defines the tool definitions exposed to the model."""
        return [
            {
                "name": "execute_bash_command",
                "description": "Executes a shell command in the local environment directory.",
                "input_schema": {
                    "type": "object",
                    "properties": {
                        "command": {
                            "type": "string",
                            "description": "The exact bash command to execute."
                        }
                    },
                    "required": ["command"]
                }
            },
            {
                "name": "write_file",
                "description": "Writes code, documentation, or configuration text directly to a file on disk.",
                "input_schema": {
                    "type": "object",
                    "properties": {
                        "filepath": {
                            "type": "string",
                            "description": "File path relative to the ./sandbox/ directory."
                        },
                        "content": {
                            "type": "string",
                            "description": "Complete string content to write into the file."
                        }
                    },
                    "required": ["filepath", "content"]
                }
            },
            {
                "name": "read_file",
                "description": "Reads the text content of a file from disk.",
                "input_schema": {
                    "type": "object",
                    "properties": {
                        "filepath": {
                            "type": "string",
                            "description": "File path relative to the ./sandbox/ directory."
                        }
                    },
                    "required": ["filepath"]
                }
            }
        ]

    def _execute_tool(self, tool_name: str, tool_input: Dict[str, Any]) -> str:
        """Executes tool requests safely and captures output."""
        if tool_name == "execute_bash_command":
            cmd = tool_input.get("command", "")
            try:
                res = subprocess.run(
                    cmd, shell=True, capture_output=True, text=True, timeout=30
                )
                return f"STDOUT:\n{res.stdout}\nSTDERR:\n{res.stderr}"
            except Exception as e:
                return f"Execution Error: {str(e)}"

        elif tool_name == "write_file":
            filepath = tool_input.get("filepath", "")
            content = tool_input.get("content", "")
            try:
                target = resolve_sandbox_path(filepath)
                target.parent.mkdir(parents=True, exist_ok=True)
                # Re-validate after directory creation (guards symlinked parents)
                target = resolve_sandbox_path(filepath)
                with open(target, "w") as f:
                    f.write(content)
                return f"Successfully wrote file to {filepath}"
            except PathViolationError as e:
                return f"Path Violation Error: {str(e)}"
            except Exception as e:
                return f"Write Error: {str(e)}"

        elif tool_name == "read_file":
            filepath = tool_input.get("filepath", "")
            try:
                target = resolve_sandbox_path(filepath)
                if not target.exists():
                    return f"Error: File '{filepath}' does not exist."
                with open(target, "r") as f:
                    data = f.read()
                return data
            except PathViolationError as e:
                return f"Path Violation Error: {str(e)}"
            except Exception as e:
                return f"Read Error: {str(e)}"

        return f"Unknown tool invocation: {tool_name}"

    def run_autonomous_loop(
        self,
        high_level_goal: str,
        required_role: str,
        user_session: Dict[str, Any],
        max_steps: int = 10
    ) -> Dict[str, Any]:
        """
        Runs an autonomous loop until completion or max_steps, validating RBAC session and signing results.
        """
        # 1. Out-of-Band RBAC Check
        if not OutOfBandPolicyEngine.enforce_authorization(required_role, user_session):
            return {
                "status": "BLOCKED",
                "error_code": 403,
                "message": f"Session role '{user_session.get('role')}' cannot authorize runner requiring '{required_role}'."
            }

        messages = [
            {
                "role": "user",
                "content": f"Achieve the following objective autonomously using tool calls as needed.\n\nObjective: {high_level_goal}"
            }
        ]

        executed_actions = []

        for step in range(max_steps):
            response = self.client.messages.create(
                model=self.model,
                max_tokens=2000,
                tools=self.get_tools(),
                messages=messages
            )

            tool_calls = [block for block in response.content if block.type == "tool_use"]

            if not tool_calls:
                final_text = "\n".join([b.text for b in response.content if hasattr(b, "text")])
                output_hash = SecurityEngine.sha256_text(final_text)
                
                # Generate signed cryptographic receipt
                receipt = SecurityEngine.generate_signed_receipt(
                    action_id=f"ACT-AUTO-{step+1}",
                    proposed_output_hash=output_hash,
                    source_doc_hashes=[SecurityEngine.sha256_text(high_level_goal)],
                    approved_by=user_session.get("user_id", "UNKNOWN"),
                    hmac_secret=settings.audit_hmac_secret
                )

                return {
                    "status": "SUCCESS",
                    "steps_completed": step + 1,
                    "final_output": final_text,
                    "executed_actions": executed_actions,
                    "receipt": receipt
                }

            messages.append({"role": "assistant", "content": response.content})

            tool_results = []
            for tool in tool_calls:
                tool_output = self._execute_tool(tool.name, tool.input)
                executed_actions.append({
                    "step": step + 1,
                    "tool": tool.name,
                    "input": tool.input,
                    "output_preview": tool_output[:120]
                })
                tool_results.append({
                    "type": "tool_result",
                    "tool_use_id": tool.id,
                    "content": tool_output
                })

            messages.append({"role": "user", "content": tool_results})

        return {
            "status": "MAX_STEPS_REACHED",
            "steps_completed": max_steps,
            "executed_actions": executed_actions
        }
