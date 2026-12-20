import {
  Map,
  ScaleControl,
  setWorkerCount,
  setWorkerUrl,
  type GeoJSONSource,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
setWorkerUrl(workerUrl);
import type { FeatureCollection } from "geojson";
import { baseStyle } from "./core";
import {
  box,
  tileURL,
  widths,
  type Bind,
  type Engine,
  type Layers,
} from "./render";
export function start({
  root,
  data,
  view,
  move,
  tap,
  fail,
  tiles,
}: Bind): Engine {
  setWorkerCount(2);
  const map = new Map({
    container: root,
    style: { version: 8, sources: {}, layers: [] },
    center: view.center,
    zoom: view.zoom,
    minZoom: 9,
    maxZoom: 16,
    attributionControl: false,
    scrollZoom: false,
    dragRotate: false,
    touchPitch: false,
    pitchWithRotate: false,
    fadeDuration: 0,
  });
  map.touchZoomRotate.disableRotation();
  map.once("idle", () => {
    if (!dead) root.dataset.ready = "true";
  });
  map.addControl(new ScaleControl({ maxWidth: 80 }), "bottom-left");
  let ready = false,
    dead = false,
    pending: Layers | undefined;
  const update = (end = false) =>
    move({ center: map.getCenter().toArray(), zoom: map.getZoom() }, end);
  map.on("move", () => update());
  map.on("moveend", () => update(true));
  map.on("click", (e) => tap(e.lngLat.toArray()));
  map.on("webglcontextlost", fail);
  const timeout = setTimeout(() => {
    if (!ready && !dead) fail();
  }, 9000);
  map.on("error", () => {
    if (!dead) fail();
  });
  const apply = (l: Layers) => {
    if (dead || !ready) return;
    const { lines, cells, heat, dark, intensity } = l;
    const fc: FeatureCollection = { type: "FeatureCollection", features: [] };
    for (const c of cells)
      fc.features.push({
        type: "Feature",
        properties: { color: c.color },
        geometry: { type: "Polygon", coordinates: [box(c.geo)] },
      });
    for (const p of heat)
      fc.features.push({
        type: "Feature",
        properties: {},
        geometry: { type: "Point", coordinates: p },
      });
    for (const { leg, transfer } of lines)
      fc.features.push({
        type: "Feature",
        properties: {
          color: transfer ? "#08774f" : "#2460c0",
          road: leg.method === "OSRM",
        },
        geometry: { type: "LineString", coordinates: leg.shape },
      });
    map.setPaintProperty("paper", "background-color", baseStyle("land", dark));
    if (!tiles)
      for (const k of Object.keys(widths))
        map.setPaintProperty(
          k,
          ["water", "park"].includes(k) ? "fill-color" : "line-color",
          baseStyle(k, dark),
        );
    if (!tiles)
      map.setLayoutProperty(
        "boundary",
        "visibility",
        l.boundaries ? "visible" : "none",
      );
    map.setPaintProperty("density", "heatmap-intensity", intensity);
    void map
      .getSource<GeoJSONSource>("overlay")
      ?.setData(fc)
      .catch(() => {
        if (!dead) fail();
      });
  };
  map.once("load", () => {
    if (dead) return;
    try {
      map.addLayer({
        id: "paper",
        type: "background",
        paint: { "background-color": "#f0e9dc" },
      });
      if (tiles && tileURL) {
        map.addSource("tiles", {
          type: "raster",
          tiles: [tileURL],
          tileSize: 256,
        });
        map.addLayer({ id: "tiles", type: "raster", source: "tiles" });
      } else {
        map.addSource("city", { type: "geojson", data });
        for (const k of [
          "park",
          "water",
          "street",
          "major",
          "river",
          "bridge",
          "boundary",
        ]) {
          const common = {
            id: k,
            source: "city",
            filter: ["==", ["get", "kind"], k] as [
              "==",
              ["get", string],
              string,
            ],
          };
          if (["park", "water"].includes(k))
            map.addLayer({ ...common, type: "fill" });
          else
            map.addLayer({
              ...common,
              type: "line",
              paint: {
                ...(k === "boundary" ? { "line-dasharray": [4, 3] } : {}),
                "line-width": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  9,
                  widths[k] * 0.45,
                  13,
                  widths[k] * 1.7,
                  16,
                  widths[k] * 4,
                ],
              },
            });
        }
      }
      map.addSource("overlay", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addLayer({
        id: "zones",
        source: "overlay",
        type: "fill",
        filter: ["==", ["geometry-type"], "Polygon"],
        paint: { "fill-color": ["get", "color"], "fill-opacity": 0.32 },
      });
      map.addLayer({
        id: "density",
        source: "overlay",
        type: "heatmap",
        filter: ["==", ["geometry-type"], "Point"],
        paint: {
          "heatmap-radius": [
            "interpolate",
            ["linear"],
            ["zoom"],
            9,
            20,
            15,
            90,
          ],
          "heatmap-opacity": 0.78,
        },
      });
      for (const road of [true, false])
        map.addLayer({
          id: "path" + road,
          source: "overlay",
          type: "line",
          filter: ["==", ["get", "road"], road],
          paint: {
            "line-color": ["get", "color"],
            "line-width": 4,
            ...(road ? {} : { "line-dasharray": [2, 1.4] }),
          },
        });
      ready = true;
      clearTimeout(timeout);
      if (pending) apply(pending);
      update();
    } catch {
      fail();
    }
  });
  return {
    project(p) {
      const q = map.project(p);
      return [q.x, q.y];
    },
    view(v) {
      map.jumpTo({ ...v, bearing: 0, pitch: 0 });
    },
    fit(ps) {
      if (!ps.length) return;
      const xs = ps.map((p) => p[0]),
        ys = ps.map((p) => p[1]);
      map.fitBounds(
        [
          [Math.min(...xs), Math.min(...ys)],
          [Math.max(...xs), Math.max(...ys)],
        ],
        { padding: 50, maxZoom: 14, duration: 0 },
      );
    },
    resize() {
      map.resize();
    },
    draw(l) {
      pending = l;
      apply(l);
    },
    destroy() {
      dead = true;
      clearTimeout(timeout);
      map.remove();
    },
  };
}
