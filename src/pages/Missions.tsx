/**
 * Drone surveys (DJI Matrice 4E, simulated): mission list, live flight on the map with the nadir camera
 * view, photogrammetric processing steps and the published result.
 */
import { CheckCircle2, Circle, Loader2, Map as MapIcon, Play, Radio } from "lucide-react";
import { useEffect, useRef } from "react";
import { Segmented } from "@/components/ui";
import { useDroneFeed } from "@/sim/pose";
import { SiteScene, type CameraMode } from "@/three/SiteScene";
import { useNavigate, useSearchParams } from "react-router-dom";
import { MissionStatusBadge, SignalIcon, StatusBadge, useCrop, useRaster } from "@/components/domain";
import { Badge, Button, Card, Field, Img } from "@/components/ui";
import { getWorld } from "@/data/world";
import { useFormat, useL, useT, type TKey } from "@/i18n";
import { cn } from "@/lib/cn";
import { expand } from "@/lib/geo";
import { TerritoryMap } from "@/map/TerritoryMap";
import { dronePose } from "@/sim/MissionRunner";
import { DRONE, FOOTPRINT, PARAMS } from "@/sim/plan";
import { activeMission, PREFLIGHT_S, PROC_STEPS, PROCESSING_S, useApp, type Mission } from "@/store/app";

export function Missions() {
  const t = useT();
  const f = useFormat();
  const [params, setParams] = useSearchParams();
  const all = useApp((s) => s.missions);
  const active = activeMission(all);
  // Live and planned tasks first, then the newest results.
  const rank = (m: Mission) => (m.status === "PUBLISHED" ? 2 : m.status === "PLANNED" ? 1 : 0);
  const missions = [...all].sort((a, b) => rank(a) - rank(b) || Date.parse(b.finishedAt ?? b.createdAt) - Date.parse(a.finishedAt ?? a.createdAt));
  const id = params.get("id") ?? active?.id ?? missions[0]?.id;
  const m = missions.find((x) => x.id === id);

  return (
    <div className="flex h-full">
      <aside className="flex w-80 shrink-0 flex-col border-r border-border bg-surface">
        <div className="border-b border-border p-4">
          <h1 className="text-lg font-semibold">{t("missions.title")}</h1>
          <p className="mt-1 text-xs text-muted">{t("missions.subtitle", { model: DRONE.model })}</p>
        </div>
        <ul className="flex-1 overflow-y-auto">
          {missions.map((x) => (
            <li key={x.id}>
              <button onClick={() => setParams({ id: x.id })} className={cn("w-full border-b border-border/60 px-4 py-3 text-left hover:bg-surface-2", x.id === id && "bg-surface-2")}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-semibold">{x.code}</span>
                  <MissionStatusBadge status={x.status} />
                </div>
                <div className="mt-0.5 text-xs text-muted">
                  {t(`purpose.${x.purpose}` as TKey)} · {f.dateTime(x.finishedAt ?? x.startedAt ?? x.createdAt)}
                </div>
              </button>
            </li>
          ))}
        </ul>
      </aside>
      {m ? <MissionView m={m} busy={!!active && active.id !== m.id} /> : <div className="p-6 text-muted">{t("missions.empty")}</div>}
    </div>
  );
}

