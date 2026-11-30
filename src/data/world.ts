/**
 * Synthetic demo territory: massif "Navbahor", Gulistan district, Syrdarya region (ДЕМО).
 * Everything is procedural and deterministic: ~75 farm fields, ~150 homestead plots, canals, roads,
 * a village, and the ground-truth changes between the June 2025 and June 2026 satellite epochs.
 * No real parcels, owners or cadastral records are used.
 */
import { centroid, circlePoly, expand, ha, polyArea, polyBounds, rectPoly, yAt, type Rect, type XY } from "@/lib/geo";
import { mulberry32, pick, weighted } from "@/lib/rng";
import type { Building, Canal, Change, Cover, Farm, Parcel, Road, SignalSeed, Tree, World } from "./types";

const K1: XY[] = [
  [0, 1470],
  [700, 1495],
  [1400, 1480],
  [2100, 1455],
  [2800, 1490],
  [3200, 1510],
];
const D1: XY[] = [
  [0, 150],
  [1600, 135],
  [3200, 160],
];
const R1: XY[] = [
  [0, 1205],
  [3200, 1225],
];

function canals(): Canal[] {
  const k2: XY[] = [
    [1810, yAt(K1, 1810)],
    [1810, 160],
  ];
  const k3: XY[] = [
    [2720, yAt(K1, 2720)],
    [2720, 2400],
  ];
  const mk = (c: Omit<Canal, "lengthKm">): Canal => {
    let s = 0;
    for (let i = 1; i < c.line.length; i++) s += Math.hypot(c.line[i][0] - c.line[i - 1][0], c.line[i][1] - c.line[i - 1][1]);
    return { ...c, lengthKm: s / 1000 };
  };
  return [
    mk({ id: "K-1", kind: "main", width: 16, lined: false, line: K1, name: { ru: "Магистральный канал «Навбахор»", uz: "«Navbahor» magistral kanali", en: "Navbahor main canal" } }),
    mk({ id: "K-2", kind: "distributor", width: 5, lined: true, line: k2, name: { ru: "Распределитель Р-2", uz: "R-2 taqsimlagich", en: "Distributor R-2" } }),
    mk({ id: "K-3", kind: "distributor", width: 4, lined: true, line: k3, name: { ru: "Распределитель Р-3", uz: "R-3 taqsimlagich", en: "Distributor R-3" } }),
    mk({ id: "D-1", kind: "collector", width: 9, lined: false, line: D1, name: { ru: "Коллектор К-1 (дренаж)", uz: "K-1 kollektori (zovur)", en: "Collector C-1 (drainage)" } }),
  ];
}

function roads(): Road[] {
  const list: Road[] = [
    { id: "R-1", line: R1, width: 9, surface: "asphalt" },
    { id: "R-2", line: [[960, 0], [960, 2400]], width: 7, surface: "gravel" },
    { id: "R-3", line: [[2380, 160], [2380, 1212]], width: 5, surface: "dirt" },
    { id: "R-4", line: [[480, 1530], [480, 2400]], width: 6, surface: "gravel" },
  ];
  villageStreets().forEach((y, i) => list.push({ id: `S-${i + 1}`, line: [[0, y], [955, y]], width: 6, surface: "gravel" }));
  return list;
}

/** Village streets (east-west); two plot rows sit between neighbouring streets. */
const villageStreets = () => [1600, 1770, 1940, 2110, 2280];

const FARM_NAMES = [
  "Bahor Agro", "Oltin Boshoq", "Yangi Hayot", "Do'stlik", "Mehnat Nuri", "Sirdaryo Zamini", "Obod Dala",
  "Ziyo Agro", "Barakali Yer", "Paxtakor-2", "Bog'bon", "Ishonch", "Kamalak", "Mustahkam",
];

const CROPS_2025: readonly (readonly [Cover, number])[] = [
  ["cotton", 42],
  ["wheat", 34],
  ["vegetables", 12],
  ["orchard", 12],
];

function rotate(c: Cover, rng: () => number): Cover {
  if (c === "orchard") return "orchard";
  if (c === "cotton") return rng() < 0.6 ? "cotton" : "wheat";
  if (c === "wheat") return rng() < 0.55 ? "cotton" : "wheat";
  return rng() < 0.7 ? "vegetables" : "cotton";
}

