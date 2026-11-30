/**
 * Geospatial services portal (public): a citizen or organisation orders data for a parcel.
 * Fresh survey data → issued at once; no fresh data → the platform creates a flight task.
 */
import { Box, CheckCircle2, Download, FileImage, Layers, LogIn, Mountain, Navigation } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useRaster } from "@/components/domain";
import { Badge, Button, Card, PageHeader } from "@/components/ui";
import type { Parcel } from "@/data/types";
import { getWorld } from "@/data/world";
import { useFormat, useT, type TKey } from "@/i18n";
import { centroid, expand, pointInPoly, rectPoly } from "@/lib/geo";
import { cn } from "@/lib/cn";
import { crop } from "@/render/imagery";
import { FRESH_DAYS, useApp, type Product, type ServiceRequest } from "@/store/app";

const PRODUCTS: { id: Product; icon: typeof Layers }[] = [
  { id: "ORTHO", icon: FileImage },
  { id: "EXTRACT", icon: Layers },
  { id: "DSM", icon: Mountain },
  { id: "MODEL3D", icon: Box },
];

export function PortalPublic() {
  const t = useT();
  return (
    <div className="min-h-full">
      <header className="flex h-14 items-center gap-3 border-b border-border bg-surface px-6">
        <img src="/favicon.svg" alt="" className="size-7" />
        <span className="font-semibold">{t("portal.brand")}</span>
        <Badge tone="warning">{t("app.demoData")}</Badge>
        <div className="flex-1" />
        <LanguageSwitcher />
        <Link to="/" className="flex items-center gap-1.5 text-sm text-green-300 hover:underline">
          <LogIn className="size-4" />
          {t("portal.staff")}
        </Link>
      </header>
      <div className="mx-auto max-w-5xl">
        <Portal />
      </div>
    </div>
  );
}

