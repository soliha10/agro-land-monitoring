/**
 * Territory map (MapLibre): real Sentinel-2 cloudless imagery around the demo area (OpenFreeMap labels),
 * the synthetic satellite epochs of the massif, published drone orthophotos, parcels, canals, AI signals and
 * the live drone of the active mission. With `relief` the map is pitched over real relief (AWS Terrain Tiles).
 */
import maplibregl, { type GeoJSONSource, type ImageSource, type StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { STATUS_COLOR } from "@/components/domain";
import type { Cover, Epoch, Parcel } from "@/data/types";
import { getWorld } from "@/data/world";
import { useL } from "@/i18n";
import { along, polylineLength, rectCorners, toLngLat, type Rect, type XY } from "@/lib/geo";
import { orthophoto, satellite } from "@/render/imagery";
import { dronePose } from "@/sim/MissionRunner";
import { FOOTPRINT } from "@/sim/plan";
import { useApp, type Mission } from "@/store/app";

const STYLE_URL = "https://tiles.openfreemap.org/styles/dark";
const SATELLITE = {
  type: "raster" as const,
  tiles: ["https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/{z}/{y}/{x}.jpg"],
  tileSize: 256,
  maxzoom: 14,
  attribution: "Sentinel-2 cloudless 2020 by EOX (contains modified Copernicus Sentinel data 2020)",
};
const DEM = {
  type: "raster-dem" as const,
  tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
  tileSize: 256,
  maxzoom: 14,
  encoding: "terrarium" as const,
  attribution: "Terrain Tiles: Mapzen, AWS Open Data",
};
const CAMERA_3D = { pitch: 55, bearing: -18 };

/** Elevation and hillshade, added on first use and toggled afterwards. */
function setRelief(map: maplibregl.Map, on: boolean) {
  if (on && !map.getSource("dem")) {
    map.addSource("dem", DEM);
    map.addSource("dem-shade", DEM);
    map.addLayer({ id: "shade", type: "hillshade", source: "dem-shade", paint: { "hillshade-exaggeration": 0.3, "hillshade-shadow-color": "#0b1020" } }, map.getStyle().layers.find((l) => l.type === "symbol")?.id);
  }
  if (map.getLayer("shade")) map.setLayoutProperty("shade", "visibility", on ? "visible" : "none");
  map.setTerrain(on ? { source: "dem", exaggeration: 2 } : null);
}

const BLANK =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

let stylePromise: Promise<StyleSpecification | string> | null = null;
function baseStyle(): Promise<StyleSpecification | string> {
  stylePromise ??= fetch(STYLE_URL, { signal: AbortSignal.timeout(4000) })
    .then((r) => (r.ok ? (r.json() as Promise<StyleSpecification>) : Promise.reject()))
    .catch(() => ({
      version: 8 as const,
      glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
      sources: {},
      layers: [{ id: "bg", type: "background" as const, paint: { "background-color": "#0b1020" } }],
    }));
  return stylePromise;
}

export interface TerritoryMapProps {
  epoch: Epoch | "none";
  showOrthos?: boolean;
  showParcels?: boolean;
  thematic?: "none" | "category" | "mismatch";
  showCanals?: boolean;
  showSignals?: boolean;
  signalIds?: string[];
  selectedParcelId?: string | null;
  onSelectParcel?: (id: string | null) => void;
  selectedSignalId?: string | null;
  onSelectSignal?: (id: string) => void;
  missionId?: string | null;
  focus?: Rect | null;
  interactive?: boolean;
  /** Pitched view over real relief. */
  relief?: boolean;
  onReady?: (map: maplibregl.Map) => void;
  className?: string;
}

const MISMATCH: Partial<Record<Cover, Cover[]>> = {
  cotton: ["fallow", "orchard_young", "vegetables"],
  vegetables: ["fallow"],
  wheat: ["fallow"],
};
export const isMismatch = (p: Parcel) => (MISMATCH[p.declared] ?? []).includes(p.cover[2026]);

const ring = (poly: XY[]) => [...poly.map(toLngLat), toLngLat(poly[0])];

function parcelsGeo() {
  const w = getWorld();
  return {
    type: "FeatureCollection" as const,
    features: w.parcels.map((p) => ({
      type: "Feature" as const,
      id: Number(p.id.slice(2)),
      properties: { id: p.id, category: p.category, mismatch: isMismatch(p) ? 1 : 0, cad: p.cadastral.slice(-4) },
      geometry: { type: "Polygon" as const, coordinates: [ring(p.poly)] },
    })),
  };
}

function canalsGeo(names: Record<string, string>) {
  return {
    type: "FeatureCollection" as const,
    features: getWorld().canals.map((c) => ({
      type: "Feature" as const,
      properties: { id: c.id, kind: c.kind, name: names[c.id] ?? c.id },
      geometry: { type: "LineString" as const, coordinates: c.line.map(toLngLat) },
    })),
  };
}

function signalsGeo(statuses: Record<string, string>, ids?: string[]) {
  const sig = getWorld().signals.filter((s) => !ids || ids.includes(s.id));
  return {
    polys: {
      type: "FeatureCollection" as const,
      features: sig.map((s) => ({
        type: "Feature" as const,
        properties: { id: s.id, color: STATUS_COLOR[statuses[s.id] as keyof typeof STATUS_COLOR] ?? "#ff9f43" },
        geometry: { type: "Polygon" as const, coordinates: [ring(s.contour)] },
      })),
    },
    points: {
      type: "FeatureCollection" as const,
      features: sig.map((s) => ({
        type: "Feature" as const,
        properties: { id: s.id, code: s.code, color: STATUS_COLOR[statuses[s.id] as keyof typeof STATUS_COLOR] ?? "#ff9f43" },
        geometry: { type: "Point" as const, coordinates: toLngLat(s.at) },
      })),
    },
  };
}

function pathGeo(m: Mission | undefined) {
  if (!m) return { type: "FeatureCollection" as const, features: [] };
  const len = polylineLength(m.path);
  const flown: XY[] = [];
  let acc = 0;
  for (let i = 0; i < m.path.length; i++) {
    if (i > 0) acc += Math.hypot(m.path[i][0] - m.path[i - 1][0], m.path[i][1] - m.path[i - 1][1]);
    if (acc <= m.progress * len) flown.push(m.path[i]);
  }
  if (m.progress > 0 && m.progress < 1) flown.push(along(m.path, m.progress * len).p);
  const pose = dronePose(m);
  const fw = FOOTPRINT.w / 2;
  const fh = FOOTPRINT.h / 2;
  const foot: XY[] = [
    [pose.p[0] - fw, pose.p[1] - fh],
    [pose.p[0] + fw, pose.p[1] - fh],
    [pose.p[0] + fw, pose.p[1] + fh],
    [pose.p[0] - fw, pose.p[1] + fh],
  ];
  return {
    type: "FeatureCollection" as const,
    features: [
      { type: "Feature" as const, properties: { kind: "plan" }, geometry: { type: "LineString" as const, coordinates: m.path.map(toLngLat) } },
      ...(flown.length > 1 ? [{ type: "Feature" as const, properties: { kind: "flown" }, geometry: { type: "LineString" as const, coordinates: flown.map(toLngLat) } }] : []),
      { type: "Feature" as const, properties: { kind: "area" }, geometry: { type: "Polygon" as const, coordinates: [ring([[m.rect.x0, m.rect.y0], [m.rect.x1, m.rect.y0], [m.rect.x1, m.rect.y1], [m.rect.x0, m.rect.y1]])] } },
      ...(m.status === "FLYING" ? [{ type: "Feature" as const, properties: { kind: "footprint" }, geometry: { type: "Polygon" as const, coordinates: [ring(foot)] } }] : []),
    ],
  };
}

function setImage(map: maplibregl.Map, id: string, url: string, coordinates: ReturnType<typeof rectCorners>) {
  const src = map.getSource(id) as ImageSource | undefined;
  if (!src) return;
  const apply = () => {
    try {
      src.updateImage({ url, coordinates });
    } catch {
      /* the map was removed while the image was rendering */
    }
  };
  // replacing the placeholder while it is still loading aborts it (and logs an AbortError)
  if (src.loaded()) return apply();
  const onData = (e: maplibregl.MapSourceDataEvent) => {
    if (e.sourceId !== id || !src.loaded()) return;
    map.off("sourcedata", onData);
    apply();
  };
  map.on("sourcedata", onData);
}

const DRONE_SVG = `<svg viewBox="0 0 40 40" width="34" height="34"><g fill="none" stroke="#0b1020" stroke-width="5"><path d="M10 10L30 30M30 10L10 30"/></g><g fill="none" stroke="#f8fafc" stroke-width="2.6"><path d="M10 10L30 30M30 10L10 30"/></g><g fill="#22c55e" stroke="#0b1020" stroke-width="1.5"><circle cx="9" cy="9" r="5"/><circle cx="31" cy="9" r="5"/><circle cx="9" cy="31" r="5"/><circle cx="31" cy="31" r="5"/></g><rect x="15" y="14" width="10" height="12" rx="3" fill="#f8fafc" stroke="#0b1020" stroke-width="1.5"/><path d="M20 4l3 5h-6z" fill="#facc15"/></svg>`;

export function TerritoryMap(props: TerritoryMapProps) {
  const l = useL();
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const loaded = useRef(false);
  const [ready, setReady] = useState(false);
  const droneMarker = useRef<maplibregl.Marker | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const signals = useApp((s) => s.signals);
  const missions = useApp((s) => s.missions);
  const statuses = useMemo(() => Object.fromEntries(Object.entries(signals).map(([k, v]) => [k, v.status])), [signals]);
  const canalNames = useMemo(() => Object.fromEntries(getWorld().canals.map((c) => [c.id, l(c.name)])), [l]);
  const published = useMemo(() => missions.filter((m) => m.status === "PUBLISHED"), [missions]);
  const mission = props.missionId ? missions.find((m) => m.id === props.missionId) : undefined;

  // --- create the map once --------------------------------------------------------------------
  useEffect(() => {
    let disposed = false;
    baseStyle().then((style) => {
      if (disposed || !el.current) return;
      const sw = toLngLat([0, 0]);
      const ne = toLngLat([3200, 2400]);
      const map = new maplibregl.Map({
        container: el.current,
        style,
        bounds: [sw, ne],
        fitBoundsOptions: { padding: 30 },
        attributionControl: { compact: true },
        interactive: props.interactive !== false,
        maxZoom: 20,
        maxPitch: 70,
      });
      mapRef.current = map;
      if (props.interactive !== false) map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");
      if (props.interactive !== false) map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-left");
      map.on("load", () => {
        if (disposed) return;
        // real imagery under everything we draw (and under the basemap labels)
        map.addSource("real-sat", SATELLITE);
        map.addLayer({ id: "real-sat", type: "raster", source: "real-sat", paint: { "raster-brightness-max": 0.9, "raster-fade-duration": 200 } }, map.getStyle().layers.find((l) => l.type === "symbol")?.id);
        if (propsRef.current.relief) {
          setRelief(map, true);
          if (!propsRef.current.focus) map.easeTo({ ...CAMERA_3D, duration: 0 });
        }
        const corners = rectCorners({ x0: 0, y0: 0, x1: 3200, y1: 2400 });
        for (const e of [2025, 2026] as const) {
          map.addSource(`sat-${e}`, { type: "image", url: BLANK, coordinates: corners });
          map.addLayer({ id: `sat-${e}`, type: "raster", source: `sat-${e}`, paint: { "raster-fade-duration": 0 }, layout: { visibility: "none" } });
          satellite(e).then((r) => r && !disposed && setImage(map, `sat-${e}`, r.url, corners));
        }
        map.addSource("parcels", { type: "geojson", data: parcelsGeo() });
        map.addLayer({
          id: "parcels-fill", type: "fill", source: "parcels",
          paint: { "fill-color": "#000", "fill-opacity": 0 },
        });
        map.addLayer({
          id: "parcels-line", type: "line", source: "parcels",
          paint: {
            "line-color": ["case", ["boolean", ["feature-state", "selected"], false], "#facc15", "#f8fafc"],
            // zoom must be the outermost input of a data-driven width
            "line-width": ["interpolate", ["linear"], ["zoom"], 13, ["case", ["boolean", ["feature-state", "selected"], false], 2.5, 0.4], 17, ["case", ["boolean", ["feature-state", "selected"], false], 3.5, 1.2]],
            "line-opacity": ["case", ["boolean", ["feature-state", "selected"], false], 1, 0.55],
          },
        });
        map.addSource("canals", { type: "geojson", data: canalsGeo(canalNames) });
        map.addLayer({
          id: "canals", type: "line", source: "canals",
          paint: { "line-color": ["match", ["get", "kind"], "collector", "#a78bfa", "#38bdf8"], "line-width": ["match", ["get", "kind"], "main", 3, 2], "line-opacity": 0.85 },
        });
        map.addLayer({
          id: "canals-label", type: "symbol", source: "canals",
          layout: { "symbol-placement": "line", "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": 11, "text-offset": [0, -1] },
          paint: { "text-color": "#bae6fd", "text-halo-color": "#0b1020", "text-halo-width": 1.4 },
        });
        const sg = signalsGeo(statuses, propsRef.current.signalIds);
        map.addSource("signals-poly", { type: "geojson", data: sg.polys });
        map.addSource("signals-pt", { type: "geojson", data: sg.points });
        map.addLayer({ id: "signals-fill", type: "fill", source: "signals-poly", paint: { "fill-color": ["get", "color"], "fill-opacity": 0.16 } });
        map.addLayer({ id: "signals-line", type: "line", source: "signals-poly", paint: { "line-color": ["get", "color"], "line-width": 2.2, "line-dasharray": [2, 1] } });
        map.addLayer({
          id: "signals-pt", type: "circle", source: "signals-pt",
          paint: { "circle-radius": ["case", ["==", ["get", "id"], propsRef.current.selectedSignalId ?? ""], 9, 6.5], "circle-color": ["get", "color"], "circle-stroke-color": "#0b1020", "circle-stroke-width": 2 },
        });
        map.addLayer({
          id: "signals-label", type: "symbol", source: "signals-pt",
          layout: { "text-field": ["get", "code"], "text-font": ["Noto Sans Regular"], "text-size": 11, "text-offset": [0, 1.4], "text-anchor": "top" },
          paint: { "text-color": "#fde68a", "text-halo-color": "#0b1020", "text-halo-width": 1.5 },
        });
        map.addSource("path", { type: "geojson", data: pathGeo(undefined) });
        map.addLayer({ id: "path-area", type: "line", source: "path", filter: ["==", ["get", "kind"], "area"], paint: { "line-color": "#22c55e", "line-width": 1.5, "line-dasharray": [3, 2], "line-opacity": 0.8 } });
        map.addLayer({ id: "path-foot", type: "fill", source: "path", filter: ["==", ["get", "kind"], "footprint"], paint: { "fill-color": "#22c55e", "fill-opacity": 0.12 } });
        map.addLayer({ id: "path-plan", type: "line", source: "path", filter: ["==", ["get", "kind"], "plan"], paint: { "line-color": "#e2e8f0", "line-width": 1.2, "line-opacity": 0.7, "line-dasharray": [1, 1.5] } });
        map.addLayer({ id: "path-flown", type: "line", source: "path", filter: ["==", ["get", "kind"], "flown"], paint: { "line-color": "#22c55e", "line-width": 2.6 } });

        map.on("click", (e) => {
          const p = propsRef.current;
          const sig = map.queryRenderedFeatures(e.point, { layers: ["signals-pt"] })[0];
          if (sig && p.onSelectSignal) return p.onSelectSignal(String(sig.properties.id));
          const f = map.queryRenderedFeatures(e.point, { layers: ["parcels-fill"] })[0];
          p.onSelectParcel?.(f ? String(f.properties.id) : null);
        });
        for (const layer of ["signals-pt", "parcels-fill"]) {
          map.on("mouseenter", layer, () => (map.getCanvas().style.cursor = "pointer"));
          map.on("mouseleave", layer, () => (map.getCanvas().style.cursor = ""));
        }
        loaded.current = true;
        setReady(true);
        propsRef.current.onReady?.(map);
      });
    });
    return () => {
      disposed = true;
      loaded.current = false;
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- reactive updates (re-run once the map has loaded) ---------------------------------------

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded.current) return;
    for (const e of [2025, 2026]) map.setLayoutProperty(`sat-${e}`, "visibility", props.epoch === e ? "visible" : "none");
    const vis = (on: boolean | undefined) => (on === false ? "none" : "visible");
    map.setLayoutProperty("parcels-line", "visibility", vis(props.showParcels));
    map.setLayoutProperty("parcels-fill", "visibility", vis(props.showParcels));
    for (const l of ["canals", "canals-label"]) map.setLayoutProperty(l, "visibility", vis(props.showCanals));
    for (const l of ["signals-fill", "signals-line", "signals-pt", "signals-label"]) map.setLayoutProperty(l, "visibility", vis(props.showSignals));
    const th = props.thematic ?? "none";
    map.setPaintProperty(
      "parcels-fill", "fill-color",
      th === "mismatch" ? ["case", ["==", ["get", "mismatch"], 1], "#f97316", "#64748b"] : ["match", ["get", "category"], "orchard", "#22c55e", "homestead", "#f472b6", "#facc15"],
    );
    map.setPaintProperty("parcels-fill", "fill-opacity", th === "none" ? 0 : th === "mismatch" ? ["case", ["==", ["get", "mismatch"], 1], 0.45, 0.08] : 0.28);
  }, [props.epoch, props.showParcels, props.showCanals, props.showSignals, props.thematic, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded.current) return;
    const sg = signalsGeo(statuses, props.signalIds);
    (map.getSource("signals-poly") as GeoJSONSource).setData(sg.polys);
    (map.getSource("signals-pt") as GeoJSONSource).setData(sg.points);
    map.setPaintProperty("signals-pt", "circle-radius", ["case", ["==", ["get", "id"], props.selectedSignalId ?? ""], 9.5, 6.5]);
  }, [statuses, props.signalIds?.join(","), props.selectedSignalId, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (map && loaded.current) (map.getSource("canals") as GeoJSONSource).setData(canalsGeo(canalNames));
  }, [canalNames, ready]);

  const prevSel = useRef<string | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded.current) return;
    if (prevSel.current) map.setFeatureState({ source: "parcels", id: Number(prevSel.current.slice(2)) }, { selected: false });
    if (props.selectedParcelId) map.setFeatureState({ source: "parcels", id: Number(props.selectedParcelId.slice(2)) }, { selected: true });
    prevSel.current = props.selectedParcelId ?? null;
  }, [props.selectedParcelId, ready]);

  // orthophotos of published missions
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded.current) return;
    for (const m of published) {
      const id = `ortho-${m.id}`;
      if (map.getSource(id)) continue;
      const coords = rectCorners(m.rect);
      map.addSource(id, { type: "image", url: BLANK, coordinates: coords });
      map.addLayer({ id, type: "raster", source: id, paint: { "raster-fade-duration": 0 } }, "parcels-fill");
      orthophoto(m.rect).then((r) => r && mapRef.current === map && setImage(map, id, r.url, coords));
    }
    for (const m of published) map.getLayer(`ortho-${m.id}`) && map.setLayoutProperty(`ortho-${m.id}`, "visibility", props.showOrthos === false ? "none" : "visible");
  }, [published, props.showOrthos, ready]);

  // live mission path and drone marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded.current) return;
    (map.getSource("path") as GeoJSONSource).setData(pathGeo(mission));
    if (mission && ["PREFLIGHT", "FLYING", "LANDING"].includes(mission.status)) {
      const pose = dronePose(mission);
      if (!droneMarker.current) {
        const d = document.createElement("div");
        d.innerHTML = DRONE_SVG;
        d.className = "alm-drone";
        droneMarker.current = new maplibregl.Marker({ element: d, rotationAlignment: "map" }).setLngLat(toLngLat(pose.p)).addTo(map);
      }
      droneMarker.current.setLngLat(toLngLat(pose.p)).setRotation(90 - (pose.heading * 180) / Math.PI);
      droneMarker.current.getElement().style.opacity = pose.airborne ? "1" : "0.75";
    } else {
      droneMarker.current?.remove();
      droneMarker.current = null;
    }
  }, [mission, ready]);

  const relief = !!props.relief;
  const reliefShown = useRef(relief);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded.current || reliefShown.current === relief) return;
    reliefShown.current = relief;
    setRelief(map, relief);
    map.easeTo({ ...(relief ? CAMERA_3D : { pitch: 0, bearing: 0 }), duration: 900 });
  }, [relief, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !props.focus) return;
    const f = props.focus;
    const go = () => {
      const cam = map.cameraForBounds([toLngLat([f.x0, f.y0]), toLngLat([f.x1, f.y1])], { padding: 60, maxZoom: 17.2 });
      if (cam) map.easeTo({ ...cam, ...(propsRef.current.relief ? CAMERA_3D : { pitch: 0, bearing: 0 }), duration: 900 });
    };
    if (loaded.current) go();
    else map.once("load", go);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.focus && [props.focus.x0, props.focus.y0, props.focus.x1, props.focus.y1].join(","), ready]);

  return <div ref={el} className={props.className ?? "h-full w-full"} />;
}
