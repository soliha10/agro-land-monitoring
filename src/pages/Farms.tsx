import { ChevronDown, ChevronRight } from "lucide-react";
import { Fragment, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Badge, Card, PageHeader } from "@/components/ui";
import type { Cover } from "@/data/types";
import { getWorld } from "@/data/world";
import { useFormat, useT, type TKey } from "@/i18n";
import { isMismatch } from "@/map/TerritoryMap";
import { useApp } from "@/store/app";

export function Farms() {
  const t = useT();
  const f = useFormat();
  const nav = useNavigate();
  const w = getWorld();
  const signals = useApp((s) => s.signals);
  const [open, setOpen] = useState<string | null>(null);

  return (
    <div className="p-6">
      <PageHeader title={t("farms.title")} subtitle={t("farms.subtitle")} />
      <Card>
        <table className="w-full text-sm">
          <thead className="text-left text-[11px] uppercase tracking-wide text-muted">
            <tr className="border-b border-border">
              <th className="w-8" />
              <th className="px-4 py-2.5 font-medium">{t("farms.name")}</th>
              <th className="px-4 py-2.5 font-medium">{t("farms.parcels")}</th>
              <th className="px-4 py-2.5 font-medium">{t("farms.area")}</th>
              <th className="px-4 py-2.5 font-medium">{t("farms.crops")}</th>
              <th className="px-4 py-2.5 font-medium">{t("farms.mismatch")}</th>
              <th className="px-4 py-2.5 font-medium">{t("farms.signals")}</th>
            </tr>
          </thead>
          <tbody>
            {w.farms.map((farm) => {
              const parcels = w.parcels.filter((p) => p.farmId === farm.id);
              const crops = new Map<Cover, number>();
              for (const p of parcels) crops.set(p.cover[2026], (crops.get(p.cover[2026]) ?? 0) + p.areaHa);
              const mism = parcels.filter(isMismatch).length;
              const sig = w.signals.filter((s) => parcels.some((p) => p.id === s.parcelId) && signals[s.id].status !== "REJECTED").length;
              const isOpen = open === farm.id;
              return (
                <Fragment key={farm.id}>
                  <tr onClick={() => setOpen(isOpen ? null : farm.id)} className="cursor-pointer border-b border-border/60 hover:bg-surface-2">
                    <td className="pl-3 text-muted">{isOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}</td>
                    <td className="px-4 py-3 font-medium">{t("farm.name", { name: farm.name })}</td>
                    <td className="px-4 py-3 tabular-nums">{parcels.length}</td>
                    <td className="px-4 py-3 tabular-nums">{f.num(farm.areaHa, 1)} {t("unit.ha")}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {[...crops.entries()].sort((a, b) => b[1] - a[1]).map(([c, a]) => (
                          <Badge key={c}>
                            {t(`cover.${c}` as TKey)} {f.num(a, 0)}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3">{mism ? <Badge tone="danger">{mism}</Badge> : <span className="text-subtle">0</span>}</td>
                    <td className="px-4 py-3">{sig ? <Badge tone="danger">{sig}</Badge> : <span className="text-subtle">0</span>}</td>
                  </tr>
                  {isOpen && (
                    <tr className="border-b border-border bg-surface-2/60">
                      <td />
                      <td colSpan={6} className="px-4 py-3">
                        <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
                          {parcels.map((p) => (
                            <button key={p.id} onClick={() => nav(`/map?parcel=${p.id}`)} className="flex items-center justify-between rounded-md border border-border bg-surface px-3 py-2 text-left text-xs hover:border-primary/50">
                              <span className="font-mono">{p.cadastral}</span>
                              <span className="text-muted">
                                {f.num(p.areaHa, 1)} {t("unit.ha")} · {t(`cover.${p.declared}` as TKey)}
                                {isMismatch(p) && <span className="text-ai"> → {t(`cover.${p.cover[2026]}` as TKey)}</span>}
                              </span>
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </Card>
      <p className="mt-3 text-[11px] text-subtle">{t("farms.note")}</p>
    </div>
  );
}
