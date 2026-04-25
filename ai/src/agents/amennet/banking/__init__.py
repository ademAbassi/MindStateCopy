"""Banking domain services — mocked for demo, replaceable by core banking APIs."""
from pathlib import Path
import json

_MOCK_DIR = Path(__file__).parent.parent / "mock_data"


def _load(filename: str) -> dict:
    with open(_MOCK_DIR / filename, encoding="utf-8") as f:
        return json.load(f)
