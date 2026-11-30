/**
 * Procedural imagery of the demo territory. One renderer serves both products:
 * - "sat": the whole territory at ~2 m/px, softened like a satellite scene;
 * - "ortho": a drone orthophoto of a survey area at ~0.2 m/px with plant rows, bales, roof sheets.
 * Drawing happens in metres (x east, y north); the canvas transform flips y.
 */
import { intersects, type Rect, type XY } from "@/lib/geo";
import { rngFor } from "@/lib/rng";
import type { Building, Canal, Cover, Epoch, Parcel, World } from "@/data/types";

export interface RenderOpts {
  epoch: Epoch;
  rect: Rect;
  mpp: number;
}

type Ctx = CanvasRenderingContext2D;
const SUN: XY = [-0.62, 0.55]; // shadow direction per metre of height (sun in the south-east)

export function drawScene(ctx: Ctx, world: World, o: RenderOpts) {
  const s = 1 / o.mpp;
  const ortho = o.mpp <= 0.6;
  const view = o.rect;
  ctx.setTransform(s, 0, 0, -s, -view.x0 * s, view.y1 * s);
  ctx.fillStyle = o.epoch === 2025 ? "#b9a888" : "#b5a689";
  ctx.fillRect(view.x0, view.y0, view.x1 - view.x0, view.y1 - view.y0);
  grassVerges(ctx, world, view, ortho);

  for (const p of world.parcels) if (intersects(p.rect, view)) drawParcel(ctx, p, p.cover[o.epoch], o.epoch, ortho);

  if (o.epoch === 2026) for (const c of world.changes) {
    if (c.kind === "gravel") {
      ctx.fillStyle = "#b9b1a2";
      ctx.fillRect(c.rect.x0, c.rect.y0, c.rect.x1 - c.rect.x0, c.rect.y1 - c.rect.y0);
      if (ortho) speckle(ctx, c.rect, rngFor("gravel"), 0.9, ["#a59d8e", "#cbc4b6"], 0.25);
    } else if (c.kind === "flood") {
      blob(ctx, c.poly, "#7b7459", 6);
      blob(ctx, c.poly, "#5f7672", 0);
    } else if (c.kind === "fence") {
      ctx.fillStyle = "#a39a80";
      fillPoly(ctx, c.poly);
    }
  }

  for (const c of world.canals) drawCanal(ctx, world, c, o.epoch, ortho);
  for (const r of world.roads) {
    ctx.strokeStyle = r.surface === "asphalt" ? "#5d5f60" : r.surface === "gravel" ? "#a89f8f" : "#a08d6e";
    ctx.lineWidth = r.width;
    ctx.lineCap = "butt";
    strokeLine(ctx, r.line);
    if (r.surface === "asphalt" && ortho) {
      ctx.strokeStyle = "rgba(230,230,220,0.7)";
      ctx.lineWidth = 0.15;
      ctx.setLineDash([3, 6]);
      strokeLine(ctx, r.line);
      ctx.setLineDash([]);
    }
  }

  if (o.epoch === 2026) for (const c of world.changes) {
    if (c.kind === "fence") {
      ctx.strokeStyle = "#e4dfd2";
      ctx.lineWidth = ortho ? 0.25 : 0.8;
      strokePoly(ctx, c.poly);
    } else if (c.kind === "straw") {
      shadowRect(ctx, c.rect, 2.5);
      ctx.fillStyle = "#dcc579";
      ctx.fillRect(c.rect.x0, c.rect.y0, c.rect.x1 - c.rect.x0, c.rect.y1 - c.rect.y0);
      if (ortho) stripes(ctx, c.rect, false, 1.2, "rgba(150,120,50,0.35)", 0.3);
    } else if (c.kind === "bales") {
      bales(ctx, c.rect, ortho);
    } else if (c.kind === "pump") {
      ctx.strokeStyle = "#2b2b2b";
      ctx.lineWidth = ortho ? 0.35 : 0.9;
      strokeLine(ctx, c.pipe);
      ctx.fillStyle = "#2f63b8";
      ctx.fillRect(c.at[0] - 1.2, c.at[1] - 0.9, 2.4, 1.8);
    }
  }

  const trees = world.trees.filter((t) => t.p[0] > view.x0 - 6 && t.p[0] < view.x1 + 6 && t.p[1] > view.y0 - 6 && t.p[1] < view.y1 + 6);
  ctx.fillStyle = "rgba(40,38,30,0.45)";
  for (const t of trees) circle(ctx, [t.p[0] + SUN[0] * 5, t.p[1] + SUN[1] * 5], t.r * 0.95);
  for (const t of trees) {
    ctx.fillStyle = "#35602f";
    circle(ctx, t.p, t.r);
    if (ortho) {
      ctx.fillStyle = "rgba(120,170,90,0.35)";
      circle(ctx, [t.p[0] + t.r * 0.25, t.p[1] - t.r * 0.25], t.r * 0.55);
    }
  }

  const bs = world.buildings.filter((b) => (b.since <= o.epoch) && intersects(b.rect, view));
  for (const b of bs) shadowRect(ctx, b.rect, b.height);
  for (const b of bs) drawBuilding(ctx, b, ortho);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

// --- covers --------------------------------------------------------------------------------------

function drawParcel(ctx: Ctx, p: Parcel, cover: Cover, epoch: Epoch, ortho: boolean) {
  const r = p.rect;
  const rng = rngFor(`${p.id}:${cover}`);
  const tone = (rng() - 0.5) * 0.12;
  ctx.save();
  ctx.beginPath();
  ctx.rect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0);
  ctx.clip();
  const v = p.rowsVertical;
  switch (cover) {
    case "cotton":
      ctx.fillStyle = shade("#8a8a5e", tone);
      fill(ctx, r);
      stripes(ctx, r, v, ortho ? 0.9 : 3, shade("#4f8f43", tone), ortho ? 0.42 : 1.7);
      if (ortho) speckle(ctx, r, rng, 0.25, ["rgba(70,130,60,0.6)"], 0.18);
      break;
    case "wheat":
      ctx.fillStyle = shade("#cfb256", tone);
      fill(ctx, r);
      stripes(ctx, r, v, ortho ? 0.2 : 2, shade("#bf9f45", tone), ortho ? 0.06 : 0.5);
      stripes(ctx, r, v, 18, "rgba(150,120,60,0.55)", ortho ? 0.35 : 0.9); // tramlines
      break;
    case "wheat_stubble":
      ctx.fillStyle = shade("#d1c18f", tone);
      fill(ctx, r);
      stripes(ctx, r, v, 6, "rgba(176,152,98,0.7)", ortho ? 2.2 : 2.6); // combine swaths
      if (ortho) stripes(ctx, r, v, 0.2, "rgba(190,170,120,0.5)", 0.05);
      break;
    case "orchard":
      ctx.fillStyle = shade("#8d8a5c", tone);
      fill(ctx, r);
      grid(r, v ? 4 : 6, v ? 6 : 4, (x, y) => {
        ctx.fillStyle = "rgba(40,38,30,0.4)";
        circle(ctx, [x + SUN[0] * 2.4, y + SUN[1] * 2.4], 1.8);
        ctx.fillStyle = shade("#2f6233", tone);
        circle(ctx, [x, y], 1.9);
      });
      break;
    case "orchard_young":
      ctx.fillStyle = shade("#a89676", tone);
      fill(ctx, r);
      stripes(ctx, r, v, 4, "rgba(120,104,78,0.55)", ortho ? 0.12 : 0.6); // drip lines
      grid(r, 4, 4, (x, y) => {
        ctx.fillStyle = "#5f8f3d";
        circle(ctx, [x, y], ortho ? 0.45 : 0.9);
      });
      break;
    case "vegetables": {
      ctx.fillStyle = shade("#8f8a63", tone);
      fill(ctx, r);
      const colors = ["#5fa552", "#7cb562", "#4c8a45", "#a59a6a", "#6aa05a"];
      let a = v ? r.x0 : r.y0;
      const end = v ? r.x1 : r.y1;
      while (a < end) {
        const w = 8 + rng() * 10;
        ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
        if (v) ctx.fillRect(a, r.y0, w - 1, r.y1 - r.y0);
        else ctx.fillRect(r.x0, a, r.x1 - r.x0, w - 1);
        a += w;
      }
      if (ortho) stripes(ctx, r, v, 0.6, "rgba(60,90,40,0.45)", 0.2);
      break;
    }
    case "fallow":
      ctx.fillStyle = shade("#a8936e", tone);
      fill(ctx, r);
      mottle(ctx, r, rng, ortho);
      break;
    case "homestead":
      ctx.fillStyle = shade("#a29a7d", tone);
      fill(ctx, r);
      // kitchen garden at the back of the plot
      ctx.fillStyle = rng() < 0.5 ? "#6f9d55" : "#7d9a5a";
      ctx.fillRect(r.x0 + 3, r.y0 + 3, r.x1 - r.x0 - 6, (r.y1 - r.y0) * 0.45);
      if (ortho) stripes(ctx, { x0: r.x0 + 3, y0: r.y0 + 3, x1: r.x1 - 3, y1: r.y0 + (r.y1 - r.y0) * 0.45 }, true, 0.7, "rgba(70,100,45,0.5)", 0.25);
      break;
  }
  if (cover !== "homestead") variation(ctx, r, rng, v);
  if (epoch === 2025 && cover !== "homestead") {
    ctx.fillStyle = "rgba(255,210,150,0.04)";
    fill(ctx, r);
  }
  ctx.restore();
  // field boundary ditch
  ctx.strokeStyle = cover === "homestead" ? "rgba(210,200,180,0.8)" : "rgba(95,105,70,0.55)";
  ctx.lineWidth = ortho ? (cover === "homestead" ? 0.2 : 0.8) : 1.2;
  ctx.strokeRect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0);
}

