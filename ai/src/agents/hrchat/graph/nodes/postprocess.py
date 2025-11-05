from typing import Dict, Any


def postprocess(state: Dict[str, Any]) -> Dict[str, Any]:
    # Placeholder for HTML normalization, confidence bounds, etc.
    state.setdefault("confidence", 0.5)
    return state
