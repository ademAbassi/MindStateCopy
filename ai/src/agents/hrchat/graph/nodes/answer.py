from typing import Dict, Any


def answer(state: Dict[str, Any]) -> Dict[str, Any]:
    msg = state.get("message", "")
    html = f"<p>Réponse provisoire pour: {msg}</p>"
    state["html"] = html
    return state