/** Low-frequency tone patches and the furrow-irrigation gradient (wetter at the head of the rows). */
function variation(ctx: Ctx, r: Rect, rng: () => number, vertical: boolean) {
  const w = r.x1 - r.x0;
  const h = r.y1 - r.y0;
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = rng() < 0.5 ? "rgba(40,50,20,0.035)" : "rgba(255,240,200,0.035)";
    ctx.beginPath();
    ctx.ellipse(r.x0 + rng() * w, r.y0 + rng() * h, 20 + rng() * 70, 15 + rng() * 50, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const g = vertical ? ctx.createLinearGradient(0, r.y1, 0, r.y0) : ctx.createLinearGradient(r.x0, 0, r.x1, 0);
  g.addColorStop(0, "rgba(30,40,25,0.12)");
  g.addColorStop(0.5, "rgba(30,40,25,0)");
  ctx.fillStyle = g;
  ctx.fillRect(r.x0, r.y0, w, h);
}

function mottle(ctx: Ctx, r: Rect, rng: () => number, ortho: boolean) {
  const area = (r.x1 - r.x0) * (r.y1 - r.y0);
  const n = Math.min(14000, Math.floor(area * (ortho ? 0.06 : 0.006)));
  const colors = ["rgba(110,120,70,0.75)", "rgba(130,125,80,0.7)", "rgba(150,130,95,0.6)", "rgba(95,110,60,0.7)"];
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = colors[i % colors.length];
    circle(ctx, [r.x0 + rng() * (r.x1 - r.x0), r.y0 + rng() * (r.y1 - r.y0)], ortho ? 0.4 + rng() * 1.1 : 2 + rng() * 5);
  }
}

