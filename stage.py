"""Prepare only the runtime package for SAM."""

import shutil
import sys
from pathlib import Path

root = Path(__file__).resolve().parent
target = Path(sys.argv[1]) if len(sys.argv) > 1 else root / "staging"
target.mkdir(exist_ok=True)
shutil.copytree(
    root / "api",
    target / "api",
    ignore=shutil.ignore_patterns("__pycache__"),
    dirs_exist_ok=True,
)
shutil.copy(root / "requirements.txt", target)
