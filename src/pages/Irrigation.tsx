/**
 * Scenario 3: irrigation infrastructure. Canals, collectors and drains of the massif, corridor surveys
 * along them and the points of attention. Findings are worded as visible signs to check on site.
 */
import { Navigation } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { SignalIcon, StatusBadge, useCrop } from "@/components/domain";
import { Badge, Button, Card, Img, Kpi, PageHeader } from "@/components/ui";
import type { Canal, SignalSeed } from "@/data/types";
import { getWorld } from "@/data/world";
import { useFormat, useL, useT, type TKey } from "@/i18n";
import { expand, polyBounds, type Rect } from "@/lib/geo";
import { cn } from "@/lib/cn";
import { TerritoryMap } from "@/map/TerritoryMap";
import { activeMission, useApp } from "@/store/app";

export function Irrigation() {
  const t = useT();
  const f = useFormat();
  const l = useL();
  const nav = useNavigate();
  const w = getWorld();
  const signals = useApp((s) => s.signals);
  const missions = useApp((s) => s.missions);
  const planCorridor = useApp((s) => s.planCorridor);
  const planSurvey = useApp((s) => s.planSurvey);
  const active = activeMission(missions);
  const items = w.signals.filter((s) => s.scenario === 3);
  const [canalId, setCanalId] = useState<string | null>(null);
  const [focus, setFocus] = useState<Rect | null>(null);
  const totalKm = w.canals.reduce((s, c) => s + c.lengthKm, 0);
  const toCheck = items.filter((s) => ["NEW", "SURVEY_PLANNED", "SURVEYED"].includes(signals[s.id].status)).length;
  const handled = items.filter((s) => ["CONFIRMED", "SENT"].includes(signals[s.id].status)).length;

  const survey = (c: Canal) => {
    const ids = items.filter((s) => s.canalId === c.id && signals[s.id].status === "NEW").map((s) => s.id);
    const single = ids.length === 1 ? w.signals.find((s) => s.id === ids[0]) : undefined;
    const id = single?.surveyCorridor ? planSurvey(ids) : planCorridor(c.line, expand(polyBounds(c.line), 60), ids);
    if (!id) return;
    toast.success(t("toast.planned", { code: useApp.getState().missions.find((m) => m.id === id)?.code ?? "" }));
    nav(`/missions?id=${id}`);
  };

  return (
    <div className="p-6">
      <PageHeader title={t("irr.title")} subtitle={t("irr.subtitle")} />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label={t("irr.network")} value={`${f.num(totalKm, 1)} ${t("unit.km")}`} hint={t("irr.networkHint", { n: w.canals.length })} />
        <Kpi label={t("irr.points")} value={items.length} tone={items.length ? "bad" : undefined} hint={t("irr.pointsHint")} />
        <Kpi label={t("irr.toCheck")} value={toCheck} hint={t("irr.toCheckHint")} tone={toCheck ? "bad" : "good"} />
        <Kpi label={t("irr.sent")} value={handled} hint={t("irr.sentHint")} tone={handled ? "good" : undefined} />
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[380px_1fr]">
        <div className="space-y-3">
          {w.canals.map((c) => {
            const n = items.filter((s) => s.canalId === c.id);
            return (
              <button
                key={c.id}
                onClick={() => {
                  setCanalId(c.id);
                  setFocus(expand(polyBounds(c.line), 120));
                }}
                className={cn("w-full rounded-lg border bg-surface p-4 text-left hover:border-primary/50", canalId === c.id ? "border-primary/60" : "border-border")}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-medium">{l(c.name)}</div>
                    <div className="mt-0.5 text-xs text-muted">
                      {t(`canalKind.${c.kind}` as TKey)} · {f.num(c.lengthKm, 2)} {t("unit.km")} · {c.lined ? t("irr.lined") : t("irr.earth")}
                    </div>
                  </div>
                  {n.length > 0 && <Badge tone="ai">{t("irr.pointsN", { n: n.length })}</Badge>}
                </div>
                {canalId === c.id && (
                  <div className="mt-3">
                    <Button size="sm" variant="primary" disabled={!!active} onClick={(e) => (e.stopPropagation(), survey(c))}>
                      <Navigation className="size-4" />
                      {t("irr.survey")}
                    </Button>
                  </div>
                )}
              </button>
            );
          })}
        </div>
        <Card className="overflow-hidden">
          <div className="h-[480px]">
            <TerritoryMap epoch={2026} showOrthos showCanals showSignals signalIds={items.map((s) => s.id)} focus={focus} missionId={active?.id ?? null} onSelectSignal={(id) => nav(`/signals?id=${id}`)} showParcels={false} />
          </div>
        </Card>
      </div>
      <h2 className="mb-3 mt-6 text-sm font-semibold uppercase tracking-wide text-muted">{t("irr.attention")}</h2>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {items.map((s) => (
          <PointCard key={s.id} s={s} onOpen={() => nav(`/signals?id=${s.id}`)} />
        ))}
      </div>
    </div>
  );
}

function PointCard({ s, onOpen }: { s: SignalSeed; onOpen: () => void }) {
  const t = useT();
  const l = useL();
  const st = useApp((x) => x.signals[s.id]);
  const mission = useApp((x) => x.missions.find((m) => m.id === st.missionId && m.status === "PUBLISHED"));
  const b = polyBounds(s.contour);
  const view = expand(b, Math.max(30, (b.x1 - b.x0) * 0.4));
  const flown = mission && !["NEW", "SURVEY_PLANNED"].includes(st.status);
  const img = useCrop(flown ? { ortho: mission.rect } : 2026, view, 360);
  const canal = getWorld().canals.find((c) => c.id === s.canalId);
  return (
    <button onClick={onOpen} className="overflow-hidden rounded-lg border border-border bg-surface text-left hover:border-ai/50">
      <Img src={img} alt="" className="aspect-[4/3] rounded-none border-0" label={flown ? t("irr.photoDrone", { code: mission.code }) : t("irr.photoSat")} />
      <div className="p-3">
        <div className="flex items-center gap-2 text-sm font-medium">
          <SignalIcon type={s.type} className="size-4 text-ai" />
          {t(`signalType.${s.type}` as TKey)}
        </div>
        <div className="mt-1 text-xs text-muted">{canal ? l(canal.name) : ""}</div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
          <Badge tone={flown && s.drone.visible ? "danger" : "neutral"}>{flown && s.drone.visible ? t("irr.visibleDamage") : t("irr.toVerify")}</Badge>
          <StatusBadge status={st.status} />
        </div>
      </div>
    </button>
  );
}
