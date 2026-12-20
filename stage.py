"""Prepare only the runtime package for SAM."""

import shutil
from pathlib import Path

target = Path("staging")
target.mkdir(exist_ok=True)
shutil.copytree(
    "api",
    target / "api",
    ignore=shutil.ignore_patterns("__pycache__"),
    dirs_exist_ok=True,
)
shutil.copy("requirements.txt", target)
