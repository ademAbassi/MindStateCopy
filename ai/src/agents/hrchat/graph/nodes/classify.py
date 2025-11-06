from typing import Dict, Any


def classify(state: Dict[str, Any]) -> Dict[str, Any]:
    message: str = state.get("message", "")
    intent = "policy" if any(k in message.lower() for k in ("policy", "politi", "conge", "congé")) else "general"
    state.update({
        "intent": intent,
        "confidence": 0.6,
    })
    return state