/** Recursive split of a block into rectangular fields of roughly `target` m². */
function split(r: Rect, rng: () => number, target: number, out: Rect[]) {
  const w = r.x1 - r.x0;
  const h = r.y1 - r.y0;
  if (w * h <= target * 1.4 || (w < 260 && h < 260)) {
    out.push(r);
    return;
  }
  const gap = 4; // field boundary with an irrigation ditch
  const t = 0.38 + rng() * 0.24;
  if (w >= h) {
    const x = r.x0 + w * t;
    split({ ...r, x1: x - gap / 2 }, rng, target, out);
    split({ ...r, x0: x + gap / 2 }, rng, target, out);
  } else {
    const y = r.y0 + h * t;
    split({ ...r, y1: y - gap / 2 }, rng, target, out);
    split({ ...r, y0: y + gap / 2 }, rng, target, out);
  }
}

function minOn(line: XY[], x0: number, x1: number) {
  let m = Infinity;
  for (let x = x0; x <= x1; x += 20) m = Math.min(m, yAt(line, x));
  return m;
}
function maxOn(line: XY[], x0: number, x1: number) {
  let m = -Infinity;
  for (let x = x0; x <= x1; x += 20) m = Math.max(m, yAt(line, x));
  return m;
}

interface Block {
  id: string;
  rect: Rect;
  canalId: string;
}

function blocks(): Block[] {
  const south = { y0: 178, y1: 1192 };
  const mid = (x0: number, x1: number) => ({ y0: 1236, y1: minOn(K1, x0, x1) - 24 });
  const north = (x0: number, x1: number) => ({ y0: maxOn(K1, x0, x1) + 26, y1: 2392 });
  return [
    { id: "A", rect: { x0: 8, x1: 948, ...south }, canalId: "D-1" },
    { id: "B", rect: { x0: 972, x1: 1800, ...south }, canalId: "K-2" },
    { id: "C", rect: { x0: 1820, x1: 2370, ...south }, canalId: "K-2" },
    { id: "D", rect: { x0: 2390, x1: 3192, ...south }, canalId: "K-1" },
    { id: "E", rect: { x0: 8, x1: 948, ...mid(8, 948) }, canalId: "K-1" },
    { id: "F", rect: { x0: 972, x1: 1800, ...mid(972, 1800) }, canalId: "K-1" },
    { id: "G", rect: { x0: 1820, x1: 3192, ...mid(1820, 3192) }, canalId: "K-1" },
    { id: "H", rect: { x0: 972, x1: 2710, ...north(972, 2710) }, canalId: "K-1" },
    { id: "J", rect: { x0: 2730, x1: 3192, ...north(2730, 3192) }, canalId: "K-3" },
  ];
}

function cadastral(block: string, n: number) {
  // Clearly synthetic format: region code "00" never exists in real records.
  const b = "ABCDEFGHJV".indexOf(block) + 1;
  return `00:06:${String(b).padStart(2, "0")}:01:${String(n).padStart(4, "0")}`;
}

function nearestField(parcels: Parcel[], p: XY, used: Set<string>, pred: (q: Parcel) => boolean = () => true) {
  let best: Parcel | null = null;
  let bd = Infinity;
  for (const q of parcels) {
    if (q.category === "homestead" || used.has(q.id) || !pred(q)) continue;
    const c = centroid(q.poly);
    const d = Math.hypot(c[0] - p[0], c[1] - p[1]);
    if (d < bd) {
      bd = d;
      best = q;
    }
  }
  if (!best) throw new Error("no field near " + p.join(","));
  used.add(best.id);
  return best;
}

let cached: World | null = null;
export function getWorld(): World {
  if (!cached) cached = generateWorld();
  return cached;
}

