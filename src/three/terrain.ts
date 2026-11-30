/**
 * Synthetic photogrammetric products of the demo territory:
 * - DTM: bare ground (gentle regional slope, canal beds and embankments, road beds);
 * - DSM: DTM plus buildings, trees and crop canopy.
 * Heights are metres above sea level; the massif sits at ~270 m like the Gulistan plain.
 * In 2026 the main canal embankment is broken at the scenario 3 breach.
 */
import type { Cover, Epoch, World } from "@/data/types";
import { getWorld } from "@/data/world";
import { pointInPoly, type Rect, type XY } from "@/lib/geo";

export const BASE_ELEVATION = 268;

function distToLine([x, y]: XY, line: XY[]): number {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1];
    const [bx, by] = line[i];
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2));
    best = Math.min(best, Math.hypot(x - (ax + dx * t), y - (ay + dy * t)));
  }
  return best;
}

const smooth = (e0: number, e1: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** Bare-ground elevation (DTM) at a local point. */
export function groundAt(p: XY, epoch: Epoch = 2026, world: World = getWorld()): number {
  const [x, y] = p;
  // Regional slope to the north-west (towards the Syr Darya) plus low ripples.
  let h = BASE_ELEVATION + 3.2 - (y / 2400) * 2.4 - (x / 3200) * 1.2;
  h += 0.25 * Math.sin(x / 140) * Math.cos(y / 170) + 0.15 * Math.sin((x + y) / 63);

  for (const c of world.canals) {
    const d = distToLine(p, c.line);
    const half = c.width / 2;
    if (d > half + 16) continue;
    if (c.lined) {
      h += d < half ? -1.2 : 0.35 * (1 - smooth(half, half + 3, d));
      continue;
    }
    // Earth channel: bed below ground, embankments ~1.4 m on both sides.
    const bank = 1.4 * (1 - smooth(half + 3, half + 11, d)) * smooth(half - 1, half + 2, d);
    let bankH = bank;
    if (epoch === 2026 && c.id === "K-1") {
      for (const ch of world.changes) if (ch.kind === "breach") {
        const g = Math.hypot(x - ch.at[0], (y - ch.at[1]) * 0.8);
        bankH *= smooth(5, 14, g); // the gap in the embankment
      }
    }
    h += bankH - (d < half ? 2.2 * (1 - (d / half) ** 2) + 0.3 : 0);
  }
  for (const r of world.roads) {
    const d = distToLine(p, r.line);
    if (d < r.width / 2 + 2) h += 0.3 * (1 - smooth(r.width / 2, r.width / 2 + 2, d));
  }
  return h;
}

const CANOPY: Partial<Record<Cover, number>> = {
  cotton: 0.45,
  wheat: 0.85,
  wheat_stubble: 0.15,
  vegetables: 0.35,
  orchard_young: 0.2,
  fallow: 0.1,
};

/** Surface elevation (DSM): ground plus the crop canopy (buildings and trees are separate meshes). */
export function surfaceAt(p: XY, epoch: Epoch = 2026, world: World = getWorld()): number {
  const g = groundAt(p, epoch, world);
  for (const parcel of world.parcels) {
    const r = parcel.rect;
    if (p[0] < r.x0 || p[0] > r.x1 || p[1] < r.y0 || p[1] > r.y1) continue;
    if (!pointInPoly(p, parcel.poly)) continue;
    return g + (CANOPY[parcel.cover[epoch]] ?? 0);
  }
  return g;
}

export interface HeightGrid {
  rect: Rect;
  nx: number;
  ny: number;
  /** Row-major from the north-west corner: heights[j * nx + i]. */
  heights: Float32Array;
  min: number;
  max: number;
}

export function heightGrid(rect: Rect, maxSegments = 220, kind: "dtm" | "dsm" = "dtm", epoch: Epoch = 2026): HeightGrid {
  const w = rect.x1 - rect.x0;
  const h = rect.y1 - rect.y0;
  const step = Math.max(w, h) / maxSegments;
  const nx = Math.max(2, Math.round(w / step) + 1);
  const ny = Math.max(2, Math.round(h / step) + 1);
  const heights = new Float32Array(nx * ny);
  const world = getWorld();
  let min = Infinity;
  let max = -Infinity;
  for (let j = 0; j < ny; j++) {
    const y = rect.y1 - (j / (ny - 1)) * h;
    for (let i = 0; i < nx; i++) {
      const x = rect.x0 + (i / (nx - 1)) * w;
      const v = kind === "dtm" ? groundAt([x, y], epoch, world) : surfaceAt([x, y], epoch, world);
      heights[j * nx + i] = v;
      min = Math.min(min, v);
      max = Math.max(max, v);
    }
  }
  return { rect, nx, ny, heights, min, max };
}
