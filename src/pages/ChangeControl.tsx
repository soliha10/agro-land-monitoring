/**
 * Change control: the same area in two epochs with a swipe divider (two synced maps, the right one
 * clipped), and the list of AI signs of change found on the pair. Each sign needs a drone survey and a
 * specialist's decision; the platform never states a violation by itself.
 */
import type maplibregl from "maplibre-gl";
import { Check, Navigation, ScanSearch } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { SignalIcon, StatusBadge } from "@/components/domain";
import { Badge, Button, Segmented } from "@/components/ui";
import type { Scenario } from "@/data/types";
import { getWorld } from "@/data/world";
import { useFormat, useT, type TKey } from "@/i18n";
import { expand, type Rect } from "@/lib/geo";
import { cn } from "@/lib/cn";
import { TerritoryMap } from "@/map/TerritoryMap";
import { useApp } from "@/store/app";
import { useDemo } from "@/demo/demo";

type Pair = "sat" | "ortho";

export function ChangeControl() {
  const t = useT();
  const f = useFormat();
  const nav = useNavigate();
  const w = getWorld();
  const [params, setParams] = useSearchParams();
  const signals = useApp((s) => s.signals);
  const planSurvey = useApp((s) => s.planSurvey);
  const [scenario, setScenario] = useState<"all" | `${Scenario}`>("all");
  const [pair, setPair] = useState<Pair>("sat");
  const [ownSplit, setSplit] = useState(50);
  const demoSplit = useDemo((s) => s.split);
  const split = demoSplit ?? ownSplit;
  const selectedId = params.get("id");
  const parcelId = params.get("parcel");
  const selected = w.signals.find((s) => s.id === selectedId) ?? null;
  const [focus, setFocus] = useState<Rect | null>(() => {
    if (selected) return selected.surveyRect;
    const p = w.parcels.find((x) => x.id === parcelId);
    return p ? expand(p.rect, 80) : null;
  });

  const list = useMemo(() => w.signals.filter((s) => scenario === "all" || String(s.scenario) === scenario), [w, scenario]);
  const surveyed = selected && ["SURVEYED", "CONFIRMED", "REJECTED", "SENT"].includes(signals[selected.id].status);

  // --- two synced maps -------------------------------------------------------------------------
  const maps = useRef<{ a?: maplibregl.Map; b?: maplibregl.Map }>({});
  const syncing = useRef(false);
  const link = useCallback((from: maplibregl.Map, to: () => maplibregl.Map | undefined) => {
    from.on("move", () => {
      const other = to();
      if (!other || syncing.current) return;
      syncing.current = true;
      other.jumpTo({ center: from.getCenter(), zoom: from.getZoom(), bearing: from.getBearing(), pitch: from.getPitch() });
      syncing.current = false;
    });
  }, []);
  const onA = useCallback((m: maplibregl.Map) => {
    maps.current.a = m;
    link(m, () => maps.current.b);
  }, [link]);
  const onB = useCallback((m: maplibregl.Map) => {
    maps.current.b = m;
    link(m, () => maps.current.a);
    const a = maps.current.a;
    if (a) m.jumpTo({ center: a.getCenter(), zoom: a.getZoom() });
  }, [link]);

  // Drag the divider; the right map stays interactive outside the handle.
  const box = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (!dragging.current || !box.current) return;
      const r = box.current.getBoundingClientRect();
      setSplit(Math.max(3, Math.min(97, ((e.clientX - r.left) / r.width) * 100)));
    };
    const up = () => (dragging.current = false);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, []);

  const pick = (id: string) => {
    const s = w.signals.find((x) => x.id === id)!;
    setParams({ id }, { replace: true });
    setFocus({ ...s.surveyRect });
  };

  const leftLabel = pair === "sat" ? t("changes.left", { date: f.date(w.epochs[2025].date) }) : t("changes.left", { date: f.date(w.epochs[2026].date) });
  const rightLabel = pair === "sat" ? t("changes.right", { date: f.date(w.epochs[2026].date) }) : t("changes.rightOrtho");

  return (
    <div className="flex h-full">
      <div ref={box} className="relative min-w-0 flex-1 select-none">
        <div className="absolute inset-0">
          <TerritoryMap epoch={pair === "sat" ? 2025 : 2026} showOrthos={false} showSignals={false} showCanals={false} focus={focus} onReady={onA} />
        </div>
        <div className="absolute inset-0" style={{ clipPath: `inset(0 0 0 ${split}%)` }}>
          <TerritoryMap
            epoch={2026}
            showOrthos={pair === "ortho"}
            showSignals
            signalIds={list.map((s) => s.id)}
            selectedSignalId={selectedId}
            onSelectSignal={pick}
            showCanals={false}
            focus={focus}
            onReady={onB}
          />
        </div>
        <div className="pointer-events-none absolute inset-y-0 z-10" style={{ left: `${split}%` }}>
          <div className="absolute inset-y-0 -translate-x-1/2 border-l-2 border-white/90 shadow-[0_0_8px_rgba(0,0,0,0.6)]" />
          <button
            aria-label={t("changes.divider")}
            onPointerDown={(e) => {
              dragging.current = true;
              e.preventDefault();
            }}
            className="pointer-events-auto absolute top-1/2 flex size-9 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-full border-2 border-white bg-surface text-xs font-bold shadow-xl"
          >
            ⇆
          </button>
        </div>
        <div className="absolute left-4 top-4 z-10 rounded-md bg-black/70 px-2.5 py-1 text-xs font-medium text-white">{leftLabel}</div>
        <div className="absolute right-4 top-4 z-10 rounded-md bg-black/70 px-2.5 py-1 text-xs font-medium text-white">{rightLabel}</div>
        <div className="absolute bottom-8 left-1/2 z-10 -translate-x-1/2">
          <Segmented<Pair>
            value={pair}
            onChange={setPair}
            className="shadow-xl"
            options={[
              { value: "sat", label: t("changes.pairSat") },
              { value: "ortho", label: t("changes.pairOrtho") },
            ]}
          />
        </div>
      </div>

      <aside className="flex w-[400px] shrink-0 flex-col border-l border-border bg-surface">
        <div className="border-b border-border p-4">
          <h1 className="text-lg font-semibold">{t("changes.title")}</h1>
          <p className="mt-1 text-xs leading-snug text-muted">{t("changes.subtitle")}</p>
          <Segmented
            className="mt-3"
            value={scenario}
            onChange={setScenario}
            options={[
              { value: "all", label: t("common.all") },
              { value: "1", label: t("scenario.short1") },
              { value: "2", label: t("scenario.short2") },
              { value: "3", label: t("scenario.short3") },
            ]}
          />
        </div>
        <ul className="flex-1 overflow-y-auto">
          {list.map((s) => (
            <li key={s.id}>
              <button onClick={() => pick(s.id)} className={cn("flex w-full gap-3 border-b border-border/60 px-4 py-3 text-left hover:bg-surface-2", selectedId === s.id && "bg-surface-2")}>
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-ai/15 text-ai">
                  <SignalIcon type={s.type} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium">{t(`signalType.${s.type}` as TKey)}</span>
                    <StatusBadge status={signals[s.id].status} />
                  </span>
                  <span className="mt-0.5 block text-xs text-muted">
                    <span className="font-mono">{s.code}</span> · {t("changes.satConf", { v: f.num(s.satConfidence, 2) })}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {selected && (
          <div className="border-t border-border bg-surface-2 p-4">
            <div className="mb-1 flex items-center gap-2">
              <Badge tone="ai">{t("changes.sign")}</Badge>
              <span className="font-mono text-xs text-muted">{selected.code}</span>
            </div>
            <p className="text-sm leading-snug">{t(`signalHint.${selected.type}` as TKey)}</p>
            <div className="mt-3 flex gap-2">
              {signals[selected.id].status === "NEW" ? (
                <Button
                  size="sm"
                  variant="primary"
                  className="flex-1"
                  onClick={() => {
                    const id = planSurvey([selected.id]);
                    if (!id) return;
                    toast.success(t("toast.planned", { code: useApp.getState().missions.find((m) => m.id === id)?.code ?? "" }));
                    nav(`/missions?id=${id}`);
                  }}
                >
                  <Navigation className="size-4" />
                  {t("signal.plan")}
                </Button>
              ) : surveyed ? (
                <Button size="sm" className="flex-1" onClick={() => setPair("ortho")}>
                  <Check className="size-4" />
                  {t("changes.showOrtho")}
                </Button>
              ) : null}
              <Button size="sm" className="flex-1" onClick={() => nav(`/signals?id=${selected.id}`)}>
                <ScanSearch className="size-4" />
                {t("changes.openCard")}
              </Button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
