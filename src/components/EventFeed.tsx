import { useNavigate } from "react-router-dom";
import { useFormat, useT } from "@/i18n";
import { cn } from "@/lib/cn";
import { useApp } from "@/store/app";

const DOT = { ai: "bg-ai", ok: "bg-emerald-400", warn: "bg-red-400", info: "bg-sky-400" } as const;

export function EventFeed({ limit = 8, className }: { limit?: number; className?: string }) {
  const t = useT();
  const f = useFormat();
  const nav = useNavigate();
  const events = useApp((s) => s.events).slice(0, limit);
  if (!events.length) return <p className="p-4 text-sm text-subtle">{t("common.noEvents")}</p>;
  return (
    <ul className={cn("divide-y divide-border/60", className)}>
      {events.map((e) => (
        <li key={e.id}>
          <button disabled={!e.link} onClick={() => e.link && nav(e.link)} className="flex w-full items-start gap-3 px-4 py-2.5 text-left hover:bg-surface-2 disabled:hover:bg-transparent">
            <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", DOT[e.tone ?? "info"])} />
            <span className="flex-1 text-sm leading-snug">{t(e.key, e.params)}</span>
            <span className="shrink-0 text-[11px] tabular-nums text-subtle">{f.dateTime(e.at)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