function MissionView({ m, busy }: { m: Mission; busy: boolean }) {
  const t = useT();
  const f = useFormat();
  const l = useL();
  const nav = useNavigate();
  const w = getWorld();
  const start = useApp((s) => s.startMission);
  const signals = useApp((s) => s.signals);
  const request = useApp((s) => s.requests.find((r) => r.id === m.requestId));
  const live = ["PREFLIGHT", "FLYING", "LANDING"].includes(m.status);
  const procIdx = m.status === "PROCESSING" ? Math.min(PROC_STEPS.length - 1, Math.floor((m.phaseT / PROCESSING_S) * PROC_STEPS.length)) : m.status === "PUBLISHED" ? PROC_STEPS.length : -1;
  const thumb = useCrop(m.status === "PUBLISHED" ? { ortho: m.rect } : null, m.rect, 520);
  const [params, setParams] = useSearchParams();
  const view = params.get("view") === "3d" ? "3d" : "map";
  const cam = (params.get("cam") as CameraMode | null) ?? "onboard";
  const setParam = (k: string, v: string) => setParams((p) => (p.set("id", m.id), p.set(k, v), p), { replace: true });
  const feed = useDroneFeed(view === "3d" ? m : undefined);

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-3 border-b border-border px-5 py-3">
        <span className="font-mono text-lg font-semibold">{m.code}</span>
        <MissionStatusBadge status={m.status} />
        <Badge>{t(`purpose.${m.purpose}` as TKey)}</Badge>
        {request && <Badge tone="info">{request.code}</Badge>}
        <div className="flex-1" />
        <Segmented
          value={view}
          onChange={(v) => setParam("view", v)}
          options={[
            { value: "map", label: t("missions.viewMap") },
            { value: "3d", label: t("missions.view3d") },
          ]}
        />
        {m.status === "PLANNED" && (
          <Button variant="primary" disabled={busy} onClick={() => start(m.id)} title={busy ? t("missions.busy") : undefined}>
            <Play className="size-4" />
            {t("missions.start")}
          </Button>
        )}
        {m.status === "PUBLISHED" && (
          <Button onClick={() => nav(`/map?parcel=${w.parcels.find((p) => p.rect.x0 >= m.rect.x0 && p.rect.x1 <= m.rect.x1 && p.rect.y0 >= m.rect.y0 && p.rect.y1 <= m.rect.y1)?.id ?? ""}`)}>
            <MapIcon className="size-4" />
            {t("missions.onMap")}
          </Button>
        )}
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 xl:grid-cols-[1fr_360px]">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="relative h-[560px] overflow-hidden rounded-lg border border-border">
            {view === "3d" ? (
              <>
                <SiteScene rect={expand(m.rect, 120)} camera={cam} drone={feed} highlight={m.signalIds.length === 1 ? w.signals.find((s) => s.id === m.signalIds[0])?.contour : null} />
                <div className="absolute right-3 top-3">
                  <Segmented<CameraMode>
                    value={cam}
                    onChange={(v) => setParam("cam", v)}
                    className="shadow-lg"
                    options={[
                      { value: "onboard", label: t("v3.cam.onboard") },
                      { value: "chase", label: t("v3.cam.chase") },
                      { value: "nadir", label: t("v3.cam.nadir") },
                      { value: "orbit", label: t("v3.cam.orbit") },
                    ]}
                  />
                </div>
                <div className="pointer-events-none absolute bottom-3 left-3 rounded bg-black/60 px-2 py-1 font-mono text-[10px] text-white">
                  {m.status === "PUBLISHED" ? t("missions.replay") : t(`mstatus.${m.status}` as TKey)} · {DRONE.model} · {t("missions.synthetic3d")} · ×{m.speedup}
                </div>
              </>
            ) : (
            <TerritoryMap epoch={2026} showOrthos showSignals signalIds={m.signalIds} missionId={m.id} focus={{ x0: m.rect.x0 - 60, y0: m.rect.y0 - 60, x1: m.rect.x1 + 60, y1: m.rect.y1 + 60 }} showCanals />
            )}
            {live && view === "map" && (
              <div className="absolute bottom-10 right-3 w-[300px]">
                <CameraFeed m={m} />
              </div>
            )}
            {view === "map" && <div className="absolute left-3 top-3 rounded-md bg-black/70 px-2.5 py-1 text-[11px] text-white/85">{t("missions.simNote", { x: m.speedup })}</div>}
          </div>
          {m.status === "PUBLISHED" && (
            <Card title={t("missions.result")}>
              <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-[260px_1fr]">
                <Img src={thumb} alt="" className="aspect-square" label={t("missions.orthoLabel")} />
                <div>
                  {m.signalIds.map((sid) => {
                    const s = w.signals.find((x) => x.id === sid)!;
                    return (
                      <button key={sid} onClick={() => nav(`/signals?id=${sid}`)} className="mb-2 w-full rounded-md border border-border bg-surface-2 p-3 text-left hover:border-ai/50">
                        <div className="flex items-center gap-2 text-sm font-medium">
                          <SignalIcon type={s.type} className="size-4 text-ai" />
                          <span className="font-mono text-xs text-muted">{s.code}</span>
                          {t(`signalType.${s.type}` as TKey)}
                          <span className="flex-1" />
                          <StatusBadge status={signals[sid].status} />
                        </div>
                        <p className="mt-1 text-xs leading-snug text-muted">{l(s.drone.finding)}</p>
                      </button>
                    );
                  })}
                  {request && <p className="text-sm">{t("missions.requestReady", { code: request.code })}</p>}
                  {!m.signalIds.length && !request && <p className="text-sm text-muted">{t("missions.areaDone")}</p>}
                </div>
              </div>
            </Card>
          )}
        </div>
        <div className="min-w-0 space-y-4">
          <Card title={t("missions.flight")}>
            <div className="px-4 py-2">
              <Field label={t("missions.drone")}>{DRONE.model} · {DRONE.sensor}</Field>
              <Field label={t("missions.crew")}>{t("missions.crewValue")}</Field>
              <Field label={t("missions.altitude")}>{PARAMS.altitude} {t("unit.m")}</Field>
              <Field label={t("missions.overlap")}>{PARAMS.frontOverlap}% / {PARAMS.sideOverlap}%</Field>
              <Field label={t("missions.speed")}>{PARAMS.speed} {t("unit.ms")}</Field>
              <Field label={t("missions.area")}>{f.num(m.areaHa, 1)} {t("unit.ha")}</Field>
              <Field label={t("missions.route")}>{f.num(m.lengthKm, 2)} {t("unit.km")}</Field>
              <Field label={t("missions.photos")}>{m.status === "FLYING" ? Math.round(m.photos * m.progress) : m.status === "PLANNED" || m.status === "PREFLIGHT" ? 0 : m.photos} / {m.photos}</Field>
            </div>
          </Card>
          <Card title={t("missions.phases")}>
            <ol className="space-y-2 p-4 text-sm">
              <Phase done={m.status !== "PLANNED" && m.status !== "PREFLIGHT"} active={m.status === "PREFLIGHT"} label={t("phase.preflight")} sub={m.status === "PREFLIGHT" ? t("phase.rtk", { s: Math.max(0, Math.ceil(PREFLIGHT_S - m.phaseT)) }) : undefined} />
              <Phase done={["LANDING", "PROCESSING", "PUBLISHED"].includes(m.status)} active={m.status === "FLYING"} label={t("phase.flight")} sub={m.status === "FLYING" ? `${Math.round(m.progress * 100)}%` : undefined} />
              <Phase done={["PROCESSING", "PUBLISHED"].includes(m.status)} active={m.status === "LANDING"} label={t("phase.landing")} />
              {PROC_STEPS.map((k, i) => (
                <Phase key={k} done={procIdx > i} active={procIdx === i && m.status === "PROCESSING"} label={t(k)} indent />
              ))}
              <Phase done={m.status === "PUBLISHED"} active={false} label={t("phase.published")} />
            </ol>
          </Card>
          <p className="text-[11px] leading-snug text-subtle">{t("missions.note")}</p>
        </div>
      </div>
    </div>
  );
}

