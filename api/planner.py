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
    if r.get("gpsPaused"):
        return "GPS interrupted"
    if r.get("outsideArea"):
        return "outside service area"
    if "locationUpdatedAt" in r and now - r["locationUpdatedAt"] >= FRESH:
        return "location stale"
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


def plan(state, now, greedy=False, metric=distance, priority=False):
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
        transfers = [(c["id"], metric(b, c)) for c in cs if c["id"] not in blocked]
        for v in vs:
            if v["id"] in blocked:
                continue
            pickup = metric(v, b)
            edge(v["id"], i, 1, pickup)
            for centre, transfer in transfers:
                choices.append(dict(v=v["id"], c=centre, cost=pickup + transfer))
        for centre, transfer in transfers:
            edge(i + "!", centre, 1, transfer)
        rows.append(
            dict(
                id=i,
                options=sorted(choices, key=lambda x: x["cost"]),
                blocked=blocked,
                pick=None,
            )
        )
    if priority and not greedy:
        # No total travel difference can exceed bound-1. A critical beats F high cases.
        limit = min(len(birds), len(vs))
        bound = 1 + limit * max(
            (o["cost"] for r in rows for o in r["options"]), default=0
        )
        for b in birds:
            penalty = {"Critical": 0, "High": limit, "Normal": limit + 1}[
                b.get("priority", "Normal")
            ] * bound
            i = b["id"]
            costs[i, i + "!"] = penalty
            costs[i + "!", i] = -penalty
    if greedy:
        for row in rows:
            for o in row["options"]:
                if caps["@", o["v"]] and caps[o["c"], "#"]:
                    caps["@", o["v"]] -= 1
                    caps[o["c"], "#"] -= 1
                    row["pick"] = o
                    break
    else:
        # Queue-based Bellman-Ford on the residual network. Revisit a vertex
        # only when its label improves. Reverse arcs may have negative costs.
        from collections import deque

        # Compile stable vertex and arc indices once. edge() inserts the forward
        # and reverse entries together, so paired residual indices differ by 1.
        vertices = {
            name: i
            for i, name in enumerate(dict.fromkeys(("@", "#", *(u for u, v in caps))))
        }
        adjacent = [[] for _ in vertices]
        residual = list(caps.values())
        for index, (u, v) in enumerate(caps):
            adjacent[vertices[u]].append((vertices[v], costs[u, v], index))
        source, sink = vertices["@"], vertices["#"]
        while True:
            d = [float("inf")] * len(vertices)
            d[source] = 0
            prev = [None] * len(vertices)
            queue = deque([source])
            queued = bytearray(len(vertices))
            while queue:
                u = queue.popleft()
                queued[u] = 0
                base = d[u]
                for v, weight, index in adjacent[u]:
                    if residual[index] and base + weight < d[v]:
                        prev[v] = (u, index)
                        d[v] = base + weight
                        if not queued[v]:
                            queue.append(v)
                            queued[v] = 1
            if prev[sink] is None:
                break
            v = sink
            while v != source:
                v, index = prev[v]
                residual[index] -= 1
                residual[index ^ 1] += 1
        caps.update(zip(caps, residual))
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
