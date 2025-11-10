import sys
from pathlib import Path


def _ensure_repo_root_on_path() -> None:
    cur = Path(__file__).resolve().parent
    for p in [cur, *cur.parents]:
        if (p / "ai").is_dir():
            if str(p) not in sys.path:
                sys.path.insert(0, str(p))
            return


_ensure_repo_root_on_path()

