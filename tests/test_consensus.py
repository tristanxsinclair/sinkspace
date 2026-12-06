import pytest
from app.agents.consensus import ConsensusEngine, ROLES


def good():
    return {
        "tool": "write_file",
        "args": {"path": "notes/out.txt", "content": "hello"},
        "justification": "persist results",
        "requested_by": "agent_llm",
    }


def test_unanimous_approval():
    r = ConsensusEngine().vote_on_action(good())
    assert r["approved"] is True
    assert r["vetoed_by"] == []
    assert r["approvals"] == 3
    assert set(r["votes"]) == set(ROLES)


@pytest.mark.parametrize("role,mutation", [
    ("Architect", lambda p: p.update(tool="bad tool!")),
    ("Auditor", lambda p: p.update(args={"path": "../../etc/passwd"})),
    ("Auditor", lambda p: p.update(args={"cmd": "rm -rf /"})),
    ("Executive", lambda p: p.pop("justification")),
    ("Executive", lambda p: p.update(requires_human_approval=True)),
])
def test_single_agent_veto_blocks(role, mutation):
    p = good()
    mutation(p)
    r = ConsensusEngine().vote_on_action(p)
    assert r["approved"] is False
    assert r["vetoed_by"] == [role]
    assert r["approvals"] == 2


@pytest.mark.parametrize("veto", ROLES)
def test_injected_agent_veto(veto):
    yes = lambda p: (True, "ok")
    no = lambda p: (False, "nope")
    kw = {r.lower(): (no if r == veto else yes) for r in ROLES}
    r = ConsensusEngine(**kw).vote_on_action(good())
    assert r["approved"] is False
    assert r["vetoed_by"] == [veto]


def test_agent_exception_fails_closed():
    def boom(p):
        raise RuntimeError("x")
    r = ConsensusEngine(auditor=boom).vote_on_action(good())
    assert r["approved"] is False
    assert r["vetoed_by"] == ["Auditor"]


def test_non_dict_proposal_rejected():
    r = ConsensusEngine().vote_on_action("not a dict")
    assert r["approved"] is False
    assert r["approvals"] == 0


def test_truthy_non_true_vote_is_not_approval():
    r = ConsensusEngine(architect=lambda p: ("yes", "sloppy")).vote_on_action(good())
    assert r["approved"] is False
