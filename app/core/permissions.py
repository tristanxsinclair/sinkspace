from typing import Dict, Any

class OutOfBandPolicyEngine:
    """
    Enforces authorization outside model visibility.
    Model output CANNOT self-authorize an action token under any condition.
    """
    @staticmethod
    def enforce_authorization(required_role: str, user_session: Dict[str, Any]) -> bool:
        if not user_session.get("authenticated", False):
            return False
        return user_session.get("role") == required_role