export function generateWorld(): World {
  const rng = mulberry32(2026);
  const parcels: Parcel[] = [];
  const buildings: Building[] = [];
  const trees: Tree[] = [];
  const changes: Change[] = [];
  const canalList = canals();

  // --- farm fields ---------------------------------------------------------------------------
  let n = 1;
  for (const b of blocks()) {
    const rects: Rect[] = [];
    split(b.rect, rng, 85_000, rects);
    for (const r of rects) {
      const poly = rectPoly(r);
      const c25 = weighted(rng, CROPS_2025);
      const c26 = rotate(c25, rng);
      parcels.push({
        id: `P-${String(n).padStart(3, "0")}`,
        cadastral: cadastral(b.id, n),
        poly,
        rect: r,
        areaHa: ha(polyArea(poly)),
        category: c25 === "orchard" ? "orchard" : "arable",
        farmId: null,
        household: null,
        declared: c26,
        cover: { 2025: c25, 2026: c26 },
        rowsVertical: r.y1 - r.y0 > r.x1 - r.x0,
        canalId: b.canalId,
        block: b.id,
      });
      n++;
    }
  }

  // --- farms: consecutive fields of a block belong to one farm ---------------------------------
  const farms: Farm[] = [];
  const byBlock = new Map<string, Parcel[]>();
  for (const p of parcels) byBlock.set(p.block, [...(byBlock.get(p.block) ?? []), p]);
  let fi = 0;
  for (const list of byBlock.values()) {
    list.sort((a, b) => a.rect.x0 - b.rect.x0 || a.rect.y0 - b.rect.y0);
    const parts = list.length > 9 ? 3 : list.length > 4 ? 2 : 1;
    const size = Math.ceil(list.length / parts);
    for (let k = 0; k < parts; k++) {
      const chunk = list.slice(k * size, (k + 1) * size);
      if (!chunk.length) continue;
      const id = `F-${String(fi + 1).padStart(2, "0")}`;
      const name = FARM_NAMES[fi % FARM_NAMES.length];
      chunk.forEach((p) => (p.farmId = id));
      farms.push({ id, name, parcelIds: chunk.map((p) => p.id), areaHa: chunk.reduce((s, p) => s + p.areaHa, 0) });
      fi++;
    }
  }

  // --- village: homestead plots along the streets -----------------------------------------------
  let hh = 1;
  const roofs = ["#9b4a3c", "#a85a44", "#7d8790", "#6a7f96", "#4f7d6a", "#b8b2a6", "#8a4b3b"];
  const streets = villageStreets();
  const rows: [number, number, number][] = []; // y0, y1, street y
  for (const s of streets) {
    rows.push([s - 80, s - 4, s]); // south of the street, the house faces north to it
    rows.push([s + 4, s + 80, s]);
  }
  const vy0 = maxOn(K1, 0, 950) + 24;
  for (const [y0, y1, sy] of rows) {
    if (y0 < vy0 || y1 > 2396) continue;
    for (const [xa, xb] of [
      [6, 476],
      [484, 948],
    ]) {
      let x = xa;
      while (x < xb - 30) {
        const w = 42 + Math.floor(rng() * 16);
        const x1 = Math.min(x + w, xb);
        const r: Rect = { x0: x + 1, y0, x1: x1 - 1, y1 };
        const poly = rectPoly(r);
        const id = `P-${String(n).padStart(3, "0")}`;
        parcels.push({
          id,
          cadastral: cadastral("V", n),
          poly,
          rect: r,
          areaHa: ha(polyArea(poly)),
          category: "homestead",
          farmId: null,
          household: hh,
          declared: "homestead",
          cover: { 2025: "homestead", 2026: "homestead" },
          rowsVertical: true,
          canalId: "K-1",
          block: "V",
        });
        // House at the street side, an outbuilding at the back, yard trees.
        const front = sy > y0 ? y1 : y0;
        const dir = sy > y0 ? -1 : 1;
        const hw = 10 + rng() * 5;
        const hd = 9 + rng() * 4;
        const hx = r.x0 + 3 + rng() * (r.x1 - r.x0 - hw - 6);
        const hy0 = dir < 0 ? front - 2 - hd : front + 2;
        buildings.push({ id: `B-${id}`, rect: { x0: hx, x1: hx + hw, y0: hy0, y1: hy0 + hd }, roof: pick(rng, roofs), height: 4, since: 2025, kind: "house" });
        if (rng() < 0.6) {
          const ow = 5 + rng() * 4;
          const oy = dir < 0 ? r.y0 + 6 : r.y1 - 12;
          const ox = r.x0 + 4 + rng() * (r.x1 - r.x0 - ow - 8);
          buildings.push({ id: `O-${id}`, rect: { x0: ox, x1: ox + ow, y0: oy, y1: oy + 6 }, roof: rng() < 0.3 ? "#d9dcd6" : pick(rng, roofs), height: 2.5, since: 2025, kind: rng() < 0.25 ? "greenhouse" : "shed" });
        }
        const nt = 2 + Math.floor(rng() * 5);
        for (let t = 0; t < nt; t++) trees.push({ p: [r.x0 + 4 + rng() * (r.x1 - r.x0 - 8), r.y0 + 4 + rng() * (r.y1 - r.y0 - 8)], r: 2.2 + rng() * 2.4 });
        hh++;
        n++;
        x = x1;
      }
    }
  }

  // --- tree belts along the main canal and the main road ---------------------------------------
  for (let x = 4; x < 3200; x += 6 + rng() * 3) {
    trees.push({ p: [x, yAt(K1, x) + 17 + rng() * 2], r: 2.4 + rng() * 1.4 });
    if (rng() < 0.55) trees.push({ p: [x, yAt(K1, x) - 17 - rng() * 2], r: 2 + rng() * 1.2 });
    if (x > 980 && rng() < 0.35) trees.push({ p: [x, yAt(R1, x) + 9 + rng() * 2], r: 2 + rng() * 1.3 });
  }

  // --- farm yards: a few sheds along the main road ---------------------------------------------
  for (const x of [1210, 2050, 2960]) {
    const y = yAt(R1, x) - 30;
    buildings.push({ id: `Y-${x}`, rect: { x0: x, x1: x + 28, y0: y - 14, y1: y }, roof: "#8d9399", height: 6, since: 2025, kind: "shed" });
  }

  const world: World = {
    parcels,
    farms,
    canals: canalList,
    roads: roads(),
    buildings,
    trees,
    changes,
    signals: [],
    epochs: {
      2025: { date: "2025-06-09", source: { ru: "Спутниковый снимок (синтетический)", uz: "Sun'iy yo'ldosh surati (sintetik)", en: "Satellite image (synthetic)" } },
      2026: { date: "2026-06-11", source: { ru: "Спутниковый снимок (синтетический)", uz: "Sun'iy yo'ldosh surati (sintetik)", en: "Satellite image (synthetic)" } },
    },
  };
  world.signals = plantSignals(world);
  return world;
}

