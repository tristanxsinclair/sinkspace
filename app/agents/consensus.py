"""Tri-agent consensus gate for YYIC.

Every proposed tool action is evaluated independently by three roles:
Architect (structure/feasibility), Auditor (safety/security) and
Executive (intent/authorization). Execution requires 100% unanimous approval.
The gate fails closed: malformed proposals, missing votes, or an agent that
raises an exception all count as a veto.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any, Callable, Dict, List, Optional

ROLES = ("Architect", "Auditor", "Executive")

# (approved, reason)
Verdict = tuple
AgentFn = Callable[[Dict[str, Any]], Verdict]

_DANGEROUS_PATTERNS = [
    re.compile(r"\brm\s+-[a-z]*r[a-z]*f", re.I),
    re.compile(r"\bsudo\b", re.I),
    re.compile(r"\bmkfs\b", re.I),
    re.compile(r"\bdd\s+if=", re.I),
    re.compile(r"curl[^|]*\|\s*(ba)?sh", re.I),
    re.compile(r":\(\)\s*\{", re.I),
    re.compile(r"sk-ant-[A-Za-z0-9_-]+"),
]
_DENIED_TOOLS = {"shell_unrestricted", "disable_audit", "modify_policy"}


def _walk_strings(value: Any):
    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        for k, v in value.items():
            yield from _walk_strings(k)
            yield from _walk_strings(v)
    elif isinstance(value, (list, tuple)):
        for v in value:
            yield from _walk_strings(v)


def architect_review(proposal: Dict[str, Any]) -> Verdict:
    """Structural soundness: well-formed tool name and arguments."""
    tool = proposal.get("tool")
    if not isinstance(tool, str) or not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_.\-]*", tool):
        return False, "tool must be a valid identifier string"
    if not isinstance(proposal.get("args", {}), dict):
        return False, "args must be a dict"
    return True, "proposal is structurally sound"


def auditor_review(proposal: Dict[str, Any]) -> Verdict:
    """Safety/security: denied tools, path escapes, destructive commands, secrets."""
    if proposal.get("tool") in _DENIED_TOOLS:
        return False, f"tool '{proposal.get('tool')}' is denied by policy"
    for s in _walk_strings(proposal.get("args", {})):
        if ".." in s.replace("\\", "/").split("/"):
            return False, "path traversal detected"
        for pat in _DANGEROUS_PATTERNS:
            if pat.search(s):
                return False, f"dangerous pattern detected: {pat.pattern}"
    return True, "no policy violations found"


def executive_review(proposal: Dict[str, Any]) -> Verdict:
    """Intent/authorization: a stated justification and a requester are required."""
    just = proposal.get("justification")
    if not isinstance(just, str) or not just.strip():
        return False, "missing justification"
    if not proposal.get("requested_by"):
        return False, "missing requester identity"
    if proposal.get("requires_human_approval") and not proposal.get("human_approved"):
        return False, "human approval required but not granted"
    return True, "aligned with mission intent and authorized"


@dataclass
class ConsensusEngine:
    """Requires unanimous approval from Architect, Auditor and Executive."""

    architect: Optional[AgentFn] = None
    auditor: Optional[AgentFn] = None
    executive: Optional[AgentFn] = None

    def __post_init__(self) -> None:
        self._agents: Dict[str, AgentFn] = {
            "Architect": self.architect or architect_review,
            "Auditor": self.auditor or auditor_review,
            "Executive": self.executive or executive_review,
        }

    def vote_on_action(self, proposal: dict) -> dict:
        votes: Dict[str, Dict[str, Any]] = {}
        for role in ROLES:
            if not isinstance(proposal, dict):
                votes[role] = {"approved": False, "reason": "proposal must be a dict"}
                continue
            try:
                approved, reason = self._agents[role](proposal)
                votes[role] = {"approved": approved is True, "reason": str(reason)}
            except Exception as exc:  # fail closed
                votes[role] = {"approved": False, "reason": f"agent error: {exc!r}"}

        vetoes: List[str] = [r for r in ROLES if not votes[r]["approved"]]
        approved = not vetoes and len(votes) == len(ROLES)
        return {
            "approved": approved,
            "votes": votes,
            "vetoed_by": vetoes,
            "approvals": len(ROLES) - len(vetoes),
            "required": len(ROLES),
        }
