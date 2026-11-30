/**
 * Image products built from the procedural scene, cached per session:
 * satellite epochs of the whole territory, drone orthophotos of survey areas, and thumbnails.
 * Without a 2D canvas (tests) every function resolves to null and the UI shows placeholders.
 */
import { WORLD, type Rect } from "@/lib/geo";
import { getWorld } from "@/data/world";
import type { Epoch } from "@/data/types";
import { drawScene } from "./scene";

export const WORLD_RECT: Rect = { x0: 0, y0: 0, x1: WORLD.w, y1: WORLD.h };
const SAT_MPP = 2;

export interface Raster {
  canvas: HTMLCanvasElement;
  url: string;
  rect: Rect;
  mpp: number;
}

function canvasOf(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  try {
    return c.getContext("2d") ? c : null;
  } catch {
    return null; // jsdom without the canvas package
  }
}

function noiseTile(): HTMLCanvasElement | null {
  const c = canvasOf(192, 192);
  const ctx = c?.getContext("2d");
  if (!c || !ctx) return null;
  const img = ctx.createImageData(192, 192);
  let s = 12345;
  for (let i = 0; i < img.data.length; i += 4) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const v = 128 + ((s >> 16) % 70) - 35;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function grain(c: HTMLCanvasElement, alpha: number) {
  const ctx = c.getContext("2d")!;
  const tile = noiseTile();
  if (!tile) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = "overlay";
  ctx.fillStyle = ctx.createPattern(tile, "repeat")!;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.restore();
}

async function toUrl(c: HTMLCanvasElement): Promise<string> {
  return new Promise((resolve) => c.toBlob((b) => resolve(b ? URL.createObjectURL(b) : c.toDataURL("image/jpeg", 0.9)), "image/jpeg", 0.9));
}

const sat = new Map<Epoch, Promise<Raster | null>>();
export function satellite(epoch: Epoch): Promise<Raster | null> {
  if (!sat.has(epoch)) sat.set(epoch, renderSatellite(epoch));
  return sat.get(epoch)!;
}

async function renderSatellite(epoch: Epoch): Promise<Raster | null> {
  const w = WORLD.w / SAT_MPP;
  const h = WORLD.h / SAT_MPP;
  const sharp = canvasOf(w, h);
  const out = canvasOf(w, h);
  if (!sharp || !out) return null;
  await idle();
  drawScene(sharp.getContext("2d")!, getWorld(), { epoch, rect: WORLD_RECT, mpp: SAT_MPP });
  const ctx = out.getContext("2d")!;
  // Satellite look: slight blur, lower saturation, haze; the two epochs differ in light a little.
  ctx.filter = epoch === 2025 ? "blur(0.7px) saturate(0.8) contrast(1.04) brightness(1.02)" : "blur(0.6px) saturate(0.86) contrast(1.06)";
  ctx.drawImage(sharp, 0, 0);
  ctx.filter = "none";
  ctx.fillStyle = epoch === 2025 ? "rgba(214,214,205,0.07)" : "rgba(200,212,220,0.05)";
  ctx.fillRect(0, 0, w, h);
  grain(out, 0.18);
  return { canvas: out, url: await toUrl(out), rect: WORLD_RECT, mpp: SAT_MPP };
}

const orthos = new Map<string, Promise<Raster | null>>();
const rectKey = (r: Rect) => [r.x0, r.y0, r.x1, r.y1].map((v) => Math.round(v)).join(",");

/** Drone orthophoto of a survey area (always the current, 2026, ground state). */
export function orthophoto(rect: Rect): Promise<Raster | null> {
  const key = rectKey(rect);
  if (!orthos.has(key)) orthos.set(key, renderOrtho(rect));
  return orthos.get(key)!;
}

async function renderOrtho(rect: Rect): Promise<Raster | null> {
  const span = Math.max(rect.x1 - rect.x0, rect.y1 - rect.y0);
  const mpp = Math.max(0.18, span / 2400);
  const c = canvasOf((rect.x1 - rect.x0) / mpp, (rect.y1 - rect.y0) / mpp);
  if (!c) return null;
  await idle();
  drawScene(c.getContext("2d")!, getWorld(), { epoch: 2026, rect, mpp });
  grain(c, 0.1);
  return { canvas: c, url: await toUrl(c), rect, mpp };
}

/** A thumbnail of `rect` from a raster (satellite epoch or orthophoto), as a data URL. */
export function crop(r: Raster, rect: Rect, px = 360): string | null {
  const aspect = (rect.x1 - rect.x0) / (rect.y1 - rect.y0);
  const w = aspect >= 1 ? px : px * aspect;
  const h = aspect >= 1 ? px / aspect : px;
  const c = canvasOf(w, h);
  if (!c) return null;
  const sx = (rect.x0 - r.rect.x0) / r.mpp;
  const sy = (r.rect.y1 - rect.y1) / r.mpp;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(r.canvas, sx, sy, (rect.x1 - rect.x0) / r.mpp, (rect.y1 - rect.y0) / r.mpp, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.88);
}

const idle = () => new Promise<void>((r) => setTimeout(r, 0));
