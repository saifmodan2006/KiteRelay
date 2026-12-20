# Map data

The dispatcher world overview uses [Natural Earth land polygons](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_land.geojson) at 1:110 million, [public domain](https://www.naturalearthdata.com/about/terms-of-use/). The local world.svg uses an equirectangular projection with longitude + 180 and 90 minus latitude, rounded to two decimals. No device coordinates are sent to a map tile service.

## Ahmedabad data

Road, river, water, park, bridge and place data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The derived databases public/ahmedabad.geojson and src/geo/places.json are available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), separately from the repository MIT code. Preserve visible credit, links and share-alike obligations. No tiles were scraped.

[Roads and waterways](ahmedabad.overpass) and [supplementary labels](places.overpass) were acquired through Overpass on 20 December 2026. The first extract reports a base time of 09:30:40 UTC. To regenerate, submit each query to a permitted Overpass instance. Save the JSON replies respectively as .mapcache/osm.json and .mapcache/places.json. Run python tools/extract.py and format src/geo/places.json with Prettier. The upstream database changes over time.

Coordinates are [longitude, latitude] in decimal degrees. Manual entry and Leaflet use latitude first. The selectable extent is 72.428–72.700 east and 22.945–23.155 north. Ways may extend beyond it. Only selected road classes and closed areas are included. Rivers may be styled centrelines. Labels use English or ASCII alternatives. Nearest named areas approximate proximity. The coverage grid is analytical. The optional taluka layer includes six complete administrative features from the [routing extract](routing.md). These lines do not represent municipal wards or an authoritative jurisdiction lookup. To rebuild after the base map, run the following from the repository with osmium-tool installed.

~~~sh
osmium tags-filter .mapcache/ahmedabad.osm.pbf r/admin_level=6,7,8,9,10 -o .mapcache/divisions.osm.pbf
osmium export .mapcache/divisions.osm.pbf -o .mapcache/divisions.geojson
python tools/boundaries.py
~~~

Incidents, responders, treatment centres, capacity and trajectories are fictional. Legacy zone anchors are defined in api/geo.py. The Cartesian benchmark remains separate.
