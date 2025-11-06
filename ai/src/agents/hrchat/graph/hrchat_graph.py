from typing import Any, Dict

# Minimal, synchronous skeleton of the HRChat graph pipeline


def run_pipeline(message: str) -> Dict[str, Any]:
    """Very small placeholder pipeline: classify -> retrieve -> answer -> postprocess.
    This is only a stub for phase 1 and returns deterministic values.
    """
    state: Dict[str, Any] = {"message": message, "trace_id": "dev-trace"}

    # Import locally to avoid import cycles during skeleton phase
    from .nodes.classify import classify  # type: ignore
    from .nodes.retrieve import retrieve  # type: ignore
    from .nodes.answer import answer  # type: ignore
    from .nodes.postprocess import postprocess  # type: ignore

    state = classify(state)
    state = retrieve(state)
    state = answer(state)
    state = postprocess(state)
    state.setdefault("sources", [])
    state.setdefault("actions", [])
    state.setdefault("escalated", False)
    return state
