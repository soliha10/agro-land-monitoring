/**
 * Register of AI signs (all three scenarios) and the signal card:
 * satellite pair + drone orthophoto, model outputs, the workflow and the specialist's decision.
 */
import { Box, Check, Columns2, Map as MapIcon, Navigation, Send, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { SIGNAL_STATUSES, SIGNAL_TYPES, SignalIcon, StatusBadge, useActor, useCrop } from "@/components/domain";
import { Badge, Button, Card, Field, Img, Modal, PageHeader } from "@/components/ui";
import { canDecide } from "@/data/accounts";
import type { SignalSeed, SignalStatus, SignalType } from "@/data/types";
import { getWorld } from "@/data/world";
import { useFormat, useL, useT, type TKey } from "@/i18n";
import { centroid, expand, fmtCoord, polyBounds, toLngLat } from "@/lib/geo";
import { cn } from "@/lib/cn";
import { useApp } from "@/store/app";

export function Signals() {
  const t = useT();
  const f = useFormat();
  const w = getWorld();
  const [params, setParams] = useSearchParams();
  const signals = useApp((s) => s.signals);
  const [type, setType] = useState<SignalType | "">("");
  const [status, setStatus] = useState<SignalStatus | "">("");
  const [scenario, setScenario] = useState("");
  const rows = useMemo(
    () =>
      w.signals
        .filter((s) => (!type || s.type === type) && (!status || signals[s.id].status === status) && (!scenario || String(s.scenario) === scenario))
        .sort((a, b) => SIGNAL_STATUSES.indexOf(signals[a.id].status) - SIGNAL_STATUSES.indexOf(signals[b.id].status) || b.satConfidence - a.satConfidence),
    [w, type, status, scenario, signals],
  );
  const open = params.get("id");
  const select = "h-9 rounded-md border border-border-strong bg-surface-2 px-2.5 text-sm";

  return (
    <div className="p-6">
      <PageHeader title={t("signals.title")} subtitle={t("signals.subtitle")} />
      <div className="mb-3 flex flex-wrap gap-2">
        <select aria-label={t("signals.fScenario")} className={select} value={scenario} onChange={(e) => setScenario(e.target.value)}>
          <option value="">{t("signals.fScenario")}</option>
          {[1, 2, 3].map((n) => (
            <option key={n} value={n}>
              {t(`scenario.${n}` as TKey)}
            </option>
          ))}
        </select>
        <select aria-label={t("signals.fType")} className={select} value={type} onChange={(e) => setType(e.target.value as SignalType)}>
          <option value="">{t("signals.fType")}</option>
          {SIGNAL_TYPES.map((s) => (
            <option key={s} value={s}>
              {t(`signalType.${s}` as TKey)}
            </option>
          ))}
        </select>
        <select aria-label={t("signals.fStatus")} className={select} value={status} onChange={(e) => setStatus(e.target.value as SignalStatus)}>
          <option value="">{t("signals.fStatus")}</option>
          {SIGNAL_STATUSES.map((s) => (
            <option key={s} value={s}>
              {t(`status.${s}` as TKey)}
            </option>
          ))}
        </select>
      </div>
      <Card>
        <table className="w-full text-sm">
          <thead className="text-left text-[11px] uppercase tracking-wide text-muted">
            <tr className="border-b border-border">
              <th className="px-4 py-2.5 font-medium">{t("signals.code")}</th>
              <th className="px-4 py-2.5 font-medium">{t("signals.type")}</th>
              <th className="px-4 py-2.5 font-medium">{t("signals.object")}</th>
              <th className="px-4 py-2.5 font-medium">{t("signals.satConf")}</th>
              <th className="px-4 py-2.5 font-medium">{t("signals.droneConf")}</th>
              <th className="px-4 py-2.5 font-medium">{t("signals.detected")}</th>
              <th className="px-4 py-2.5 font-medium">{t("signals.status")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => {
              const st = signals[s.id];
              const flown = !["NEW", "SURVEY_PLANNED"].includes(st.status);
              return (
                <tr key={s.id} onClick={() => setParams({ id: s.id })} className="cursor-pointer border-b border-border/60 last:border-0 hover:bg-surface-2">
                  <td className="px-4 py-3 font-mono text-xs">{s.code}</td>
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-2">
                      <SignalIcon type={s.type} className="size-4 text-ai" />
                      {t(`signalType.${s.type}` as TKey)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted">
                    <ObjectLabel s={s} />
                  </td>
                  <td className="px-4 py-3 tabular-nums">{f.num(s.satConfidence, 2)}</td>
                  <td className="px-4 py-3 tabular-nums">{flown ? f.num(s.drone.confidence, 2) : "-"}</td>
                  <td className="px-4 py-3 text-muted">{f.date(s.detectedAt)}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={st.status} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
      <p className="mt-3 text-[11px] text-subtle">{t("signals.note")}</p>
      {open && <SignalCard id={open} onClose={() => setParams({})} />}
    </div>
  );
}

export function ObjectLabel({ s }: { s: SignalSeed }) {
  const t = useT();
  const l = useL();
  const w = getWorld();
  if (s.parcelId) return <span className="font-mono text-xs">{w.parcels.find((p) => p.id === s.parcelId)?.cadastral}</span>;
  const c = w.canals.find((x) => x.id === s.canalId);
  return <>{c ? l(c.name) : t("common.dash")}</>;
}

const FLOW: SignalStatus[] = ["NEW", "SURVEY_PLANNED", "SURVEYED", "CONFIRMED", "SENT"];

export function SignalCard({ id, onClose }: { id: string; onClose: () => void }) {
  const t = useT();
  const l = useL();
  const f = useFormat();
  const nav = useNavigate();
  const actor = useActor();
  const w = getWorld();
  const s = w.signals.find((x) => x.id === id);
  const st = useApp((x) => x.signals[id]);
  const user = useApp((x) => x.user);
  const mission = useApp((x) => x.missions.find((m) => m.id === st?.missionId));
  const { planSurvey, decide, send } = useApp.getState();
  const [comment, setComment] = useState("");
  const view = s ? expand(polyBounds(s.contour), Math.max(25, (polyBounds(s.contour).x1 - polyBounds(s.contour).x0) * 0.25)) : null;
  const a = useCrop(2025, view, 360);
  const b = useCrop(2026, view, 360);
  const flown = !!st && !["NEW", "SURVEY_PLANNED"].includes(st.status) && mission?.status === "PUBLISHED";
  const o = useCrop(flown && mission ? { ortho: mission.rect } : null, view, 360);
  if (!s || !st) return null;
  const parcel = w.parcels.find((p) => p.id === s.parcelId);
  const routed = s.scenario === 3 ? t("signal.routeWater") : t("signal.routeLand");
  const reached = st.status === "REJECTED" ? ["NEW", "SURVEY_PLANNED", "SURVEYED"] : FLOW.slice(0, FLOW.indexOf(st.status) + 1);

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          <SignalIcon type={s.type} className="size-5 text-ai" />
          <span className="font-mono text-sm text-muted">{s.code}</span>
          {t(`signalType.${s.type}` as TKey)}
          <StatusBadge status={st.status} />
        </span>
      }
    >
      <ol className="mb-4 flex flex-wrap items-center gap-1 text-xs">
        {FLOW.map((step, i) => (
          <li key={step} className="flex items-center gap-1">
            <span className={cn("rounded-full border px-2.5 py-1", reached.includes(step) ? "border-primary/50 bg-primary-soft text-green-200" : "border-border text-subtle")}>{t(`flow.${step}` as TKey)}</span>
            {i < FLOW.length - 1 && <span className="text-subtle">→</span>}
          </li>
        ))}
        {st.status === "REJECTED" && <Badge tone="neutral" className="ml-2">{t("flow.REJECTED")}</Badge>}
      </ol>

      <div className="grid grid-cols-3 gap-3">
        <Img src={a} alt="" className="aspect-[4/3]" label={t("signal.img2025", { date: f.date(w.epochs[2025].date) })} />
        <Img src={b} alt="" className="aspect-[4/3]" label={t("signal.img2026", { date: f.date(w.epochs[2026].date) })} />
        {flown ? (
          <Img src={o} alt="" className="aspect-[4/3]" label={t("signal.imgOrtho", { code: mission!.code, date: f.date(mission!.finishedAt!) })} />
        ) : (
          <div className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border-strong p-4 text-center text-xs text-muted">
            <Navigation className="size-5" />
            {st.status === "SURVEY_PLANNED" ? t("signal.waitDrone", { code: mission?.code ?? "" }) : t("signal.noDrone")}
          </div>
        )}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">{t("signal.analysis")}</div>
          <div className="rounded-md border border-ai/30 bg-ai/5 p-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted">{t("signal.satModel")}</span>
              <span className="font-semibold tabular-nums text-ai">{f.num(s.satConfidence, 2)}</span>
            </div>
            <p className="mt-1 text-xs leading-snug text-muted">{t(`signalHint.${s.type}` as TKey)}</p>
            {flown && (
              <>
                <div className="mt-3 flex items-center justify-between border-t border-ai/20 pt-3">
                  <span className="text-muted">{t("signal.droneModel")}</span>
                  <span className="font-semibold tabular-nums text-ai">{f.num(s.drone.confidence, 2)}</span>
                </div>
                <p className="mt-1 text-sm leading-snug">{l(s.drone.finding)}</p>
                <Badge tone={s.drone.visible ? "danger" : "neutral"} className="mt-2">
                  {s.drone.visible ? t("signal.visible") : t("signal.notVisible")}
                </Badge>
              </>
            )}
          </div>
          <p className="mt-2 text-[11px] leading-snug text-subtle">{t("signal.disclaimer")}</p>
        </div>
        <div>
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">{t("signal.object")}</div>
          {parcel ? (
            <>
              <Field label={t("parcel.cadastral")}>
                <span className="font-mono text-xs">{parcel.cadastral}</span>
              </Field>
              <Field label={t("parcel.area")}>{f.num(parcel.areaHa, 2)} {t("unit.ha")}</Field>
              <Field label={t("parcel.declared")}>{t(`cover.${parcel.declared}` as TKey)}</Field>
            </>
          ) : (
            <Field label={t("signal.canal")}>
              <ObjectLabel s={s} />
            </Field>
          )}
          <Field label={t("parcel.center")}>
            <span className="font-mono text-xs">{fmtCoord(toLngLat(centroid(s.contour)))}</span>
          </Field>
          <Field label={t("signal.route")}>{routed}</Field>
        </div>
      </div>

      <div className="mt-4">
        <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">{t("signal.history")}</div>
        <ul className="space-y-1 text-sm">
          {st.history.map((h, i) => (
            <li key={i} className="flex gap-3">
              <span className="w-32 shrink-0 text-xs tabular-nums text-subtle">{f.dateTime(h.at)}</span>
              <span className="flex-1">
                {t(`status.${h.status}` as TKey)} · <span className="text-muted">{actor(h.actor)}</span>
                {h.comment && <span className="block text-xs text-muted">«{h.comment}»</span>}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {st.status === "SURVEYED" && user && canDecide(user.role) && (
        <div className="mt-4 rounded-lg border border-border-strong bg-surface-2 p-3">
          <div className="text-sm font-medium">{t("signal.decision")}</div>
          <textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t("signal.commentPh")} className="mt-2 h-16 w-full rounded-md border border-border-strong bg-surface p-2 text-sm" />
          <div className="mt-2 flex gap-2">
            <Button
              variant="danger"
              onClick={() => {
                decide(s.id, "CONFIRMED", comment || t("signal.defaultConfirm"));
                toast.success(t("toast.confirmed", { code: s.code }));
              }}
            >
              <Check className="size-4" />
              {t("signal.confirm")}
            </Button>
            <Button
              onClick={() => {
                decide(s.id, "REJECTED", comment || t("signal.defaultReject"));
                toast(t("toast.rejected", { code: s.code }));
              }}
            >
              <X className="size-4" />
              {t("signal.reject")}
            </Button>
          </div>
        </div>
      )}
      {st.status === "SURVEYED" && user && !canDecide(user.role) && <p className="mt-4 text-sm text-muted">{t("signal.needSpecialist")}</p>}

      <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-border pt-4">
        <Button onClick={() => nav(`/map?signal=${s.id}${parcel ? `&parcel=${parcel.id}` : ""}`)}>
          <MapIcon className="size-4" />
          {t("signal.onMap")}
        </Button>
        {flown && mission && (
          <Button onClick={() => nav(`/viewer?mission=${mission.id}&signal=${s.id}`)}>
            <Box className="size-4" />
            {t("signal.view3d")}
          </Button>
        )}
        <Button onClick={() => nav(`/changes?id=${s.id}`)}>
          <Columns2 className="size-4" />
          {t("signal.compare")}
        </Button>
        {st.status === "NEW" && (
          <Button
            variant="primary"
            onClick={() => {
              const mid = planSurvey([s.id]);
              if (!mid) return;
              toast.success(t("toast.planned", { code: useApp.getState().missions.find((m) => m.id === mid)?.code ?? "" }));
              nav(`/missions?id=${mid}`);
            }}
          >
            <Navigation className="size-4" />
            {t("signal.plan")}
          </Button>
        )}
        {st.status === "SURVEY_PLANNED" && mission && (
          <Button variant="primary" onClick={() => nav(`/missions?id=${mission.id}`)}>
            <Navigation className="size-4" />
            {t("signal.toMission", { code: mission.code })}
          </Button>
        )}
        {st.status === "CONFIRMED" && (
          <Button
            variant="primary"
            onClick={() => {
              send(s.id);
              toast.success(t("toast.sent", { code: s.code }));
            }}
          >
            <Send className="size-4" />
            {t("signal.send", { to: routed })}
          </Button>
        )}
      </div>
    </Modal>
  );
}
