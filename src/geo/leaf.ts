import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { baseStyle, latlng, type Point } from "./core";
import { box, widths, tileURL, type Bind, type Engine } from "./render";
export function start({
  root,
  data,
  view,
  move,
  tap,
  tiles,
  fail,
}: Bind): Engine {
  const map = L.map(root, {
    zoomControl: false,
    attributionControl: false,
    preferCanvas: true,
    zoomSnap: 0,
    zoomAnimation: false,
    fadeAnimation: false,
    minZoom: 10,
    maxZoom: 17,
    scrollWheelZoom: false,
  }).setView(latlng(view.center), view.zoom + 1);
  const pt = (a: L.LatLng): Point => [a.lng, a.lat];
  const update = (end = false) =>
    move({ center: pt(map.getCenter()), zoom: map.getZoom() - 1 }, end);
  map
    .on("click", (e) => tap(pt(e.latlng)))
    .on("move", () => update())
    .on("moveend", () => update(true));
  L.control.scale({ imperial: false, position: "bottomleft" }).addTo(map);
  const base = L.geoJSON(data, { interactive: false });
  if (tiles && tileURL) L.tileLayer(tileURL).once("tileerror", fail).addTo(map);
  else base.addTo(map);
  let theme: boolean | undefined,
    shown = false;
  root.dataset.ready = "true";
  const overlays = L.layerGroup().addTo(map);
  return {
    project(p) {
      const q = map.latLngToContainerPoint(latlng(p));
      return [q.x, q.y];
    },
    fit(ps) {
      if (ps.length)
        map.fitBounds(ps.map(latlng), {
          padding: [48, 48],
          maxZoom: 15,
          animate: false,
        });
    },
    view(v) {
      map.setView(latlng(v.center), v.zoom + 1, { animate: false });
    },
    resize() {
      map.invalidateSize();
    },
    destroy() {
      map.off("move moveend click");
      map.remove();
    },
    draw({ dark, lines, cells, heat, intensity, boundaries }) {
      if (theme !== dark || shown !== boundaries) {
        shown = boundaries;
        theme = dark;
        root.style.backgroundColor = baseStyle("land", dark);
        base.setStyle((f) => {
          const kind = f?.properties.kind;
          return {
            color: baseStyle(kind, dark),
            weight: widths[kind],
            opacity: kind === "boundary" && !boundaries ? 0 : 1,
            dashArray: kind === "boundary" ? "6 4" : undefined,
            fillOpacity: 1,
          };
        });
      }
      overlays.clearLayers();
      for (const c of cells)
        L.polygon(box(c.geo).map(latlng), {
          color: c.color,
          fillOpacity: 0.32,
          weight: 1,
          interactive: false,
        }).addTo(overlays);
      for (const p of heat)
        L.circle(latlng(p), {
          radius: 540,
          color: "#c74315",
          fillOpacity: 0.13 * intensity,
          stroke: false,
          interactive: false,
        }).addTo(overlays);
      for (const { leg, transfer } of lines)
        L.polyline(leg.shape.map(latlng), {
          color: transfer ? "#08774f" : "#2460c0",
          weight: 4,
          dashArray: leg.method === "OSRM" ? undefined : "7 6",
          interactive: false,
        }).addTo(overlays);
    },
  };
}
