"""Build a Linux AppSail zip from allowlisted application sources and the demo UI."""

import os
import shutil
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / ".catalyst-build"
BUILD_MODULES = ("__init__", "catalyst_demo", "geo", "planner", "simulation")
PACKAGES = {
    "annotated-doc",
    "annotated-types",
    "anyio",
    "certifi",
    "click",
    "fastapi",
    "h11",
    "httpcore",
    "httpx",
    "idna",
    "opentelemetry-api",
    "pydantic",
    "pydantic_core",
    "starlette",
    "typing-inspection",
    "typing_extensions",
    "uvicorn",
}


def main():
    env = dict(os.environ)
    env["VITE_TILE_URL"] = ""
    env["VITE_TILE_CREDIT"] = ""
    npm = "npm.cmd" if os.name == "nt" else "npm"
    subprocess.run([npm, "run", "build:catalyst"], cwd=ROOT, env=env, check=True)
    revision = subprocess.check_output(
        ["git", "rev-parse", "HEAD"], cwd=ROOT, text=True
    )
    if subprocess.check_output(["git", "status", "--porcelain"], cwd=ROOT, text=True):
        revision = f"{revision.strip()}-dirty\n"
    OUTPUT.mkdir(exist_ok=True)
    with TemporaryDirectory(dir=OUTPUT) as working:
        source = Path(working)
        shutil.copytree(ROOT / "dist-catalyst", source / "dist-catalyst")
        (source / "api").mkdir()
        for module in BUILD_MODULES:
            name = f"{module}.py"
            shutil.copyfile(ROOT / "api" / name, source / "api" / name)
        (source / "release.txt").write_text(revision, encoding="utf-8")
        pins = [
            line
            for line in (ROOT / "requirements-dev.txt").read_text().splitlines()
            if line.split("==", 1)[0] in PACKAGES
        ]
        (source / "requirements.txt").write_text(
            "\n".join(pins) + "\n", encoding="utf-8"
        )
        subprocess.run(
            [
                sys.executable,
                "-m",
                "pip",
                "install",
                "--disable-pip-version-check",
                "--no-compile",
                "--platform",
                "manylinux2014_x86_64",
                "--platform",
                "manylinux_2_28_x86_64",
                "--python-version",
                "3.12",
                "--only-binary=:all:",
                "--target",
                str(source),
                "-r",
                str(source / "requirements.txt"),
            ],
            check=True,
        )
        archive = OUTPUT / "kiterelay-demo.zip"
        with ZipFile(archive, "w") as zipped:
            for path in sorted(source.rglob("*")):
                relative = path.relative_to(source)
                if path.is_file() and relative.parts[0] not in {"bin", "Scripts"}:
                    entry = ZipInfo(relative.as_posix())
                    entry.create_system = 3
                    entry.external_attr = 0o100644 << 16
                    zipped.writestr(entry, path.read_bytes(), compress_type=ZIP_DEFLATED)
    print(archive, flush=True)


if __name__ == "__main__":
    main()
