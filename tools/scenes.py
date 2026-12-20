"""Materialize public synthetic presets with the same API solver used by the desk."""

import json
from copy import deepcopy
from pathlib import Path
from uuid import UUID

from api.domain import Command, change
from api.geo import ANCHORS, Scenario
from api.main import compare
from api.planner import example, plan


def inputs(i):
    both = ["Small bird", "Raptor"]

    def B(spot, bird):
        return dict(geo=ANCHORS[spot], bird=bird, priority="Normal")

    def V(spot, cats):
        return dict(geo=ANCHORS[spot], supports=cats, open=True, capacity=1)

    cases = [B("Garden East", both[0]), B("Old City", both[1])]
    volunteers = [V("V1", both[:1]), V("V2", both)]
    centres = [V("River", both[:1]), V("Garden", both)]
    if i in [1, 2]:
        for j in range(10 if i == 1 else 3):
            cases.append(
                dict(
                    geo=[72.49 + j * 0.013, 23.016 + j % 3 * 0.022],
                    bird=both[j % 2],
                    priority="Critical" if j == 0 else "High",
                )
            )
        if i == 2:
            volunteers.append(V("North Gate", both))
            centres[0]["capacity"] = 2
    if i == 3:
        centres[1]["capacity"] = 0
    if i == 4:
        volunteers[1]["open"] = False
    if i == 5:
        centres[0]["open"] = False
    if i == 6:
        cases.extend([deepcopy(cases[0]) for _ in range(4)])
    if i == 9:
        centres[1]["capacity"] = 2
    return dict(cases=cases, volunteers=volunteers, centres=centres)


def dataset():
    records = []
    for i in range(10):
        cfg = inputs(i)
        result = compare(Scenario(**cfg), "geographic", 24, False)
        records.append(dict(config=cfg, result=result))
    s = example(0)
    synthetic = dict(nearest=plan(s, 0, True), relay=plan(s, 0))
    demo = records[0]["result"]
    board = deepcopy({k: demo[k] for k in ("cases", "volunteers", "centres")})
    board.update(version=0, events=[])
    frames = []
    for action in ("assign", "accept", "transit", "handover"):
        for row in demo["relay"]:
            b = next(x for x in board["cases"] if x["id"] == row["id"])
            m = Command(
                action=action,
                id=b["id"],
                v=row["pick"]["v"],
                c=row["pick"]["c"],
                key=UUID(int=board["version"]),
                code=b.get("code", ""),
            )
            change(board, m, board["version"] + 1)
            snap = deepcopy(board)
            for x in snap["cases"]:
                x.pop("code", None)
            frames.append(snap)
    return dict(records=records, synthetic=synthetic, frames=frames)


if __name__ == "__main__":
    Path("public/scenarios.json").write_text(
        json.dumps(dataset(), separators=(",", ":")), encoding="utf8"
    )
