"""One unit of integral flow is one rescue, via a split incident vertex."""

from math import dist

FRESH = 3600
WAIT = {"Reported", "Requeued", "Unassigned"}
BUSY = {"Assigned", "Accepted", "In transit"}


def distance(a, b):
    return round(100 * dist(a["xy"], b["xy"]))


def free(c):
    return c["max"] - c["occupied"] - c["reserved"]


def block(r, b, now):
    if not r["open"]:
        return "offline"
    if now - r["updated"] >= FRESH:
        return "stale"
    if b["bird"] not in r["supports"]:
        return "unsupported category"
    if r.get("task"):
        return "already assigned"
    if "max" in r and free(r) <= 0:
        return "full"
    return ""


def plan(state, now, greedy=False):
    birds = [b for b in state["cases"] if b["status"] in WAIT]
    vs, cs = state["volunteers"], state["centres"]
    caps = {}
    costs = {}

    def edge(u, v, n, w=0):
        caps[u, v] = n
        caps[v, u] = 0
        costs[u, v] = w
        costs[v, u] = -w

    for v in vs:
        edge("@", v["id"], 1)
    for c in cs:
        edge(c["id"], "#", free(c))
    rows = []
    for b in birds:
        i = b["id"]
        edge(i, i + "!", 1)
        blocked = {r["id"]: block(r, b, now) for r in vs + cs if block(r, b, now)}
        choices = []
        for v in vs:
            if v["id"] in blocked:
                continue
            edge(v["id"], i, 1, distance(v, b))
            for c in cs:
                if c["id"] in blocked:
                    continue
                choices.append(
                    dict(v=v["id"], c=c["id"], cost=distance(v, b) + distance(b, c))
                )
        for c in cs:
            if c["id"] not in blocked:
                edge(i + "!", c["id"], 1, distance(b, c))
        rows.append(
            dict(
                id=i,
                options=sorted(choices, key=lambda x: x["cost"]),
                blocked=blocked,
                pick=None,
            )
        )
    if greedy:
        for row in rows:
            for o in row["options"]:
                if caps["@", o["v"]] and caps[o["c"], "#"]:
                    caps["@", o["v"]] -= 1
                    caps[o["c"], "#"] -= 1
                    row["pick"] = o
                    break
    else:
        while True:
            d = {"@": 0}
            prev = {}
            # Reverse edges refund cost when a later rescue needs an earlier slot.
            for _ in range(2 * len(rows) + len(vs) + len(cs) + 1):
                changed = False
                for (u, v), n in caps.items():
                    if n and u in d and d[u] + costs[u, v] < d.get(v, float("inf")):
                        d[v] = d[u] + costs[u, v]
                        prev[v] = u
                        changed = True
                if not changed:
                    break
            if "#" not in prev:
                break
            v = "#"
            while v != "@":
                u = prev[v]
                caps[u, v] -= 1
                caps[v, u] += 1
                v = u
        for row in rows:
            i = row["id"]
            row["pick"] = next(
                (
                    o
                    for o in row["options"]
                    if caps[i, o["v"]] and caps[o["c"], i + "!"]
                ),
                None,
            )
    for row in rows:
        o = row["pick"]
        if o:
            row["why"] = (
                f"{o['v']} covers this category and is free. {o['c']} has compatible, confirmed space. Both are current. "
                + (
                    "Closest feasible pair in report order."
                    if greedy
                    else "Minimum total distance across a maximum set of rescues."
                )
            )
        else:
            row["why"] = (
                "Other cases use the available resources."
                if row["options"]
                else "No eligible pair. "
                + ", ".join(f"{k} {v}" for k, v in row["blocked"].items())
            )
    return rows


def example(now):
    def resource(i, name, xy, supports, **kw):
        return dict(
            id=i, name=name, xy=xy, supports=supports, open=True, updated=now, **kw
        )

    both = ["Small bird", "Raptor"]
    return dict(
        version=0,
        cases=[
            dict(
                id=i,
                bird=b,
                xy=xy,
                zone=z,
                status="Reported",
                description="Caught in string",
                created=now,
                image=False,
                related=[],
            )
            for i, b, xy, z in [
                ("KR-101", both[0], [6, 3], "Garden East"),
                ("KR-102", both[1], [7, 6], "Old City"),
            ]
        ],
        volunteers=[
            resource("V1", "Asha", [5, 2], both[:1], task=None, zone="West"),
            resource("V2", "Dev", [8, 7], both, task=None, zone="East"),
        ],
        centres=[
            resource(
                "River",
                "River Care Centre",
                [1, 4],
                both[:1],
                max=1,
                occupied=0,
                reserved=0,
            ),
            resource(
                "Garden",
                "Garden Care Centre",
                [7, 3],
                both,
                max=1,
                occupied=0,
                reserved=0,
            ),
        ],
        events=[],
    )
