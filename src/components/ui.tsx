import { X } from "lucide-react";
import { useEffect, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "ai";
export function Button({ variant = "secondary", size = "md", className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" }) {
  return (
    <button
      {...p}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" ? "h-8 px-3 text-xs" : "h-9 px-4 text-sm",
        variant === "primary" && "bg-primary text-primary-foreground hover:bg-primary-hover",
        variant === "secondary" && "border border-border-strong bg-surface-2 text-foreground hover:bg-surface-3",
        variant === "ghost" && "text-muted hover:bg-surface-2 hover:text-foreground",
        variant === "danger" && "border border-danger/40 bg-danger-soft text-red-300 hover:bg-danger/20",
        variant === "ai" && "border border-ai/40 bg-ai/10 text-ai hover:bg-ai/20",
        className,
      )}
    />
  );
}

export function Card({ className, children, title, action }: { className?: string; children: ReactNode; title?: ReactNode; action?: ReactNode }) {
  return (
    <section className={cn("rounded-lg border border-border bg-surface", className)}>
      {title && (
        <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">{title}</h2>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

const TONES = {
  neutral: "border-border-strong bg-surface-2 text-muted",
  primary: "border-primary/40 bg-primary-soft text-green-300",
  ai: "border-ai/40 bg-ai/10 text-ai",
  danger: "border-red-500/50 bg-red-500/15 text-red-300",
  warning: "border-warning/40 bg-warning-soft text-amber-300",
  info: "border-info/40 bg-info-soft text-sky-300",
  ok: "border-emerald-500/50 bg-emerald-500/15 text-emerald-300",
} as const;
export type Tone = keyof typeof TONES;

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded border px-1.5 py-0.5 text-[11px] font-medium", TONES[tone], className)}>{children}</span>;
}

/** KPI card. "good" (green) and "bad" (red) colour the whole card for clear outcomes; the rest tint the value only. */
export function Kpi({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "ai" | "warn" | "ok" | "good" | "bad" }) {
  return (
    <div className={cn("rounded-lg border p-4", tone === "good" ? "border-emerald-500/50 bg-emerald-500/10" : tone === "bad" ? "border-red-500/50 bg-red-500/10" : "border-border bg-surface")}>
      <div className={cn("text-xs", tone === "good" ? "text-emerald-200/80" : tone === "bad" ? "text-red-200/80" : "text-muted")}>{label}</div>
      <div
        className={cn(
          "mt-1 text-2xl font-semibold tabular-nums",
          tone === "ai" && "text-ai",
          tone === "warn" && "text-amber-300",
          (tone === "ok" || tone === "good") && "text-emerald-300",
          tone === "bad" && "text-red-300",
        )}
      >
        {value}
      </div>
      {hint && <div className="mt-1 text-[11px] text-subtle">{hint}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4 pt-10 backdrop-blur-sm" onMouseDown={onClose}>
      <div role="dialog" aria-modal className={cn("w-full rounded-xl border border-border-strong bg-surface shadow-2xl", wide ? "max-w-5xl" : "max-w-xl")} onMouseDown={(e) => e.stopPropagation()}>
        <header className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <h2 className="text-base font-semibold">{title}</h2>
          <button aria-label="close" className="rounded p-1 text-muted hover:bg-surface-2 hover:text-foreground" onClick={onClose}>
            <X className="size-4" />
          </button>
        </header>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; className?: string }) {
  return (
    <div className={cn("inline-flex rounded-md border border-border-strong bg-surface-2 p-0.5", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn("rounded px-2.5 py-1 text-xs font-medium transition-colors", value === o.value ? "bg-primary text-primary-foreground" : "text-muted hover:text-foreground")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border/60 py-2 text-sm last:border-0">
      <span className="text-muted">{label}</span>
      <span className="text-right font-medium">{children}</span>
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Img({ src, alt, className, label, empty }: { src: string | null | undefined; alt: string; className?: string; label?: ReactNode; empty?: boolean }) {
  return (
    <figure className={cn("relative overflow-hidden rounded-md border border-border bg-surface-3", className)}>
      {src ? <img src={src} alt={alt} className="h-full w-full object-cover" /> : <div className={cn("flex h-full min-h-24 items-center justify-center text-xs text-subtle", !empty && "animate-pulse bg-surface-2")}>{empty ? "" : "…"}</div>}
      {label && <figcaption className="absolute inset-x-0 bottom-0 bg-black/65 px-2 py-1 text-[11px] text-white/90">{label}</figcaption>}
    </figure>
  );
}
