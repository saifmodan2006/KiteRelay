"""Seeded in-memory stress test. Does not write to the board."""

import random
from time import perf_counter

from api.geo import routing
from api.planner import plan


def run(n):
    rng = random.Random(2026)

    def unit(kind, i):
        return dict(
            id=kind + str(i),
            geo=[72.45 + rng.random() * 0.23, 22.97 + rng.random() * 0.16],
            status="Reported",
            bird="Small bird",
            supports=["Small bird"],
            open=True,
            updated=0,
        )

    s = dict(
        cases=[unit("B", i) for i in range(n)],
        volunteers=[unit("V", i) for i in range(50)],
        centres=[
            dict(**unit("C", i), max=4, reserved=0, occupied=0) for i in range(20)
        ],
    )
    start = perf_counter()
    metric, legs = routing(s, "geographic", 24)
    mid = perf_counter()
    rows = plan(s, 0, metric=metric)
    print(
        n,
        len(legs),
        round((mid - start) * 1000, 2),
        round((perf_counter() - mid) * 1000, 2),
        sum(bool(r["pick"]) for r in rows),
        flush=True,
    )


if __name__ == "__main__":
    for n in (10, 100, 500, 1000):
        run(n)
