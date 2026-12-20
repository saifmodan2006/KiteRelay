import json
from collections import Counter
from random import Random
from time import perf_counter_ns

from api.planner import block, example, free, plan


def generate(r, n):
    s = example(0)

    def xy():
        return [r.randrange(11), r.randrange(11)]

    s["cases"] = [
        dict(
            id=f"B{i}",
            bird=r.choice(["Small bird", "Raptor"]),
            xy=xy(),
            status="Reported",
        )
        for i in range(n)
    ]
    for key, count in [("volunteers", 6), ("centres", 3)]:
        pool = s[key]
        s[key] = [
            dict(
                r.choice(pool),
                id=f"{key}{i}",
                xy=xy(),
                open=r.random() > 0.12,
                updated=r.choice([0] * 9 + [-4000]),
            )
            for i in range(count)
        ]
    for c in s["centres"]:
        c.update(max=3, reserved=r.randrange(2), occupied=r.randrange(2))
    return s


def run(seed=2026):
    rng = Random(seed)
    data = []
    for label, n in [("Normal", 3), ("Scarce", 6), ("Overloaded", 10)]:
        totals = [Counter(), Counter()]
        compare = Counter()
        for j in range(400):
            s = generate(rng, n)
            counts = [0, 0]
            costs = [0, 0]
            for k in (j % 2, 1 - j % 2):
                t = perf_counter_ns()
                rows = plan(s, 0, k == 0)
                elapsed = perf_counter_ns() - t
                picks = [x["pick"] for x in rows if x["pick"]]
                used = Counter(o["c"] for o in picks)
                counts[k] = len(picks)
                costs[k] = sum(o["cost"] for o in picks)
                for row, b in zip(rows, s["cases"]):
                    if row["pick"]:
                        for x in s["centres"] + s["volunteers"]:
                            if x["id"] in [row["pick"]["c"], row["pick"]["v"]]:
                                assert not block(x, b, 0)
                totals[k].update(
                    assigned=len(picks),
                    waiting=n - len(picks),
                    cost=costs[k],
                    ns=elapsed,
                    over=sum(max(0, used[c["id"]] - free(c)) for c in s["centres"]),
                    double=len(picks) - len(set(o["v"] for o in picks)),
                )
            compare[
                "tie"
                if counts[0] == counts[1]
                else "win"
                if counts[1] > counts[0]
                else "loss"
            ] += 1
            compare["longer"] += int(costs[1] * counts[0] > costs[0] * counts[1])

        for name, x in zip(["Nearest", "KiteRelay"], totals):
            data.append(
                dict(
                    group=label,
                    name=name,
                    assigned=x["assigned"],
                    waiting=x["waiting"],
                    rate=round(100 * x["assigned"] / (400 * n), 2),
                    mean=round(x["cost"] / 100 / max(1, x["assigned"]), 3),
                    ms=round(x["ns"] / 400e6, 4),
                    over=x["over"],
                    double=x["double"],
                    win=compare["win"],
                    loss=compare["loss"],
                    tie=compare["tie"],
                    longer=compare["longer"],
                )
            )
    return data


if __name__ == "__main__":
    print(json.dumps(run(), indent=2))
