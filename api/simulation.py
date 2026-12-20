from .geo import Mode, Scenario, routing
from .planner import plan


def compare(m: Scenario, mode: Mode, speed: int, priority: bool, *, use_osrm=True):
    board = m.board()
    metric, legs = routing(board, mode, speed, use_osrm=use_osrm)
    rows = plan(board, 0, False, metric, priority)
    for row in rows:
        if row["pick"]:
            row["why"] = (
                row["why"].split("Minimum total")[0]
                + ("Priority, then " if priority else "")
                + ("minimum distance" if mode == "geographic" else "minimum time")
                + " at maximum coverage."
            )
    return dict(
        **board,
        legs=legs,
        nearest=plan(board, 0, True, metric),
        relay=rows,
        mode=mode,
        speed=speed,
    )
