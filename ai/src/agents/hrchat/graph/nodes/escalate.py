from typing import Dict, Any


def escalate(state: Dict[str, Any]) -> Dict[str, Any]:
    # Phase 1: never escalate
    state["escalated"] = False
    return state
