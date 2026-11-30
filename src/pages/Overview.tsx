import { ArrowRight, Brain, Layers, Map as MapIcon, Navigation, Satellite, Share2 } from "lucide-react";
import { useMemo } from "react";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useNavigate } from "react-router-dom";
import { SIGNAL_TYPES, STATUS_COLOR, SIGNAL_STATUSES } from "@/components/domain";
import { EventFeed } from "@/components/EventFeed";
import { Button, Card, Kpi, PageHeader } from "@/components/ui";
import { getWorld } from "@/data/world";
import { useFormat, useT, type TKey } from "@/i18n";
import { cn } from "@/lib/cn";
import { TerritoryMap } from "@/map/TerritoryMap";
import { activeMission, useApp } from "@/store/app";

export function Overview() {
  const t = useT();
  const f = useFormat();
  const nav = useNavigate();
  const w = getWorld();
  const signals = useApp((s) => s.signals);
  const missions = useApp((s) => s.missions);
  const exports = useApp((s) => s.exports);
  const active = activeMission(missions);

  const stats = useMemo(() => {
    const list = w.signals.map((s) => ({ seed: s, st: signals[s.id] }));
    const open = list.filter((x) => ["NEW", "SURVEY_PLANNED", "SURVEYED"].includes(x.st.status));
    const unused = list.filter((x) => x.seed.type === "UNUSED_LAND" && x.st.status !== "REJECTED");
    const unusedHa = unused.reduce((s, x) => s + (w.parcels.find((p) => p.id === x.seed.parcelId)?.areaHa ?? 0), 0);
    return {
      total: list.length,
      open: open.length,
      unusedHa,
      structures: list.filter((x) => ["NEW_STRUCTURE", "BOUNDARY_ENCROACHMENT", "LAND_USE_CHANGE"].includes(x.seed.type) && x.st.status !== "REJECTED").length,
      irrigation: list.filter((x) => x.seed.scenario === 3 && x.st.status !== "REJECTED").length,
      surveyed: list.filter((x) => !["NEW", "SURVEY_PLANNED"].includes(x.st.status)).length,
      sent: list.filter((x) => x.st.status === "SENT").length,
      byStatus: SIGNAL_STATUSES.map((s) => ({ s, n: list.filter((x) => x.st.status === s).length })),
      byType: SIGNAL_TYPES.map((ty) => ({ name: t(`signalTypeShort.${ty}` as TKey), n: list.filter((x) => x.seed.type === ty).length, sc: list.find((x) => x.seed.type === ty)?.seed.scenario ?? 1 })),
    };
  }, [signals, w, t]);

  const areaHa = w.parcels.reduce((s, p) => s + p.areaHa, 0);
  const published = missions.filter((m) => m.status === "PUBLISHED").length;
  const steps = [
    { icon: Satellite, title: t("pipe.sat"), value: t("pipe.satValue", { a: w.epochs[2025].date.slice(0, 7), b: w.epochs[2026].date.slice(0, 7) }), to: "/changes" },
    { icon: Brain, title: t("pipe.ai"), value: t("pipe.aiValue", { n: stats.total }), to: "/signals", ai: true },
    { icon: Navigation, title: t("pipe.drone"), value: active ? `${active.code} · ${t(`mstatus.${active.status}` as TKey)}` : t("pipe.droneValue", { n: missions.length }), to: "/missions" },
    { icon: Layers, title: t("pipe.proc"), value: t("pipe.procValue", { n: published }), to: "/map" },
    { icon: Share2, title: t("pipe.umaps"), value: t("pipe.umapsValue", { n: stats.sent, x: exports.length }), to: "/reports" },
  ];
  const SC = ["#ff9f43", "#f472b6", "#38bdf8"];

  return (
    <div className="p-6">
      <PageHeader
        title={t("overview.title")}
        subtitle={t("overview.subtitle")}
        actions={
          <Button variant="primary" onClick={() => nav("/map")}>
            <MapIcon className="size-4" />
            {t("overview.openMap")}
          </Button>
        }
      />

      <Card title={t("pipe.title")} className="mb-5">
        <div className="grid grid-cols-1 gap-2 p-4 md:grid-cols-5">
          {steps.map((s, i) => (
            <button key={s.title} onClick={() => nav(s.to)} className="group relative flex items-start gap-3 rounded-lg border border-border bg-surface-2 p-3 text-left hover:border-primary/50">
              <span className={`flex size-9 shrink-0 items-center justify-center rounded-md ${s.ai ? "bg-ai/15 text-ai" : "bg-primary-soft text-green-300"}`}>
                <s.icon className="size-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-muted">{i + 1}. {s.title}</span>
                <span className="mt-0.5 block text-sm font-medium">{s.value}</span>
              </span>
              {i < steps.length - 1 && <ArrowRight className="absolute -right-3.5 top-1/2 z-10 hidden size-4 -translate-y-1/2 text-subtle md:block" />}
            </button>
          ))}
        </div>
      </Card>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi label={t("kpi.parcels")} value={f.num(w.parcels.length)} hint={t("kpi.parcelsHint", { ha: f.num(areaHa) })} />
        <Kpi label={t("kpi.open")} value={stats.open} hint={t("kpi.openHint")} tone={stats.open ? "bad" : "good"} />
        <Kpi label={t("kpi.unused")} value={`${f.num(stats.unusedHa, 1)} ${t("unit.ha")}`} hint={t("kpi.unusedHint")} tone={stats.unusedHa ? "bad" : undefined} />
        <Kpi label={t("kpi.structures")} value={stats.structures} hint={t("kpi.structuresHint")} tone={stats.structures ? "bad" : undefined} />
        <Kpi label={t("kpi.irrigation")} value={stats.irrigation} hint={t("kpi.irrigationHint")} tone={stats.irrigation ? "bad" : undefined} />
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Card title={t("overview.map")} className="overflow-hidden xl:col-span-2">
          <div className="h-[420px]">
            <TerritoryMap epoch={2026} relief thematic="none" showSignals showCanals showOrthos missionId={active?.id ?? null} onSelectSignal={(id) => nav(`/signals?id=${id}`)} />
          </div>
        </Card>
        <Card title={t("overview.byType")}>
          <div className="h-[250px] p-3">
            <ResponsiveContainer>
              <BarChart data={stats.byType} layout="vertical" margin={{ left: 8, right: 16 }}>
                <XAxis type="number" allowDecimals={false} stroke="#5f7469" fontSize={11} />
                <YAxis type="category" dataKey="name" width={120} stroke="#8ea69a" fontSize={11} />
                <Tooltip cursor={{ fill: "rgba(255,255,255,0.04)" }} contentStyle={{ background: "#141d19", border: "1px solid #2f4038", fontSize: 12 }} />
                <Bar dataKey="n" radius={[0, 4, 4, 0]} name={t("overview.signals")}>
                  {stats.byType.map((d) => (
                    <Cell key={d.name} fill={SC[d.sc - 1]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap gap-3 border-t border-border px-4 py-3 text-[11px] text-muted">
            {[1, 2, 3].map((n) => (
              <span key={n} className="flex items-center gap-1.5">
                <span className="size-2 rounded-sm" style={{ background: SC[n - 1] }} />
                {t(`scenario.${n}` as TKey)}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-px border-t border-border bg-border">
            {stats.byStatus.map((x) => (
              <div key={x.s} className="bg-surface px-3 py-2">
                <div className="flex items-center gap-1.5 text-[11px] text-muted">
                  <span className="size-2 rounded-full" style={{ background: STATUS_COLOR[x.s] }} />
                  {t(`status.${x.s}` as TKey)}
                </div>
                <div className={cn("text-lg font-semibold tabular-nums", x.n > 0 && x.s === "CONFIRMED" && "text-red-300", x.n > 0 && x.s === "SENT" && "text-emerald-300")}>{x.n}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card title={t("overview.events")} className="mt-5">
        <EventFeed limit={8} />
      </Card>
    </div>
  );
}
