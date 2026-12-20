# Shared map architecture

~~~mermaid
flowchart LR
  Citizen --> Picker --> GeoMap
  Desk --> GeoMap
  Studio --> GeoMap
  GeoMap -->|WebGL2| MapLibre
  GeoMap -->|light or fallback| Leaflet
  Leaflet -->|failure| List
  GeoJSON --> MapLibre
  GeoJSON --> Leaflet
  Desk -->|commands| FastAPI
  Studio -->|scenario| FastAPI
  FastAPI --> Planner
  FastAPI --> DynamoDB
  Planner --> Haversine
  Planner --> OSRM
~~~

src/geo/core.ts owns WGS84 conversions, Turf interpolation, route legs and screen-space clusters. Map.tsx owns selection, measurement, camera synchronization, marker buttons, resize observation and cleanup. The render.ts interface lets gl.ts and leaf.ts manage their imperative lifecycles. Direct Leaflet keeps one React controller across both engines. A one-level offset normalizes 512 and 256 pixel zoom conventions.

MapLibre uses a Vite-bundled worker, a shared base fetch and a separate dynamic source. Leaflet draws onto canvas. Startup error or WebGL loss falls back to Leaflet, then a list. Dynamic imports execute on demand. The service worker downloads both chunks for offline use. Camera end events and threshold checks prevent update loops between the comparison maps.
