# AGRO & LAND MONITORING (MVP)

Land monitoring dashboard for the Uzinfocom drone program, direction 8 "Agro & Land Monitoring (U-Maps)".
It follows the final storyboard `Agro_Land_Monitoring_Video_Script_Storyboard_with_UMaps_Финал.docx`:

**satellite → AI → DJI Matrice 4E drone → processing → U-Maps**, plus three scenarios:

| Storyboard | Where in the MVP |
|---|---|
| Principle of work | Overview: the 5-step pipeline, KPIs, territory map, event feed |
| Scenario 1: potentially unused farmland | Change control (swipe 2025 / 2026) → signal card → drone survey → orthophoto → specialist decision → hand-over |
| Scenario 2: new objects and land-use changes | Same loop for a new warehouse, a homestead encroachment, a field turned into an orchard |
| Scenario 3: irrigation infrastructure | Irrigation page: canals, corridor flight along a canal, points of attention (breach, reeds, waterlogging, pump) |
| Final: result in U-Maps | Reports: season summary, PDF (print), GeoJSON export, "hand over to U-Maps" (mock) |

**3D cartography** (concept module "3D-картография"): every published drone survey opens as a 3D model:
the orthophoto on the surface model (DSM), buildings and trees, an elevation-coloured DSM view, vertical
exaggeration ×1/×2/×4, height / elevation / distance measurements. The same scene gives **drone footage**:
on the Drone surveys page (`3D footage`) and in the viewer, the flight is shown from the drone camera
(oblique gimbal), a chase camera or nadir, live during a flight or as a replay. Signal cards and the portal's
3D / DSM products link to the viewer.

Also: parcel map with layers and search (cadastral number, farm, coordinates), parcel card, farms with the
declared-vs-observed check, and the public geoservices portal (fresh data issued at once, otherwise a flight task).

## Run

```bash
npm install
npm run dev        # http://localhost:5190
```

Demo accounts (one password for all): `admin123`

| Account | Role |
|---|---|
| inspector@agro-land.demo | Land control inspector |
| water@agro-land.demo | Water management specialist |
| manager@agro-land.demo | Manager |
| operator@agro-land.demo | Drone operator (flies; cannot confirm signs) |

The public portal opens without sign-in at `/portal`.

**Demo mode** (top bar, ~2 min) plays the storyboard on live screens: principle → scenario 1 → 2 → 3 → U-Maps.
The caption shows the step (n / 6) and a live "Now:" line: take-off, flight progress and frames, landing,
each processing step, the AI result, the specialist decision and the hand-over.
The reset button (↺) restores the seed data.

UI languages: Russian (default), Uzbek (Latin), English. The switcher is also on the login and portal pages.

## What is real and what is simulated

- **Territory**: synthetic. Massif "Navbahor", Gulistan district, Syrdarya region: ~254 parcels (fields and homestead
  plots), 14 farms, canals, a collector, a village. Cadastral numbers start with the region code `00`, which never
  exists. Farm names are fictional. No personal data.
- **Imagery**: procedural. Two satellite epochs (June 2025 / June 2026, ~2 m/px, softened) and drone orthophotos of
  survey areas (~0.2 m/px with plant rows, bales, roof sheets) are rendered in the browser from the same scene.
  The base map outside the massif is OpenFreeMap / OpenStreetMap.
- **AI**: simulated. The change model on the satellite pair and the model on the orthophoto return fixed,
  deterministic outputs. "Confidence" is the demo model's output, not an accuracy figure. Two signals are
  deliberately not confirmed by the drone (harvested wheat, straw storage), so the specialist's review matters.
- **Wording**: AI shows *signs* and *potential* changes; a specialist confirms; the system never states the legal
  fact of a violation (storyboard section 11).
- **Drone**: DJI Matrice 4E, RGB + RTK + photogrammetry only (no thermal, no multispectral). Flights are simulated
  with accelerated time; altitude, overlaps and speed are planning inputs of the demo.
- **U-Maps**: the hand-over is a mock. The MVP records what would be published; it does not call U-Maps.
- **3D**: the surface model is computed from the same synthetic scene (regional slope, canal beds and
  embankments, the 2026 breach, building and tree heights); it simulates the photogrammetric product.
  The drone model is drawn 4x larger in the chase view so it reads on screen.
- **Backend**: none. A client-side store (`src/store/app.ts`, persisted in localStorage) plays the API.

## Structure

```
src/
  data/       world.ts (territory + planted changes and signals), types.ts, accounts.ts
  render/     scene.ts (procedural renderer), imagery.ts (satellite epochs, orthophotos, thumbnails)
  store/      app.ts (signals, missions, portal requests, events, U-Maps exports)
  sim/        plan.ts (grid / corridor flight plans), MissionRunner.tsx (drives the active flight)
  three/      terrain.ts (synthetic DTM / DSM), SiteScene.tsx (3D model, measurements, drone, cameras)
  map/        TerritoryMap.tsx (MapLibre: imagery, parcels, canals, signals, live drone)
  pages/      Overview, MapPage, ChangeControl, Signals (+ signal card), Missions, Viewer3D, Irrigation, Farms, Portal, Reports
  demo/       demo mode script and captions
  i18n/       ru.ts (source), uz.ts, en.ts
```

## Tests and build

```bash
npm test           # vitest: territory and terrain invariants, workflow (sign → flight → decision → hand-over), portal
npm run typecheck
npm run build      # static site in dist/
```

## Deploy

`dist/` is a static single-page app: any static host works (Cloudflare Pages, Netlify, GitHub Pages, nginx).
Configure the SPA fallback (all paths → `index.html`).
