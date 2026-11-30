/**
 * Flight planning for the DJI Matrice 4E (simulated): area grids for parcels and corridors for canals.
 * Numbers are planning inputs of the demo (altitude, overlaps, speed), not measured performance.
 */
import { polylineLength, type Rect, type XY } from "@/lib/geo";

export const DRONE = { model: "DJI Matrice 4E", sensor: "RGB · RTK" };
export const PARAMS = { altitude: 100, frontOverlap: 80, sideOverlap: 70, speed: 12 };
/** Ground footprint of one frame at the planned altitude (approximate, metres). */
const FOOT_W = 140;
const FOOT_H = 105;
export const FOOTPRINT = { w: FOOT_W, h: FOOT_H };

export function gridPath(r: Rect): XY[] {
  const spacing = FOOT_W * (1 - PARAMS.sideOverlap / 100);
  const pts: XY[] = [];
  const horizontal = r.x1 - r.x0 >= r.y1 - r.y0;
  if (horizontal) {
    let i = 0;
    for (let y = r.y0 + spacing / 2; y <= r.y1 - spacing / 4 || i === 0; y += spacing, i++) {
      const row: XY[] = [[r.x0 - 20, y], [r.x1 + 20, y]];
      pts.push(...(i % 2 ? row.reverse() : row));
    }
  } else {
    let i = 0;
    for (let x = r.x0 + spacing / 2; x <= r.x1 - spacing / 4 || i === 0; x += spacing, i++) {
      const col: XY[] = [[x, r.y0 - 20], [x, r.y1 + 20]];
      pts.push(...(i % 2 ? col.reverse() : col));
    }
  }
  return pts;
}

/** Two passes along a canal, offset to each bank. */
export function corridorPath(line: XY[]): XY[] {
  const off = (pts: XY[], d: number): XY[] =>
    pts.map(([x, y], i) => {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [x - ((b[1] - a[1]) / len) * d, y + ((b[0] - a[0]) / len) * d];
    });
  return [...off(line, 18), ...off([...line].reverse(), 18)];
}

/** Launch point of the mobile crew: the nearest road edge south of the area. */
export function launchPoint(r: Rect): XY {
  return [r.x0 - 25, r.y0 - 25];
}

export function fullPath(r: Rect, corridor?: XY[]): XY[] {
  const home = launchPoint(r);
  const work = corridor ? corridorPath(corridor) : gridPath(r);
  return [home, ...work, home];
}

export function missionStats(path: XY[]) {
  const length = polylineLength(path);
  const flightS = length / PARAMS.speed;
  const photos = Math.round(length / (FOOT_H * (1 - PARAMS.frontOverlap / 100)));
  return { lengthKm: length / 1000, flightMin: flightS / 60, photos };
}

/** The simulation runs faster than real time so a demo flight takes ~20 seconds. */
export function simSpeed(path: XY[]) {
  const real = polylineLength(path) / PARAMS.speed;
  return Math.max(4, Math.round(real / 20));
}