export function Portal() {
  const t = useT();
  const w = getWorld();
  const createRequest = useApp((s) => s.createRequest);
  const requests = useApp((s) => s.requests);
  const [q, setQ] = useState("");
  const [parcel, setParcel] = useState<Parcel | null>(null);
  const [product, setProduct] = useState<Product>("ORTHO");
  const [last, setLast] = useState<string | null>(null);
  const matches = useMemo(() => (q.trim().length >= 3 ? w.parcels.filter((p) => p.cadastral.includes(q.trim())).slice(0, 6) : []), [q, w]);
  const missions = useApp((s) => s.missions);
  // One parcel with a fresh drone survey (issued at once) and one without (needs a flight task).
  const examples = useMemo(() => {
    const cutoff = Date.now() - FRESH_DAYS * 86_400_000;
    const fresh = missions.filter((m) => m.status === "PUBLISHED" && Date.parse(m.finishedAt ?? "") >= cutoff);
    const covered = (p: Parcel) => fresh.some((m) => pointInPoly(centroid(p.poly), rectPoly(m.rect)));
    return [w.parcels.find(covered), w.parcels.find((p) => p.id === w.signals[0].parcelId && !covered(p))].filter((p): p is Parcel => !!p);
  }, [missions, w]);

  return (
    <div className="p-6">
      <PageHeader title={t("portal.title")} subtitle={t("portal.subtitle")} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_380px]">
        <Card title={t("portal.order")}>
          <div className="space-y-5 p-4">
            <div>
              <div className="mb-1.5 text-sm font-medium">1. {t("portal.step1")}</div>
              <input
                value={parcel ? parcel.cadastral : q}
                onChange={(e) => {
                  setParcel(null);
                  setQ(e.target.value);
                }}
                placeholder="00:06:03:01:0012"
                className="h-10 w-full rounded-md border border-border-strong bg-surface-2 px-3 font-mono text-sm"
              />
              {!parcel && matches.length > 0 && (
                <ul className="mt-1 overflow-hidden rounded-md border border-border-strong">
                  {matches.map((p) => (
                    <li key={p.id}>
                      <button className="flex w-full justify-between px-3 py-2 text-left text-sm hover:bg-surface-2" onClick={() => setParcel(p)}>
                        <span className="font-mono">{p.cadastral}</span>
                        <span className="text-xs text-muted">{t(`cat.${p.category}` as TKey)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {!parcel && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                  {t("portal.examples")}
                  {examples.map((p) => (
                    <button key={p.id} className="rounded border border-border-strong px-2 py-0.5 font-mono hover:text-foreground" onClick={() => setParcel(p)}>
                      {p.cadastral}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div>
              <div className="mb-1.5 text-sm font-medium">2. {t("portal.step2")}</div>
              <div className="grid grid-cols-2 gap-2">
                {PRODUCTS.map((p) => (
                  <button key={p.id} onClick={() => setProduct(p.id)} className={cn("flex items-start gap-3 rounded-lg border p-3 text-left", product === p.id ? "border-primary bg-primary-soft" : "border-border bg-surface-2 hover:border-border-strong")}>
                    <p.icon className="mt-0.5 size-5 text-green-300" />
                    <span>
                      <span className="block text-sm font-medium">{t(`product.${p.id}` as TKey)}</span>
                      <span className="block text-xs text-muted">{t(`productHint.${p.id}` as TKey)}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-1.5 text-sm font-medium">3. {t("portal.step3")}</div>
              <p className="mb-3 text-xs text-muted">{t("portal.freshRule", { d: FRESH_DAYS })}</p>
              <Button
                variant="primary"
                disabled={!parcel}
                onClick={() => {
                  if (!parcel) return;
                  setLast(createRequest(parcel.id, product).id);
                }}
              >
                <Navigation className="size-4" />
                {t("portal.submit")}
              </Button>
              <p className="mt-2 text-[11px] text-subtle">{t("portal.tariff")}</p>
            </div>
          </div>
        </Card>
        <Card title={t("portal.requests")}>
          {requests.length === 0 ? (
            <p className="p-4 text-sm text-subtle">{t("portal.noRequests")}</p>
          ) : (
            <ul className="divide-y divide-border/60">
              {requests.map((r) => (
                <RequestItem key={r.id} r={r} highlight={r.id === last} />
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

const STEPS: ServiceRequest["status"][] = ["RECEIVED", "FLIGHT_TASK", "PROCESSING", "READY"];

function RequestItem({ r, highlight }: { r: ServiceRequest; highlight: boolean }) {
  const t = useT();
  const f = useFormat();
  const w = getWorld();
  const parcel = w.parcels.find((p) => p.id === r.parcelId)!;
  const mission = useApp((s) => s.missions.find((m) => m.id === r.missionId));
  const staff = useApp((s) => !!s.user);
  const status: ServiceRequest["status"] = r.status === "READY" ? "READY" : mission && ["PROCESSING", "LANDING"].includes(mission.status) ? "PROCESSING" : r.status;
  const ready = status === "READY" && mission;
  const raster = useRaster(ready && (r.product === "ORTHO" || r.product === "EXTRACT") ? { ortho: mission.rect } : null);
  const download = () => {
    if (!raster) return;
    const url = crop(raster, expand(parcel.rect, 10), 1600);
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = `${r.code}_${parcel.cadastral.replaceAll(":", "-")}_DEMO.jpg`;
    a.click();
  };
  return (
    <li className={cn("p-4", highlight && "bg-primary-soft/40")}>
      <div className="flex items-center justify-between">
        <span className="font-mono text-sm font-semibold">{r.code}</span>
        <span className="text-[11px] text-subtle">{f.dateTime(r.createdAt)}</span>
      </div>
      <div className="mt-0.5 text-xs text-muted">
        {t(`product.${r.product}` as TKey)} · <span className="font-mono">{parcel.cadastral}</span>
      </div>
      <ol className="mt-2 flex flex-wrap gap-1 text-[11px]">
        {STEPS.filter((s) => s !== "FLIGHT_TASK" || !r.freshFrom).map((s) => (
          <li key={s} className={cn("rounded-full border px-2 py-0.5", STEPS.indexOf(s) <= STEPS.indexOf(status) ? "border-primary/50 bg-primary-soft text-green-200" : "border-border text-subtle")}>
            {t(`req.${s}` as TKey)}
          </li>
        ))}
      </ol>
      {r.freshFrom ? (
        <p className="mt-2 text-xs text-green-300">{t("portal.fresh", { date: f.date(r.freshFrom) })}</p>
      ) : (
        <p className="mt-2 text-xs text-muted">{t("portal.flightTask", { code: mission?.code ?? "" })}</p>
      )}
      {ready && (
        <div className="mt-2">
          {r.product === "ORTHO" || r.product === "EXTRACT" ? (
            <Button size="sm" onClick={download} disabled={!raster}>
              <Download className="size-4" />
              {t("portal.download")}
            </Button>
          ) : staff ? (
            <Link to={`/viewer?mission=${mission.id}`} className="inline-flex h-8 items-center gap-2 rounded-md border border-border-strong bg-surface-2 px-3 text-xs font-medium hover:bg-surface-3">
              <Box className="size-4" />
              {t("portal.open3d")}
            </Link>
          ) : (
            <span className="flex items-center gap-1.5 text-xs text-muted">
              <CheckCircle2 className="size-4 text-green-400" />
              {t("portal.readyStaff")}
            </span>
          )}
        </div>
      )}
    </li>
  );
}