function bales(ctx: Ctx, r: Rect, ortho: boolean) {
  for (let x = r.x0 + 12; x < r.x1 - 6; x += 24) {
    for (let y = r.y0 + 10; y < r.y1 - 6; y += 30) {
      const j = ((x * 7 + y * 13) % 11) - 5;
      const p: XY = [x + j, y + j * 0.6];
      ctx.fillStyle = "rgba(60,50,30,0.45)";
      circle(ctx, [p[0] + SUN[0] * 1.2, p[1] + SUN[1] * 1.2], 0.8);
      ctx.fillStyle = "#e3c86e";
      circle(ctx, p, ortho ? 0.75 : 1.1);
    }
  }
}

// --- linear objects ------------------------------------------------------------------------------

function drawCanal(ctx: Ctx, world: World, c: Canal, epoch: Epoch, ortho: boolean) {
  ctx.lineCap = "butt";
  ctx.lineJoin = "round";
  ctx.strokeStyle = c.kind === "collector" ? "#7f7a5e" : "#8f8166";
  ctx.lineWidth = c.width + (c.lined ? 4 : 14);
  strokeLine(ctx, c.line);
  if (c.lined) {
    ctx.strokeStyle = "#bdbab2";
    ctx.lineWidth = c.width + 1.4;
    strokeLine(ctx, c.line);
  }
  ctx.strokeStyle = c.kind === "collector" ? "#46584a" : c.lined ? "#4f6f72" : "#4d6a66";
  ctx.lineWidth = c.width;
  strokeLine(ctx, c.line);
  if (ortho && !c.lined) {
    ctx.strokeStyle = "rgba(120,150,140,0.25)";
    ctx.lineWidth = c.width * 0.4;
    strokeLine(ctx, c.line);
  }
  if (c.kind === "collector") {
    // reeds along the collector banks
    const rng = rngFor(c.id + ":reeds");
    for (let x = 0; x < 3200; x += ortho ? 1.5 : 5) {
      const y = lineY(c.line, x) + (rng() < 0.5 ? -1 : 1) * (c.width / 2 + rng() * 2);
      ctx.fillStyle = rng() < 0.5 ? "#5d7a3e" : "#6e8a46";
      circle(ctx, [x, y], ortho ? 0.6 + rng() * 0.8 : 1.6);
    }
  }
  if (epoch !== 2026) return;
  for (const ch of world.changes) {
    if (ch.kind === "reeds" && ch.canalId === c.id) {
      const rng = rngFor("reeds:" + c.id);
      const x = c.line[0][0];
      for (let y = ch.from; y < ch.to; y += ortho ? 0.35 : 1.5) {
        ctx.fillStyle = rng() < 0.5 ? "#6b8b3f" : "#7f9a4a";
        circle(ctx, [x + (rng() - 0.5) * c.width, y], ortho ? 0.45 + rng() * 0.5 : 1.4);
      }
      ctx.fillStyle = "rgba(125,110,80,0.6)"; // silt
      ctx.fillRect(x - c.width / 2, ch.from + 20, c.width, 30);
    }
    if (ch.kind === "breach" && c.id === "K-1") {
      blob(ctx, ch.spill, "#6d6450", 10); // wet soil fan
      const [cx, cy] = ch.at;
      blob(ctx, ch.spill.map(([x, y]) => [cx + (x - cx) * 0.55, cy + (y - cy) * 0.6] as XY), "#5b6d67", 3); // standing water
      if (ortho) speckle(ctx, { x0: cx - 40, x1: cx + 40, y0: cy - 95, y1: cy }, rngFor("spill"), 0.3, ["rgba(70,85,75,0.5)", "rgba(120,105,80,0.5)"], 0.6);
      ctx.fillStyle = "#5a706c";
      ctx.fillRect(ch.at[0] - 6, ch.at[1] - 2, 12, 9); // the gap in the embankment
      if (ortho) speckle(ctx, { x0: ch.at[0] - 20, x1: ch.at[0] + 20, y0: ch.at[1] - 8, y1: ch.at[1] + 6 }, rngFor("breach"), 0.5, ["#8a7b5f", "#6d6148"], 0.5);
    }
  }
}

