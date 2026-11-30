import { LOCALES, useLocaleStore } from "@/i18n";
import { cn } from "@/lib/cn";

const NAMES = { ru: "Русский", uz: "O'zbekcha", en: "English" } as const;

export function LanguageSwitcher({ className }: { className?: string }) {
  const { locale, set } = useLocaleStore();
  return (
    <div role="radiogroup" className={cn("inline-flex rounded-md border border-border-strong bg-surface-2 p-0.5", className)}>
      {LOCALES.map((l) => (
        <button
          key={l}
          role="radio"
          aria-checked={locale === l}
          aria-label={NAMES[l]}
          onClick={() => set(l)}
          className={cn("rounded px-2 py-0.5 text-[11px] font-semibold uppercase", locale === l ? "bg-primary text-primary-foreground" : "text-muted hover:text-foreground")}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
