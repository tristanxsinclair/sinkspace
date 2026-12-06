import pytest
from app.engine.agent_runner import resolve_sandbox_path, PathViolationError

def test_sandbox_valid_path():
    path = resolve_sandbox_path("test_file.txt")
    assert "sandbox" in str(path)

def test_sandbox_traversal_blocked():
    with pytest.raises(PathViolationError):
        resolve_sandbox_path("../etc/passwd")

def test_sandbox_nul_byte_blocked():
    with pytest.raises(PathViolationError):
        resolve_sandbox_path("test\x00.txt")