function Phase({ done, active, label, sub, indent }: { done: boolean; active: boolean; label: string; sub?: string; indent?: boolean }) {
  return (
    <li className={cn("flex items-center gap-2", indent && "pl-5 text-[13px]", !done && !active && "text-subtle")}>
      {done ? <CheckCircle2 className="size-4 text-green-400" /> : active ? <Loader2 className="size-4 animate-spin text-ai" /> : <Circle className="size-4" />}
      <span className="flex-1">{label}</span>
      {sub && <span className="text-xs tabular-nums text-ai">{sub}</span>}
    </li>
  );
}

/** Nadir RGB view under the drone: a moving crop of the area's orthophoto with a HUD. */
function CameraFeed({ m }: { m: Mission }) {
  const t = useT();
  // The route runs past the survey area (turns, launch point), so the feed renders a wider area.
  const raster = useRaster({ ortho: expand(m.rect, 120) });
  const ref = useRef<HTMLCanvasElement>(null);
  const pose = dronePose(m);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    ctx.fillStyle = "#111";
    ctx.fillRect(0, 0, c.width, c.height);
    if (!raster) return;
    const [x, y] = pose.p;
    const fw = FOOTPRINT.w * 0.6;
    const fh = FOOTPRINT.h * 0.6;
    const sx = (x - fw / 2 - raster.rect.x0) / raster.mpp;
    const sy = (raster.rect.y1 - (y + fh / 2)) / raster.mpp;
    ctx.drawImage(raster.canvas, sx, sy, fw / raster.mpp, fh / raster.mpp, 0, 0, c.width, c.height);
  }, [raster, pose.p[0], pose.p[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="overflow-hidden rounded-lg border border-white/20 bg-black shadow-2xl">
      <div className="relative">
        <canvas ref={ref} width={300} height={225} className="block w-full" />
        <div className="pointer-events-none absolute inset-0 font-mono text-[10px] text-white">
          <div className="absolute left-2 top-2 flex items-center gap-1.5 rounded bg-black/55 px-1.5 py-0.5">
            <Radio className="size-3 text-red-400" />
            {t("camera.live")}
          </div>
          <div className="absolute right-2 top-2 rounded bg-black/55 px-1.5 py-0.5 text-green-300">RTK FIX</div>
          <div className="absolute bottom-2 left-2 rounded bg-black/55 px-1.5 py-0.5">
            H {m.status === "FLYING" ? PARAMS.altitude : m.status === "PREFLIGHT" ? 0 : Math.round(PARAMS.altitude / 3)} m · {m.status === "FLYING" ? PARAMS.speed : 0} m/s
          </div>
          <div className="absolute bottom-2 right-2 rounded bg-black/55 px-1.5 py-0.5">{t("camera.sensor")}</div>
          <div className="absolute left-1/2 top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 border border-white/50" />
        </div>
      </div>
    </div>
  );
}