/**
 * Plant the ground-truth changes and the AI signals of the three storyboard scenarios.
 * Includes two signals the drone survey does not confirm (harvested wheat, straw storage), so the
 * specialist's review step is meaningful.
 */
function plantSignals(world: World): SignalSeed[] {
  const { parcels, buildings, changes } = world;
  const used = new Set<string>();
  const sig: SignalSeed[] = [];
  const surveyOf = (p: Parcel) => expand(p.rect, 30);
  const L = (ru: string, uz: string, en: string) => ({ ru, uz, en });

  // Scenario 1: potentially unused farmland -------------------------------------------------------
  const s101 = nearestField(parcels, [2090, 700], used, (p) => p.areaHa > 6);
  s101.cover = { 2025: "cotton", 2026: "fallow" };
  s101.declared = "cotton";
  sig.push({
    id: "SIG-101", code: "SIG-101", type: "UNUSED_LAND", scenario: 1, parcelId: s101.id, canalId: null,
    contour: s101.poly, at: centroid(s101.poly), satConfidence: 0.86, detectedAt: "2026-06-12T09:40:00Z",
    drone: { visible: true, confidence: 0.91, finding: L(
      "Посевы отсутствуют, поверхность заросла сорной растительностью, следов обработки почвы не выявлено.",
      "Ekin yo'q, yuza begona o'tlar bilan qoplangan, tuproqqa ishlov berish izlari aniqlanmadi.",
      "No crop, the surface is overgrown with weeds, no signs of tillage were found.") },
    initial: "NEW", surveyRect: surveyOf(s101),
  });

  const s102 = nearestField(parcels, [1300, 420], used, (p) => p.areaHa > 5);
  s102.cover = { 2025: "wheat", 2026: "wheat_stubble" };
  s102.declared = "wheat";
  changes.push({ kind: "bales", rect: s102.rect });
  sig.push({
    id: "SIG-102", code: "SIG-102", type: "UNUSED_LAND", scenario: 1, parcelId: s102.id, canalId: null,
    contour: s102.poly, at: centroid(s102.poly), satConfidence: 0.63, detectedAt: "2026-06-12T09:40:00Z",
    drone: { visible: false, confidence: 0.88, finding: L(
      "Стерня после уборки зерновых и тюки соломы: признак неиспользования не подтверждается.",
      "Don ekinlari yig'ib olingandan keyingi ang'iz va somon toylari: foydalanilmaslik belgisi tasdiqlanmaydi.",
      "Stubble after the grain harvest and straw bales: the unused-land sign is not confirmed.") },
    initial: "NEW", surveyRect: surveyOf(s102),
  });

  const s103 = nearestField(parcels, [2950, 1950], used, (p) => p.block === "J");
  s103.cover = { 2025: "vegetables", 2026: "fallow" };
  s103.declared = "vegetables";
  sig.push({
    id: "SIG-103", code: "SIG-103", type: "UNUSED_LAND", scenario: 1, parcelId: s103.id, canalId: null,
    contour: s103.poly, at: centroid(s103.poly), satConfidence: 0.79, detectedAt: "2026-06-12T09:40:00Z",
    drone: { visible: true, confidence: 0.84, finding: L(
      "Участок не обработан, посевы овощных культур отсутствуют.",
      "Uchastkaga ishlov berilmagan, sabzavot ekinlari yo'q.",
      "The plot is not cultivated, no vegetable crops.") },
    initial: "SENT", surveyRect: surveyOf(s103),
  });

  // Scenario 2: new objects and land-use changes -------------------------------------------------
  const s201 = nearestField(parcels, [1450, 1330], used, (p) => p.block === "F");
  const wr: Rect = { x0: s201.rect.x0 + 18, x1: s201.rect.x0 + 18 + 38, y0: s201.rect.y1 - 18 - 20, y1: s201.rect.y1 - 18 };
  buildings.push({ id: "NEW-201", rect: wr, roof: "#c9ced3", height: 7, since: 2026, kind: "warehouse" });
  changes.push({ kind: "gravel", rect: { x0: wr.x0 - 6, x1: wr.x1 + 14, y0: wr.y0 - 16, y1: wr.y1 + 4 } });
  sig.push({
    id: "SIG-201", code: "SIG-201", type: "NEW_STRUCTURE", scenario: 2, parcelId: s201.id, canalId: null,
    contour: rectPoly(expand(wr, 4)), at: [(wr.x0 + wr.x1) / 2, (wr.y0 + wr.y1) / 2], satConfidence: 0.92, detectedAt: "2026-06-12T09:40:00Z",
    drone: { visible: true, confidence: 0.95, finding: L(
      "Строение площадью ~760 м² и подъездная площадка; на снимке 2025 года объект отсутствует.",
      "Maydoni ~760 m² bo'lgan inshoot va kirish maydonchasi; 2025 yilgi suratda obyekt yo'q.",
      "A building of ~760 m² with an access pad; the object is absent from the 2025 image.") },
    initial: "NEW", surveyRect: expand({ x0: wr.x0, x1: wr.x1, y0: wr.y0, y1: wr.y1 }, 90),
  });

  // Encroachment: a homestead fence and a shed pushed into the neighbouring field (block H, west edge).
  const s202 = nearestField(parcels, [1060, 1900], used, (p) => p.block === "H" && p.rect.x0 < 1000);
  const er: Rect = { x0: s202.rect.x0, x1: s202.rect.x0 + 26, y0: 1880, y1: 1905 };
  changes.push({ kind: "fence", poly: rectPoly(er) });
  buildings.push({ id: "NEW-202", rect: { x0: er.x0 + 6, x1: er.x0 + 18, y0: er.y0 + 8, y1: er.y0 + 17 }, roof: "#9b4a3c", height: 3, since: 2026, kind: "shed" });
  sig.push({
    id: "SIG-202", code: "SIG-202", type: "BOUNDARY_ENCROACHMENT", scenario: 2, parcelId: s202.id, canalId: null,
    contour: rectPoly(expand(er, 3)), at: [(er.x0 + er.x1) / 2, (er.y0 + er.y1) / 2], satConfidence: 0.81, detectedAt: "2026-06-12T09:40:00Z",
    drone: { visible: true, confidence: 0.89, finding: L(
      "Ограждение и хозяйственная постройка за границей приусадебного участка, ~0,06 га.",
      "Tomorqa chegarasidan tashqarida to'siq va xo'jalik inshooti, ~0,06 ga.",
      "A fence and an outbuilding beyond the homestead boundary, ~0.06 ha.") },
    initial: "SURVEYED", surveyRect: expand(er, 90),
  });

  const s203 = nearestField(parcels, [2200, 2000], used, (p) => p.block === "H" && p.cover[2025] !== "orchard");
  s203.cover = { 2025: "cotton", 2026: "orchard_young" };
  s203.declared = "cotton";
  sig.push({
    id: "SIG-203", code: "SIG-203", type: "LAND_USE_CHANGE", scenario: 2, parcelId: s203.id, canalId: null,
    contour: s203.poly, at: centroid(s203.poly), satConfidence: 0.71, detectedAt: "2026-06-12T09:40:00Z",
    drone: { visible: true, confidence: 0.86, finding: L(
      "Молодой сад: ряды саженцев с шагом ~4 м; в учётных данных хозяйства заявлен хлопчатник.",
      "Yosh bog': ~4 m oraliqdagi ko'chat qatorlari; xo'jalik hisobida g'o'za ko'rsatilgan.",
      "Young orchard: sapling rows ~4 m apart; the farm record declares cotton.") },
    initial: "NEW", surveyRect: surveyOf(s203),
  });

  const s204 = nearestField(parcels, [2700, 620], used, (p) => p.block === "D");
  const sr: Rect = { x0: s204.rect.x1 - 70, x1: s204.rect.x1 - 30, y0: s204.rect.y0 + 30, y1: s204.rect.y0 + 52 };
  changes.push({ kind: "straw", rect: sr });
  sig.push({
    id: "SIG-204", code: "SIG-204", type: "NEW_STRUCTURE", scenario: 2, parcelId: s204.id, canalId: null,
    contour: rectPoly(expand(sr, 4)), at: [(sr.x0 + sr.x1) / 2, (sr.y0 + sr.y1) / 2], satConfidence: 0.57, detectedAt: "2026-06-12T09:40:00Z",
    drone: { visible: false, confidence: 0.9, finding: L(
      "Временное складирование соломы; капитальных строений нет.",
      "Somonni vaqtincha saqlash joyi; kapital inshootlar yo'q.",
      "Temporary straw storage; no permanent structures.") },
    initial: "REJECTED", surveyRect: expand(sr, 90),
  });

  // Scenario 3: irrigation infrastructure --------------------------------------------------------
  const bx = 1650;
  const by = yAt(K1, bx) - 12;
  // Overflow fan spreading south (downslope) from the breach, with an irregular edge.
  const fan = mulberry32(301);
  const spill: XY[] = [];
  for (let i = 0; i <= 16; i++) {
    const a = Math.PI * (1.08 + (i / 16) * 0.84); // from west-south-west to east-south-east
    const edge = i === 0 || i === 16 ? 0.2 : 0.82 + 0.22 * Math.sin(i * 0.8) + 0.12 * fan();
    const r = 62 * edge;
    spill.push([bx + Math.cos(a) * r * 1.1, by + Math.sin(a) * r]);
  }
  spill.push([bx + 8, by + 2], [bx - 8, by + 2]);
  changes.push({ kind: "breach", at: [bx, by], spill });
  sig.push({
    id: "SIG-301", code: "SIG-301", type: "CANAL_DAMAGE", scenario: 3, parcelId: null, canalId: "K-1",
    contour: spill, at: [bx, by - 30], satConfidence: 0.84, detectedAt: "2026-06-12T09:40:00Z",
    drone: { visible: true, confidence: 0.9, finding: L(
      "Видимое повреждение дамбы канала на участке ~12 м, следы перелива воды на прилегающую территорию.",
      "Kanal dambasining ~12 m qismida ko'rinadigan shikastlanish, suv yondosh hududga toshgan izlari.",
      "Visible damage to the canal embankment over ~12 m, traces of overflow onto the adjacent land.") },
    initial: "NEW", surveyRect: { x0: 1100, x1: 2100, y0: 1380, y1: 1560 },
    surveyCorridor: [[1100, yAt(K1, 1100)], [1400, yAt(K1, 1400)], [1800, yAt(K1, 1800)], [2100, yAt(K1, 2100)]],
  });

  changes.push({ kind: "reeds", canalId: "K-2", from: 560, to: 650 });
  sig.push({
    id: "SIG-302", code: "SIG-302", type: "CANAL_BLOCKAGE", scenario: 3, parcelId: null, canalId: "K-2",
    contour: rectPoly({ x0: 1800, x1: 1820, y0: 560, y1: 650 }), at: [1810, 605], satConfidence: 0.74, detectedAt: "2026-06-12T09:40:00Z",
    drone: { visible: true, confidence: 0.82, finding: L(
      "Зарастание русла камышом и заиление на участке ~90 м; рекомендуется проверка на месте.",
      "~90 m qismida o'zan qamish bilan qoplangan va loyqa bosgan; joyida tekshirish tavsiya etiladi.",
      "The channel is overgrown with reeds and silted over ~90 m; an on-site check is recommended.") },
    initial: "SURVEY_PLANNED", surveyRect: { x0: 1700, x1: 1920, y0: 300, y1: 1000 },
    surveyCorridor: [[1810, 1000], [1810, 300]],
  });

  const fl = circlePoly([2900, 240], 55, 16).map(([x, y], i) => [x + (i % 3) * 6, y + (i % 2) * 5] as XY);
  changes.push({ kind: "flood", poly: fl });
  sig.push({
    id: "SIG-303", code: "SIG-303", type: "WATERLOGGING", scenario: 3, parcelId: null, canalId: "D-1",
    contour: fl, at: [2900, 240], satConfidence: 0.8, detectedAt: "2026-06-12T09:40:00Z",
    drone: { visible: true, confidence: 0.83, finding: L(
      "Подтопление прилегающей к коллектору территории, ~0,8 га.",
      "Kollektorga yondosh hududning suv bosishi, ~0,8 ga.",
      "Waterlogging of the land next to the collector, ~0.8 ha.") },
    initial: "CONFIRMED", surveyRect: expand(polyBounds(fl), 80),
  });

  const px = 2450;
  const py = yAt(K1, px) + 13;
  changes.push({ kind: "pump", at: [px, py], pipe: [[px, py + 2], [px + 2, py + 30], [px + 30, py + 44]] });
  sig.push({
    id: "SIG-304", code: "SIG-304", type: "WATER_OFFTAKE", scenario: 3, parcelId: null, canalId: "K-1",
    contour: circlePoly([px + 10, py + 20], 30, 14), at: [px, py + 12], satConfidence: 0.66, detectedAt: "2026-06-12T09:40:00Z",
    drone: { visible: true, confidence: 0.78, finding: L(
      "На берегу канала установлен насос с трубопроводом в сторону участка; требуется сверка с разрешениями на водопользование.",
      "Kanal qirg'og'ida uchastka tomon quvurli nasos o'rnatilgan; suvdan foydalanish ruxsatnomalari bilan solishtirish kerak.",
      "A pump with a pipeline towards a plot stands on the canal bank; check against the water-use permits.") },
    initial: "NEW", surveyRect: expand({ x0: px - 10, x1: px + 40, y0: py - 20, y1: py + 50 }, 80),
  });

  return sig;
}

export const COVER_COLOR: Record<Cover, string> = {
  cotton: "#4f9a4a",
  wheat: "#d2b24c",
  wheat_stubble: "#c9b27a",
  orchard: "#2f6b3a",
  orchard_young: "#8f8a5c",
  vegetables: "#6fb35a",
  fallow: "#a08a66",
  homestead: "#8b8f7a",
};
