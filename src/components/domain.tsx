import { Building2, CircleOff, Droplets, Fence, Shovel, Sprout, Waves, Wrench } from "lucide-react";
import { useEffect, useState } from "react";
import type { Epoch, SignalStatus, SignalType } from "@/data/types";
import { useT, type TKey } from "@/i18n";
import type { Rect } from "@/lib/geo";
import { crop, orthophoto, satellite, type Raster } from "@/render/imagery";
import type { Actor, MissionStatus } from "@/store/app";
import { Badge, type Tone } from "./ui";

export const STATUS_TONE: Record<SignalStatus, Tone> = {
  NEW: "ai",
  SURVEY_PLANNED: "info",
  SURVEYED: "warning",
  CONFIRMED: "danger",
  REJECTED: "neutral",
  SENT: "ok",
};
export const STATUS_COLOR: Record<SignalStatus, string> = {
  NEW: "#ff9f43",
  SURVEY_PLANNED: "#38bdf8",
  SURVEYED: "#f59e0b",
  CONFIRMED: "#ef4444",
  REJECTED: "#8b98ad",
  SENT: "#34d399",
};
export const SIGNAL_STATUSES: SignalStatus[] = ["NEW", "SURVEY_PLANNED", "SURVEYED", "CONFIRMED", "REJECTED", "SENT"];
export const SIGNAL_TYPES: SignalType[] = ["UNUSED_LAND", "NEW_STRUCTURE", "BOUNDARY_ENCROACHMENT", "LAND_USE_CHANGE", "CANAL_DAMAGE", "CANAL_BLOCKAGE", "WATERLOGGING", "WATER_OFFTAKE"];

export function StatusBadge({ status }: { status: SignalStatus }) {
  const t = useT();
  return <Badge tone={STATUS_TONE[status]}>{t(`status.${status}` as TKey)}</Badge>;
}

const ICONS: Record<SignalType, typeof Sprout> = {
  UNUSED_LAND: CircleOff,
  NEW_STRUCTURE: Building2,
  BOUNDARY_ENCROACHMENT: Fence,
  LAND_USE_CHANGE: Sprout,
  CANAL_DAMAGE: Wrench,
  CANAL_BLOCKAGE: Shovel,
  WATERLOGGING: Waves,
  WATER_OFFTAKE: Droplets,
};
export function SignalIcon({ type, className }: { type: SignalType; className?: string }) {
  const I = ICONS[type];
  return <I className={className ?? "size-4"} />;
}

export function useActor() {
  const t = useT();
  return (a: Actor) => (a === "ai-sat" ? t("actor.aiSat") : a === "ai-drone" ? t("actor.aiDrone") : a === "system" ? t("actor.system") : a);
}

export function MissionStatusBadge({ status }: { status: MissionStatus }) {
  const t = useT();
  const tone: Tone = status === "PUBLISHED" ? "ok" : status === "PLANNED" ? "neutral" : status === "PROCESSING" ? "ai" : "info";
  return <Badge tone={tone}>{t(`mstatus.${status}` as TKey)}</Badge>;
}

export type Source = Epoch | { ortho: Rect };

export function useRaster(src: Source | null): Raster | null {
  const [r, setR] = useState<Raster | null>(null);
  const key = src === null ? "" : typeof src === "number" ? String(src) : JSON.stringify(src.ortho);
  useEffect(() => {
    let alive = true;
    setR(null);
    if (src === null) return;
    (typeof src === "number" ? satellite(src) : orthophoto(src.ortho)).then((v) => alive && setR(v));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return r;
}

export function useCrop(src: Source | null, rect: Rect | null, px = 360): string | null {
  const r = useRaster(src);
  const [url, setUrl] = useState<string | null>(null);
  const key = rect ? [rect.x0, rect.y0, rect.x1, rect.y1].join(",") : "";
  useEffect(() => {
    if (!r || !rect) return setUrl(null);
    // An orthophoto covers only its survey area: keep the thumbnail inside it.
    const c = typeof src === "number" ? rect : { x0: Math.max(rect.x0, r.rect.x0), y0: Math.max(rect.y0, r.rect.y0), x1: Math.min(rect.x1, r.rect.x1), y1: Math.min(rect.y1, r.rect.y1) };
    setUrl(c.x1 > c.x0 && c.y1 > c.y0 ? crop(r, c, px) : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r, key, px]);
  return url;
}
