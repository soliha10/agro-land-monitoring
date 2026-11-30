/**
 * Season report for the massif and the hand-over of layers to U-Maps (mock integration: the MVP
 * records what would be published; it does not call the real platform).
 */
import { FileDown, Printer, Share2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { SIGNAL_TYPES } from "@/components/domain";
import { Badge, Button, Card, PageHeader } from "@/components/ui";
import { getWorld } from "@/data/world";
import { useFormat, useT, type TKey } from "@/i18n";
import { cn } from "@/lib/cn";
import { toLngLat } from "@/lib/geo";
import { useApp } from "@/store/app";

const LAYERS: TKey[] = ["rep.layer.parcels", "rep.layer.orthos", "rep.layer.signals", "rep.layer.irrigation"];

export function Reports() {
  const t = useT();
  const f = useFormat();
  const w = getWorld();
  const signals = useApp((s) => s.signals);
  const missions = useApp((s) => s.missions);
  const exports = useApp((s) => s.exports);
  const exportToUMaps = useApp((s) => s.exportToUMaps);
  const [layers, setLayers] = useState<TKey[]>(LAYERS);

  const rows = [1, 2, 3].map((sc) => {
    const list = w.signals.filter((s) => s.scenario === sc);
    const by = (st: string[]) => list.filter((s) => st.includes(signals[s.id].status)).length;
    return { sc, total: list.length, open: by(["NEW", "SURVEY_PLANNED", "SURVEYED"]), confirmed: by(["CONFIRMED", "SENT"]), rejected: by(["REJECTED"]), sent: by(["SENT"]) };
  });
  const unused = w.signals
    .filter((s) => s.type === "UNUSED_LAND" && ["CONFIRMED", "SENT"].includes(signals[s.id].status))
    .map((s) => ({ s, p: w.parcels.find((p) => p.id === s.parcelId)! }));
  const published = missions.filter((m) => m.status === "PUBLISHED");

  const geojson = () => {
    const fc = {
      type: "FeatureCollection",
      name: "agro_land_signals_DEMO",
      features: w.signals.map((s) => ({
        type: "Feature",
        properties: { code: s.code, type: s.type, scenario: s.scenario, status: signals[s.id].status, sat_confidence: s.satConfidence, parcel: w.parcels.find((p) => p.id === s.parcelId)?.cadastral ?? null, demo: true },
        geometry: { type: "Polygon", coordinates: [[...s.contour, s.contour[0]].map(toLngLat)] },
      })),
    };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(fc, null, 1)], { type: "application/geo+json" }));
    a.download = "agro_land_signals_DEMO.geojson";
    a.click();
  };

  return (
    <div className="p-6">
      <PageHeader
        title={t("rep.title")}
        subtitle={t("rep.subtitle")}
        actions={
          <>
            <Button onClick={geojson}>
              <FileDown className="size-4" />
              GeoJSON
            </Button>
            <Button onClick={() => window.print()}>
              <Printer className="size-4" />
              {t("rep.pdf")}
            </Button>
          </>
        }
      />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          <Card title={t("rep.byScenario")}>
            <table className="w-full text-sm">
              <thead className="text-left text-[11px] uppercase tracking-wide text-muted">
                <tr className="border-b border-border">
                  <th className="px-4 py-2.5 font-medium">{t("rep.scenario")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("rep.total")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("rep.open")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("rep.confirmed")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("rep.rejected")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("rep.sent")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.sc} className="border-b border-border/60 last:border-0">
                    <td className="px-4 py-3">{t(`scenario.${r.sc}` as TKey)}</td>
                    <td className="px-4 py-3 tabular-nums">{r.total}</td>
                    <td className={cn("px-4 py-3 tabular-nums", r.open > 0 && "text-red-300")}>{r.open}</td>
                    <td className={cn("px-4 py-3 tabular-nums", r.confirmed > 0 && "text-red-300")}>{r.confirmed}</td>
                    <td className="px-4 py-3 tabular-nums">{r.rejected}</td>
                    <td className={cn("px-4 py-3 tabular-nums", r.sent > 0 && "text-emerald-300")}>{r.sent}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <Card title={t("rep.types")}>
            <div className="grid grid-cols-2 gap-px bg-border md:grid-cols-4">
              {SIGNAL_TYPES.map((ty) => (
                <div key={ty} className="bg-surface p-3">
                  <div className="text-[11px] text-muted">{t(`signalType.${ty}` as TKey)}</div>
                  <div className="text-lg font-semibold tabular-nums">{w.signals.filter((s) => s.type === ty).length}</div>
                </div>
              ))}
            </div>
          </Card>
          <Card title={t("rep.unused")}>
            {unused.length === 0 ? (
              <p className="p-4 text-sm text-subtle">{t("rep.unusedNone")}</p>
            ) : (
              <ul className="divide-y divide-border/60 text-sm">
                {unused.map(({ s, p }) => (
                  <li key={s.id} className="flex justify-between px-4 py-2.5">
                    <span className="font-mono text-xs">{p.cadastral}</span>
                    <span className="text-muted">
                      {f.num(p.areaHa, 2)} {t("unit.ha")} · {s.code}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title={t("rep.surveys")}>
            <ul className="divide-y divide-border/60 text-sm">
              {published.map((m) => (
                <li key={m.id} className="flex justify-between px-4 py-2.5">
                  <span className="font-mono text-xs">{m.code}</span>
                  <span className="text-muted">
                    {t(`purpose.${m.purpose}` as TKey)} · {f.num(m.areaHa, 1)} {t("unit.ha")} · {f.date(m.finishedAt!)}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
          <p className="text-[11px] text-subtle">{t("rep.note")}</p>
        </div>
        <div className="space-y-5 print:hidden">
          <Card title={t("rep.umaps")}>
            <div className="space-y-2 p-4 text-sm">
              <p className="text-xs leading-snug text-muted">{t("rep.umapsHint")}</p>
              {LAYERS.map((k) => (
                <label key={k} className="flex items-center gap-2">
                  <input type="checkbox" className="accent-green-600" checked={layers.includes(k)} onChange={(e) => setLayers(e.target.checked ? [...layers, k] : layers.filter((x) => x !== k))} />
                  {t(k)}
                </label>
              ))}
              <Button
                variant="primary"
                className="mt-2 w-full"
                disabled={!layers.length}
                onClick={() => {
                  exportToUMaps(layers.map((k) => t(k)));
                  toast.success(t("toast.umaps", { n: layers.length }));
                }}
              >
                <Share2 className="size-4" />
                {t("rep.send")}
              </Button>
              <Badge tone="warning">{t("rep.mock")}</Badge>
            </div>
          </Card>
          <Card title={t("rep.history")}>
            {exports.length === 0 ? (
              <p className="p-4 text-sm text-subtle">{t("rep.noHistory")}</p>
            ) : (
              <ul className="divide-y divide-border/60 text-sm">
                {exports.map((x) => (
                  <li key={x.id} className="px-4 py-2.5">
                    <div className="text-xs text-muted">{f.dateTime(x.at)}</div>
                    <div>{x.layers.join(", ")}</div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
