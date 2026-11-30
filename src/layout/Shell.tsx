import { Box, Columns2, FileText, Globe, LayoutDashboard, LogOut, Map, Navigation, RotateCcw, ScanSearch, Tractor, Droplets, Clapperboard } from "lucide-react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { Badge } from "@/components/ui";
import { useT, type TKey } from "@/i18n";
import { cn } from "@/lib/cn";
import { activeMission, useApp } from "@/store/app";
import { useDemo } from "@/demo/demo";

const NAV: { section: TKey; items: { to: string; key: TKey; icon: typeof Map }[] }[] = [
  {
    section: "nav.sec.monitoring",
    items: [
      { to: "/", key: "nav.overview", icon: LayoutDashboard },
      { to: "/map", key: "nav.map", icon: Map },
      { to: "/changes", key: "nav.changes", icon: Columns2 },
      { to: "/signals", key: "nav.signals", icon: ScanSearch },
      { to: "/missions", key: "nav.missions", icon: Navigation },
      { to: "/viewer", key: "nav.viewer", icon: Box },
    ],
  },
  {
    section: "nav.sec.sectors",
    items: [
      { to: "/irrigation", key: "nav.irrigation", icon: Droplets },
      { to: "/farms", key: "nav.farms", icon: Tractor },
    ],
  },
  {
    section: "nav.sec.services",
    items: [
      { to: "/portal", key: "nav.portal", icon: Globe },
      { to: "/reports", key: "nav.reports", icon: FileText },
    ],
  },
];

export function Shell() {
  const t = useT();
  const nav = useNavigate();
  const user = useApp((s) => s.user)!;
  const logout = useApp((s) => s.logout);
  const reset = useApp((s) => s.reset);
  const mission = useApp((s) => activeMission(s.missions));
  const newCount = useApp((s) => Object.values(s.signals).filter((v) => v.status === "NEW" || v.status === "SURVEYED").length);
  const demo = useDemo();

  return (
    <div className="flex h-full">
      <aside className="flex w-60 shrink-0 flex-col border-r border-border bg-surface print:hidden">
        <div className="flex items-center gap-2.5 px-4 py-4">
          <img src="/favicon.svg" alt="" className="size-8" />
          <div className="leading-tight">
            <div className="text-[13px] font-bold tracking-wide">AGRO & LAND</div>
            <div className="text-[10px] text-muted">{t("app.tagline")}</div>
          </div>
        </div>
        <nav className="flex-1 space-y-4 overflow-y-auto px-2 py-2">
          {NAV.map((s) => (
            <div key={s.section}>
              <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-subtle">{t(s.section)}</div>
              {s.items.map((i) => (
                <NavLink
                  key={i.to}
                  to={i.to}
                  end={i.to === "/"}
                  className={({ isActive }) => cn("flex items-center gap-2.5 rounded-md px-3 py-2 text-sm", isActive ? "bg-primary-soft text-green-200" : "text-muted hover:bg-surface-2 hover:text-foreground")}
                >
                  <i.icon className="size-4" />
                  <span className="flex-1">{t(i.key)}</span>
                  {i.to === "/signals" && newCount > 0 && <span className="rounded bg-ai/20 px-1.5 text-[10px] font-semibold text-ai">{newCount}</span>}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="border-t border-border p-3 text-[10px] leading-relaxed text-subtle">{t("app.footer")}</div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-surface/80 px-5 print:hidden">
          <Badge tone="warning">{t("app.demoData")}</Badge>
          <Badge tone="ai">{t("app.synthetic")}</Badge>
          {mission && (
            <button onClick={() => nav("/missions")} className="flex items-center gap-2 rounded-md border border-primary/40 bg-primary-soft px-2.5 py-1 text-xs text-green-200">
              <span className="size-2 animate-pulse rounded-full bg-green-400" />
              {mission.code} · {t(`mstatus.${mission.status}` as TKey)}
              {mission.status === "FLYING" && ` ${Math.round(mission.progress * 100)}%`}
            </button>
          )}
          <div className="flex-1" />
          <LanguageSwitcher />
          <button
            onClick={() => (demo.running ? demo.stop() : demo.start())}
            className={cn("flex h-8 items-center gap-2 rounded-md px-3 text-xs font-semibold", demo.running ? "bg-danger text-white" : "bg-primary text-primary-foreground hover:bg-primary-hover")}
          >
            <Clapperboard className="size-4" />
            {demo.running ? t("demo.stop") : t("demo.start")}
          </button>
          <div className="flex items-center gap-2 border-l border-border pl-3">
            <div className="flex size-8 items-center justify-center rounded-full bg-surface-3 text-xs font-semibold">{user.name.split(" ").map((p) => p[0]).join("")}</div>
            <div className="leading-tight">
              <div className="text-sm font-medium">{user.name}</div>
              <div className="text-[11px] text-muted">{t(`role.${user.role}` as TKey)}</div>
            </div>
            <button
              title={t("app.reset")}
              aria-label={t("app.reset")}
              className="ml-1 rounded p-1.5 text-muted hover:bg-surface-2 hover:text-foreground"
              onClick={() => {
                reset();
                toast.success(t("app.resetDone"));
              }}
            >
              <RotateCcw className="size-4" />
            </button>
            <button title={t("app.logout")} aria-label={t("app.logout")} className="rounded p-1.5 text-muted hover:bg-surface-2 hover:text-foreground" onClick={logout}>
              <LogOut className="size-4" />
            </button>
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
