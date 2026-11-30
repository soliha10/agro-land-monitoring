import { Columns2, Navigation, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { SignalIcon, StatusBadge, useCrop } from "@/components/domain";
import { Badge, Button, Field, Img, Segmented } from "@/components/ui";
import type { Epoch, Parcel } from "@/data/types";
import { getWorld } from "@/data/world";
import { useFormat, useL, useT, type TKey } from "@/i18n";
import { centroid, expand, fmtCoord, pointInPoly, rectPoly, toLngLat, toXY, type Rect } from "@/lib/geo";
import { cn } from "@/lib/cn";
import { isMismatch, TerritoryMap } from "@/map/TerritoryMap";
import { activeMission, useApp } from "@/store/app";

type Base = "2026" | "2025" | "none";
type Thematic = "none" | "category" | "mismatch";

export function MapPage() {
  const t = useT();
  const w = getWorld();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [base, setBase] = useState<Base>("2026");
  const [thematic, setThematic] = useState<Thematic>("none");
  const [relief, setRelief] = useState(true);
  const [layers, setLayers] = useState({ orthos: true, parcels: true, canals: true, signals: true });
  const missions = useApp((s) => s.missions);
  const active = activeMission(missions);
  const selected = params.get("parcel");
  const focusSignal = params.get("signal");
  const [focus, setFocus] = useState<Rect | null>(() => {
    const p = w.parcels.find((x) => x.id === selected);
    const s = w.signals.find((x) => x.id === focusSignal);
    return s ? s.surveyRect : p ? expand(p.rect, 80) : null;
  });
  const parcel = w.parcels.find((p) => p.id === selected) ?? null;
  const select = (id: string | null) => setParams(id ? { parcel: id } : {}, { replace: true });

  return (
    <div className="relative h-full">
      <TerritoryMap
        epoch={base === "none" ? "none" : (Number(base) as Epoch)}
        relief={relief}
        showOrthos={layers.orthos}
        showParcels={layers.parcels}
        showCanals={layers.canals}
        showSignals={layers.signals}
        thematic={thematic}
        selectedParcelId={selected}
        onSelectParcel={select}
        selectedSignalId={focusSignal}
        onSelectSignal={(id) => nav(`/signals?id=${id}`)}
        missionId={active?.id ?? null}
        focus={focus}
      />

      <div className="absolute left-4 top-4 w-80 space-y-3">
        <SearchBox
          onPick={(p) => {
            select(p.id);
            setFocus(expand(p.rect, 80));
          }}
        />
        <div className="rounded-lg border border-border-strong bg-surface/95 p-3 text-sm shadow-xl backdrop-blur">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted">{t("map.base")}</div>
          <Segmented<Base>
            value={base}
            onChange={setBase}
            options={[
              { value: "2026", label: t("map.sat2026") },
              { value: "2025", label: t("map.sat2025") },
              { value: "none", label: t("map.noImage") },
            ]}
          />
          <div className="mt-2">
            <Segmented value={relief ? "3d" : "2d"} onChange={(v) => setRelief(v === "3d")} options={[{ value: "3d", label: t("map.relief") }, { value: "2d", label: t("map.flat") }]} />
          </div>
          <div className="mb-1.5 mt-3 text-[11px] font-semibold uppercase tracking-wide text-muted">{t("map.layers")}</div>
          {(
            [
              ["orthos", "map.orthos"],
              ["parcels", "map.parcels"],
              ["canals", "map.canals"],
              ["signals", "map.signals"],
            ] as const
          ).map(([k, key]) => (
            <label key={k} className="flex cursor-pointer items-center gap-2 py-1">
              <input type="checkbox" checked={layers[k]} onChange={(e) => setLayers({ ...layers, [k]: e.target.checked })} className="accent-green-600" />
              {t(key)}
            </label>
          ))}
          <div className="mb-1.5 mt-3 text-[11px] font-semibold uppercase tracking-wide text-muted">{t("map.thematic")}</div>
          <Segmented<Thematic>
            value={thematic}
            onChange={setThematic}
            options={[
              { value: "none", label: t("map.th.none") },
              { value: "category", label: t("map.th.category") },
              { value: "mismatch", label: t("map.th.mismatch") },
            ]}
          />
          {thematic === "category" && (
            <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted">
              {[
                ["#facc15", "cat.arable"],
                ["#22c55e", "cat.orchard"],
                ["#f472b6", "cat.homestead"],
              ].map(([c, k]) => (
                <span key={k} className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-sm" style={{ background: c }} />
                  {t(k as TKey)}
                </span>
              ))}
            </div>
          )}
          {thematic === "mismatch" && <p className="mt-2 text-[11px] leading-snug text-muted">{t("map.th.mismatchHint")}</p>}
        </div>
        <p className="rounded-md bg-black/50 px-2.5 py-1.5 text-[11px] leading-snug text-white/70">{t("map.disclaimer")}</p>
      </div>

      {parcel && <ParcelCard parcel={parcel} onClose={() => select(null)} />}
    </div>
  );
}

function SearchBox({ onPick }: { onPick: (p: Parcel) => void }) {
  const t = useT();
  const w = getWorld();
  const [q, setQ] = useState("");
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return [];
    const coord = s.match(/^(-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?)$/);
    if (coord) {
      const lat = Number(coord[1]);
      const lng = Number(coord[2]);
      const xy = toXY([lng, lat]);
      return w.parcels.filter((p) => pointInPoly(xy, p.poly)).slice(0, 1);
    }
    const farms = w.farms.filter((f) => f.name.toLowerCase().includes(s)).flatMap((f) => f.parcelIds);
    return w.parcels.filter((p) => p.cadastral.includes(s) || p.id.toLowerCase().includes(s) || farms.includes(p.id) || (p.household && `${p.household}` === s.replace("№", "").trim())).slice(0, 8);
  }, [q, w]);
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 z-10 size-4 -translate-y-1/2 text-muted" />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t("map.search")}
        className="h-10 w-full rounded-lg border border-border-strong bg-surface/95 pl-9 pr-3 text-sm shadow-xl backdrop-blur placeholder:text-subtle"
      />
      {results.length > 0 && (
        <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-lg border border-border-strong bg-surface shadow-xl">
          {results.map((p) => (
            <li key={p.id}>
              <button
                className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-surface-2"
                onClick={() => {
                  onPick(p);
                  setQ("");
                }}
              >
                <span className="font-mono text-xs">{p.cadastral}</span>
                <span className="text-xs text-muted">{t(`cat.${p.category}` as TKey)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ParcelCard({ parcel, onClose }: { parcel: Parcel; onClose: () => void }) {
  const t = useT();
  const l = useL();
  const f = useFormat();
  const nav = useNavigate();
  const w = getWorld();
  const signals = useApp((s) => s.signals);
  const missions = useApp((s) => s.missions);
  const planArea = useApp((s) => s.planArea);
  const farm = w.farms.find((x) => x.id === parcel.farmId);
  const canal = w.canals.find((c) => c.id === parcel.canalId)!;
  const c = centroid(parcel.poly);
  const survey = missions
    .filter((m) => m.status === "PUBLISHED" && pointInPoly(c, rectPoly(m.rect)))
    .sort((a, b) => Date.parse(b.finishedAt!) - Date.parse(a.finishedAt!))[0];
  const view = expand(parcel.rect, 12);
  const sat = useCrop(2026, view, 320);
  const ortho = useCrop(survey ? { ortho: survey.rect } : null, view, 320);
  const related = w.signals.filter((s) => s.parcelId === parcel.id);

  return (
    <aside className="absolute bottom-4 right-4 top-4 flex w-[380px] flex-col overflow-hidden rounded-xl border border-border-strong bg-surface/97 shadow-2xl backdrop-blur">
      <header className="flex items-start justify-between border-b border-border px-4 py-3">
        <div>
          <div className="text-[11px] uppercase tracking-wide text-muted">{t("parcel.card")}</div>
          <div className="font-mono text-sm font-semibold">{parcel.cadastral}</div>
        </div>
        <button aria-label="close" onClick={onClose} className="rounded p-1 text-muted hover:bg-surface-2">
          <X className="size-4" />
        </button>
      </header>
      <div className="flex-1 overflow-y-auto p-4">
        <div className="grid grid-cols-2 gap-2">
          <Img src={sat} alt="" className="aspect-square" label={t("parcel.sat2026")} />
          <Img src={ortho} alt="" className="aspect-square" empty={!survey} label={survey ? t("parcel.ortho", { date: f.date(survey.finishedAt!) }) : t("parcel.noOrtho")} />
        </div>
        {isMismatch(parcel) && <div className="mt-3 rounded-md border border-ai/40 bg-ai/10 px-3 py-2 text-xs text-ai">{t("parcel.mismatch")}</div>}
        <div className="mt-3">
          <Field label={t("parcel.area")}>{f.num(parcel.areaHa, 2)} {t("unit.ha")}</Field>
          <Field label={t("parcel.category")}>{t(`cat.${parcel.category}` as TKey)}</Field>
          <Field label={t("parcel.holder")}>{farm ? t("farm.name", { name: farm.name }) : t("parcel.household", { n: parcel.household ?? 0 })}</Field>
          {parcel.category !== "homestead" && (
            <>
              <Field label={t("parcel.declared")}>{t(`cover.${parcel.declared}` as TKey)}</Field>
              <Field label={t("parcel.observed", { y: 2025 })}>{t(`cover.${parcel.cover[2025]}` as TKey)}</Field>
              <Field label={t("parcel.observed", { y: 2026 })}>
                <span className={cn(isMismatch(parcel) && "text-ai")}>{t(`cover.${parcel.cover[2026]}` as TKey)}</span>
              </Field>
            </>
          )}
          <Field label={t("parcel.water")}>{l(canal.name)}</Field>
          <Field label={t("parcel.center")}>
            <span className="font-mono text-xs">{fmtCoord(toLngLat(c))}</span>
          </Field>
          <Field label={t("parcel.lastSurvey")}>{survey ? `${f.date(survey.finishedAt!)} · ${survey.code}` : t("parcel.none")}</Field>
        </div>
        {related.length > 0 && (
          <div className="mt-4">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted">{t("parcel.signals")}</div>
            {related.map((s) => (
              <button key={s.id} onClick={() => nav(`/signals?id=${s.id}`)} className="mb-1.5 flex w-full items-center gap-2 rounded-md border border-border bg-surface-2 px-3 py-2 text-left text-sm hover:border-ai/50">
                <SignalIcon type={s.type} className="size-4 text-ai" />
                <span className="flex-1">
                  <span className="font-mono text-xs text-muted">{s.code}</span> {t(`signalType.${s.type}` as TKey)}
                </span>
                <StatusBadge status={signals[s.id].status} />
              </button>
            ))}
          </div>
        )}
        <p className="mt-4 text-[11px] leading-snug text-subtle">{t("parcel.note")}</p>
      </div>
      <footer className="flex gap-2 border-t border-border p-3">
        <Button size="sm" className="flex-1" onClick={() => nav(`/changes?parcel=${parcel.id}`)}>
          <Columns2 className="size-4" />
          {t("parcel.compare")}
        </Button>
        <Button
          size="sm"
          variant="primary"
          className="flex-1"
          onClick={() => {
            const id = planArea(expand(parcel.rect, 30));
            toast.success(t("toast.planned", { code: useApp.getState().missions.find((m) => m.id === id)?.code ?? "" }));
            nav(`/missions?id=${id}`);
          }}
        >
          <Navigation className="size-4" />
          {t("parcel.survey")}
        </Button>
      </footer>
      <Badge tone="warning" className="absolute right-12 top-3.5">
        {t("app.demoShort")}
      </Badge>
    </aside>
  );
}
