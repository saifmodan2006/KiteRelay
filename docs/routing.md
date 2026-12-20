# Cost providers and assignment

Each feasible path consumes a volunteer, one split incident and one centre slot. The optimizer maximizes integral flow then minimizes summed integer edge costs. Queue-based Bellman–Ford relaxation supports negative reverse costs to reroute a previous match. Nearest first consumes the cheapest compatible pair in report order.

| Mode | Cost per leg |
|---|---|
| synthetic | Cartesian distance × 100 rounded, original lab and board only |
| geographic | Haversine km × 100 rounded |
| time | Haversine km × 3600 / speed rounded to seconds |
| road | OSRM duration rounded to seconds or time estimate |

Radius is 6371.0088 km. Speed defaults to 24 km/h (5–80). Each ETA rounds up independently to a minute. Totals use unrounded times. No traffic or handling time is included. The map shows physical estimates even when the planner uses synthetic costs. Dashed legs use estimates. Solid legs use returned geometry. Speed affects estimates only.

Priority is opt-in. Given F the smaller of volunteer and incident counts and M the maximum feasible pair cost, B = 1 + F × M. Split edges cost zero for Critical, F × B for High and (F+1) × B for Normal. At fixed flow, losing a critical cannot be offset by upgrading all other normal cases. A single high improvement outweighs any travel saving. Cardinality stays first, then critical count, high count and travel. These are synthetic priorities.

## Optional local road graph

The installed graph uses [Geofabrik Western Zone](https://download.geofabrik.de/asia/india/index.html) data from 19 December 2026, © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. To rebuild, create .mapcache and save the Western Zone osm.pbf as .mapcache/west.pbf. Use osmium-tool to include roads outside the selectable area.

~~~sh
osmium extract -b 72.36,22.88,72.78,23.23 -s complete_ways -o .mapcache/ahmedabad.osm.pbf .mapcache/west.pbf
~~~
 From this directory's repository root, prepare it with Docker in PowerShell or bash.

~~~sh
docker run --rm -v "${PWD}/.mapcache:/data" osrm/osrm-backend:v5.25.0 osrm-extract -p /opt/car.lua /data/ahmedabad.osm.pbf
docker run --rm -v "${PWD}/.mapcache:/data" osrm/osrm-backend:v5.25.0 osrm-partition /data/ahmedabad.osrm
docker run --rm -v "${PWD}/.mapcache:/data" osrm/osrm-backend:v5.25.0 osrm-customize /data/ahmedabad.osrm
docker compose --profile routing up -d osrm
~~~

Set OSRM_URL to http://127.0.0.1:5000 before starting Python. Select road. The [OSRM route API](https://project-osrm.org/docs/v5.24.0/api/) returns driving geometry, metres and seconds. Four workers, 1.2 s HTTP timeouts, a 48-pair limit and 256 cached successes bound work. Restart after graph changes. Missing service, malformed or out-of-bounds geometry, no route and larger matrices fall back to estimates. An estimate never establishes road reachability. All eight default legs returned OSRM geometry locally. GPS origins bypass the cache and require the loopback OSRM address shown above. The container uses warning-level logging and a read-only graph mount.

## Catalyst simulator routing

The local Ahmedabad OSRM installation responded to a real route query during verification. The existing files total approximately 120 MB and its idle Linux container used approximately 70 MiB on the workstation. Those measurements do not establish AppSail cold-start time, peak memory or student credit cost. A separate hosted OSRM service would require further account verification and runtime testing.

HeiGIT offers a free openrouteservice API with a registered key and provider limits. This would add a new account and a source of request limits for multi-leg comparisons. The Catalyst simulator instead computes the existing geographic estimate and exposes the estimate source and dashed geometry. It sends no route coordinates to a third party. It draws the bundled attributed OpenStreetMap-derived geometry and does not fetch or pre-cache OSMF raster tiles. [HeiGIT API](https://api.heigit.org/) · [OpenStreetMap tile policy](https://operations.osmfoundation.org/policies/tiles/)
