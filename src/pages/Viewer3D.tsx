/**
 * 3D cartography: photogrammetric models of the published drone surveys (orthophoto on the DSM,
 * buildings, trees), with height / elevation / distance measurements and a replay of the flight.
 */
import { Box, Camera, Crosshair, Ruler, Video } from "lucide-react";
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Badge, Card, Field, Segmented } from "@/components/ui";
import { getWorld } from "@/data/world";
import { useFormat, useT, type TKey } from "@/i18n";
import { cn } from "@/lib/cn";
import { expand, fmtCoord, toLngLat } from "@/lib/geo";
import { useDroneFeed } from "@/sim/pose";
import { useApp } from "@/store/app";
import { SiteScene, type CameraMode, type PickInfo, type SurfaceMode } from "@/three/SiteScene";
import { heightGrid } from "@/three/terrain";

export const VIEW_MARGIN = 40;

export function Viewer3D() {
  const t = useT();
  const f = useFormat();
  const w = getWorld();
  const [params, setParams] = useSearchParams();
  const missions = useApp((s) => s.missions).filter((m) => m.status === "PUBLISHED").sort((a, b) => Date.parse(b.finishedAt!) - Date.parse(a.finishedAt!));
  const id = params.get("mission") ?? missions[0]?.id;
  const m = missions.find((x) => x.id === id);
  const signal = w.signals.find((s) => s.id === (params.get("signal") ?? m?.signalIds[0]));
  const [surface, setSurface] = useState<SurfaceMode>("ortho");
  const [ex, setEx] = useState<"1" | "2" | "4">("1");
  const [tool, setTool] = useState<"inspect" | "measure">("inspect");
  const camera = (params.get("cam") as CameraMode | null) ?? "orbit";
  const setCamera = (c: CameraMode) => setParams((p) => (p.set("cam", c), p), { replace: true });
  const [info, setInfo] = useState<PickInfo | null>(null);
  const rect = useMemo(() => (m ? expand(m.rect, VIEW_MARGIN) : null), [m]);
  const range = useMemo(() => (rect ? heightGrid(rect, 60, "dtm") : null), [rect]);
  const feed = useDroneFeed(camera !== "orbit" ? m : undefined);

  return (
    <div className="flex h-full">
      <aside className="flex w-72 shrink-0 flex-col border-r border-border bg-surface">
        <div className="border-b border-border p-4">
          <h1 className="text-lg font-semibold">{t("v3.title")}</h1>
          <p className="mt-1 text-xs leading-snug text-muted">{t("v3.subtitle")}</p>
        </div>
        <ul className="flex-1 overflow-y-auto">
          {missions.map((x) => (
            <li key={x.id}>
              <button
                onClick={() => {
                  setParams({ mission: x.id });
                  setInfo(null);
                }}
                className={cn("w-full border-b border-border/60 px-4 py-3 text-left hover:bg-surface-2", x.id === id && "bg-surface-2")}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-semibold">{x.code}</span>
                  <span className="text-[11px] text-subtle">{f.date(x.finishedAt!)}</span>
                </div>
                <div className="mt-0.5 text-xs text-muted">
                  {t(`purpose.${x.purpose}` as TKey)} · {f.num(x.areaHa, 1)} {t("unit.ha")}
                </div>
                {x.signalIds.map((sid) => (
                  <div key={sid} className="mt-1 text-[11px] text-ai">
                    {sid} · {t(`signalTypeShort.${w.signals.find((s) => s.id === sid)!.type}` as TKey)}
                  </div>
                ))}
              </button>
            </li>
          ))}
          {!missions.length && <li className="p-4 text-sm text-subtle">{t("v3.none")}</li>}
        </ul>
      </aside>

      <div className="relative min-w-0 flex-1 bg-[#a9c4dc]">
        {m && rect && (
          <SiteScene
            rect={rect}
            surface={surface}
            exaggeration={Number(ex)}
            tool={tool}
            camera={camera}
            drone={camera !== "orbit" ? feed : undefined}
            highlight={signal && m.signalIds.includes(signal.id) ? signal.contour : null}
            focus={signal && m.signalIds.includes(signal.id) ? signal.at : null}
            onInfo={setInfo}
            spin={params.get("spin") === "1"}
          />
        )}
        {m && (
          <>
            <div className="absolute left-4 top-4 flex flex-wrap items-center gap-2">
              <Segmented<SurfaceMode>
                value={surface}
                onChange={setSurface}
                className="shadow-lg"
                options={[
                  { value: "ortho", label: t("v3.ortho") },
                  { value: "dsm", label: t("v3.dsm") },
                ]}
              />
              <Segmented
                value={ex}
                onChange={setEx}
                className="shadow-lg"
                options={[
                  { value: "1", label: "×1" },
                  { value: "2", label: "×2" },
                  { value: "4", label: "×4" },
                ]}
              />
              {camera === "orbit" && (
                <Segmented
                  value={tool}
                  onChange={setTool}
                  className="shadow-lg"
                  options={[
                    { value: "inspect", label: <span className="flex items-center gap-1"><Crosshair className="size-3.5" />{t("v3.inspect")}</span> },
                    { value: "measure", label: <span className="flex items-center gap-1"><Ruler className="size-3.5" />{t("v3.measure")}</span> },
                  ]}
                />
              )}
            </div>
            <div className="absolute right-4 top-4">
              <Segmented<CameraMode>
                value={camera}
                onChange={setCamera}
                className="shadow-lg"
                options={[
                  { value: "orbit", label: <span className="flex items-center gap-1"><Box className="size-3.5" />{t("v3.cam.orbit")}</span> },
                  { value: "onboard", label: <span className="flex items-center gap-1"><Camera className="size-3.5" />{t("v3.cam.onboard")}</span> },
                  { value: "chase", label: <span className="flex items-center gap-1"><Video className="size-3.5" />{t("v3.cam.chase")}</span> },
                  { value: "nadir", label: t("v3.cam.nadir") },
                ]}
              />
            </div>
            <div className="absolute bottom-4 left-4 w-80 space-y-2">
              {info && (
                <Card className="bg-surface/95 shadow-xl backdrop-blur">
                  <div className="px-4 py-2 text-sm">
                    {info.kind === "building" && (
                      <>
                        <Field label={t("v3.objBuilding")}>{info.since === 2026 ? <Badge tone="ai">{t("v3.newSince")}</Badge> : t("v3.existing")}</Field>
                        <Field label={t("v3.height")}>{f.num(info.height, 1)} {t("unit.m")}</Field>
                        <Field label={t("v3.footprint")}>{f.num(info.area, 0)} {t("unit.m2")}</Field>
                        <Field label={t("v3.groundElev")}>{f.num(info.elevation, 2)} {t("unit.m")}</Field>
                      </>
                    )}
                    {info.kind === "ground" && (
                      <>
                        <Field label={t("v3.elevation")}>{f.num(info.elevation, 2)} {t("unit.m")}</Field>
                        <Field label={t("parcel.center")}>
                          <span className="font-mono text-xs">{fmtCoord(toLngLat(info.p))}</span>
                        </Field>
                      </>
                    )}
                    {info.kind === "distance" && (
                      <>
                        <Field label={t("v3.distance")}>{f.num(info.metres, 1)} {t("unit.m")}</Field>
                        <Field label={t("v3.dz")}>{f.num(info.dz, 2)} {t("unit.m")}</Field>
                      </>
                    )}
                  </div>
                </Card>
              )}
              {surface === "dsm" && range && (
                <div className="rounded-md bg-black/65 px-3 py-2 text-[11px] text-white/90">
                  <div className="mb-1">{t("v3.legend")}</div>
                  <div className="h-2 rounded" style={{ background: "linear-gradient(90deg,#2b519e,#29998c,#73bf4d,#f2cc40,#d94d33)" }} />
                  <div className="mt-1 flex justify-between tabular-nums">
                    <span>{f.num(range.min, 1)} {t("unit.m")}</span>
                    <span>{f.num(range.max, 1)} {t("unit.m")}</span>
                  </div>
                </div>
              )}
              <div className="rounded-md bg-black/65 px-3 py-2 text-[11px] leading-snug text-white/85">
                {camera === "orbit" ? (tool === "measure" ? t("v3.hintMeasure") : t("v3.hintInspect")) : t("v3.hintFlight", { code: m.code })}
              </div>
            </div>
            <div className="absolute bottom-4 right-4 max-w-xs rounded-md bg-black/65 px-3 py-2 text-[11px] leading-snug text-white/85">
              <div className="font-semibold">{m.code} · {f.date(m.finishedAt!)}</div>
              {t("v3.meta")}
              {Number(ex) > 1 && <div className="text-amber-200">{t("v3.exNote", { x: ex })}</div>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