function lineY(line: XY[], x: number) {
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1];
    const [bx, by] = line[i];
    if (x <= bx || i === line.length - 1) return ay + ((by - ay) * (x - ax)) / (bx - ax || 1);
  }
  return line[0][1];
}

function grassVerges(ctx: Ctx, world: World, view: Rect, ortho: boolean) {
  ctx.strokeStyle = "#9c9a6c";
  ctx.lineCap = "butt";
  for (const c of world.canals) {
    ctx.lineWidth = c.width + (c.lined ? 14 : 40);
    strokeLine(ctx, c.line);
  }
  if (ortho) speckle(ctx, view, rngFor("verge"), 0.08, ["rgba(110,125,70,0.35)"], 0.6);
}

// --- buildings -----------------------------------------------------------------------------------

function drawBuilding(ctx: Ctx, b: Building, ortho: boolean) {
  const r = b.rect;
  const w = r.x1 - r.x0;
  const h = r.y1 - r.y0;
  ctx.fillStyle = b.kind === "greenhouse" ? "rgba(232,236,230,0.85)" : b.roof;
  ctx.fillRect(r.x0, r.y0, w, h);
  if (!ortho) return;
  const alongX = w >= h;
  ctx.strokeStyle = "rgba(0,0,0,0.18)";
  ctx.lineWidth = 0.08;
  stripes(ctx, r, alongX ? false : true, b.kind === "warehouse" ? 0.5 : 0.35, "rgba(0,0,0,0.14)", 0.07);
  // ridge and the lit roof slope
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  if (alongX) ctx.fillRect(r.x0, (r.y0 + r.y1) / 2, w, h / 2);
  else ctx.fillRect((r.x0 + r.x1) / 2, r.y0, w / 2, h);
  ctx.strokeStyle = "rgba(40,30,25,0.5)";
  ctx.lineWidth = 0.15;
  if (alongX) strokeLine(ctx, [[r.x0, (r.y0 + r.y1) / 2], [r.x1, (r.y0 + r.y1) / 2]]);
  else strokeLine(ctx, [[(r.x0 + r.x1) / 2, r.y0], [(r.x0 + r.x1) / 2, r.y1]]);
  if (b.kind === "warehouse") {
    // a truck at the gate
    ctx.fillStyle = "rgba(30,30,30,0.4)";
    ctx.fillRect(r.x1 + 3 + SUN[0], r.y0 - 9 + SUN[1], 2.5, 8);
    ctx.fillStyle = "#e9ecef";
    ctx.fillRect(r.x1 + 3, r.y0 - 9, 2.5, 8);
    ctx.fillStyle = "#2f63b8";
    ctx.fillRect(r.x1 + 3, r.y0 - 9, 2.5, 2);
  }
}

