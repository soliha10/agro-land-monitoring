/**
 * The demo territory uses a local metric frame: x east, y north, metres from the south-west corner.
 * It sits in Gulistan district, Syrdarya region (the storyboard's demo region); all objects are synthetic.
 */
export const ORIGIN = { lng: 68.742, lat: 40.402 };
export const WORLD = { w: 3200, h: 2400 };

const M_PER_DEG_LAT = 110_574;
const M_PER_DEG_LNG = 111_320 * Math.cos((ORIGIN.lat * Math.PI) / 180);

export type XY = [number, number];
export type LngLat = [number, number];
export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export const toLngLat = ([x, y]: XY): LngLat => [ORIGIN.lng + x / M_PER_DEG_LNG, ORIGIN.lat + y / M_PER_DEG_LAT];
export const toXY = ([lng, lat]: LngLat): XY => [(lng - ORIGIN.lng) * M_PER_DEG_LNG, (lat - ORIGIN.lat) * M_PER_DEG_LAT];

/** Image corners for a MapLibre image source: top-left, top-right, bottom-right, bottom-left. */
export function rectCorners(r: Rect): [LngLat, LngLat, LngLat, LngLat] {
  return [toLngLat([r.x0, r.y1]), toLngLat([r.x1, r.y1]), toLngLat([r.x1, r.y0]), toLngLat([r.x0, r.y0])];
}

export const rectPoly = (r: Rect): XY[] => [
  [r.x0, r.y0],
  [r.x1, r.y0],
  [r.x1, r.y1],
  [r.x0, r.y1],
];

export function polyArea(poly: XY[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}

export function polyBounds(poly: XY[]): Rect {
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

export const centroid = (poly: XY[]): XY => {
  const b = polyBounds(poly);
  return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
};

export function pointInPoly([x, y]: XY, poly: XY[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export const expand = (r: Rect, m: number): Rect => ({ x0: r.x0 - m, y0: r.y0 - m, x1: r.x1 + m, y1: r.y1 + m });
export const intersects = (a: Rect, b: Rect) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

export function circlePoly([cx, cy]: XY, r: number, n = 20): XY[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8] as XY;
  });
}

export function polylineLength(line: XY[]): number {
  let s = 0;
  for (let i = 1; i < line.length; i++) s += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
  return s;
}

/** Point at distance `d` along a polyline, with the segment heading (radians). */
export function along(line: XY[], d: number): { p: XY; heading: number } {
  let rest = d;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1];
    const [bx, by] = line[i];
    const seg = Math.hypot(bx - ax, by - ay);
    if (rest <= seg || i === line.length - 1) {
      const t = seg === 0 ? 0 : Math.min(1, rest / seg);
      return { p: [ax + (bx - ax) * t, ay + (by - ay) * t], heading: Math.atan2(by - ay, bx - ax) };
    }
    rest -= seg;
  }
  return { p: line[0], heading: 0 };
}

/** y of a polyline that is monotonic in x (canals and roads running east-west). */
export function yAt(line: XY[], x: number): number {
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1];
    const [bx, by] = line[i];
    if (x <= bx || i === line.length - 1) return ay + ((by - ay) * (x - ax)) / (bx - ax || 1);
  }
  return line[0][1];
}

export const fmtCoord = ([lng, lat]: LngLat) => `${lat.toFixed(5)}° N, ${lng.toFixed(5)}° E`;
export const ha = (m2: number) => m2 / 10_000;