function shadowRect(ctx: Ctx, r: Rect, height: number) {
  ctx.fillStyle = "rgba(35,32,26,0.42)";
  ctx.beginPath();
  const dx = SUN[0] * height;
  const dy = SUN[1] * height;
  ctx.moveTo(r.x0, r.y0);
  ctx.lineTo(r.x0 + dx, r.y0 + dy);
  ctx.lineTo(r.x0 + dx, r.y1 + dy);
  ctx.lineTo(r.x1 + dx, r.y1 + dy);
  ctx.lineTo(r.x1, r.y1);
  ctx.lineTo(r.x1, r.y0);
  ctx.closePath();
  ctx.fill();
}

// --- primitives ----------------------------------------------------------------------------------

const fill = (ctx: Ctx, r: Rect) => ctx.fillRect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0);

function stripes(ctx: Ctx, r: Rect, vertical: boolean, step: number, color: string, width: number) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  if (vertical) for (let x = r.x0 + step / 2; x < r.x1; x += step) {
    ctx.moveTo(x, r.y0);
    ctx.lineTo(x, r.y1);
  }
  else for (let y = r.y0 + step / 2; y < r.y1; y += step) {
    ctx.moveTo(r.x0, y);
    ctx.lineTo(r.x1, y);
  }
  ctx.stroke();
}

function grid(r: Rect, sx: number, sy: number, f: (x: number, y: number) => void) {
  for (let x = r.x0 + sx / 2; x < r.x1; x += sx) for (let y = r.y0 + sy / 2; y < r.y1; y += sy) f(x, y);
}

function speckle(ctx: Ctx, r: Rect, rng: () => number, density: number, colors: string[], size: number) {
  const n = Math.min(20000, Math.floor((r.x1 - r.x0) * (r.y1 - r.y0) * density));
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(r.x0 + rng() * (r.x1 - r.x0), r.y0 + rng() * (r.y1 - r.y0), size, size);
  }
}

function circle(ctx: Ctx, [x, y]: XY, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function strokeLine(ctx: Ctx, line: XY[]) {
  ctx.beginPath();
  line.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

function fillPoly(ctx: Ctx, poly: XY[]) {
  ctx.beginPath();
  poly.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

function strokePoly(ctx: Ctx, poly: XY[]) {
  ctx.beginPath();
  poly.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.stroke();
}

/** Irregular wet patch: the polygon, optionally grown by `grow` metres with a soft edge. */
function blob(ctx: Ctx, poly: XY[], color: string, grow: number) {
  ctx.fillStyle = color;
  fillPoly(ctx, poly);
  if (grow > 0) {
    ctx.strokeStyle = color;
    ctx.lineWidth = grow;
    ctx.lineJoin = "round";
    strokePoly(ctx, poly);
  }
}

function shade(hex: string, t: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * (1 + t))));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
