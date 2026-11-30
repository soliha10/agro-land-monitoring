import { useCallback } from "react";
import { create } from "zustand";
import type { Loc, Locale } from "@/data/types";
import { en } from "./en";
import { ru } from "./ru";
import { uz } from "./uz";

export type TKey = keyof typeof ru;
export type Dict = Record<TKey, string>;
const DICTS: Record<Locale, Dict> = { ru, uz, en };
export const LOCALES: Locale[] = ["ru", "uz", "en"];
const KEY = "alm.locale";

function initial(): Locale {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "ru" || v === "uz" || v === "en") return v;
  } catch {
    /* private mode */
  }
  return "ru";
}

export const useLocaleStore = create<{ locale: Locale; set: (l: Locale) => void }>((set) => ({
  locale: initial(),
  set: (locale) => {
    try {
      localStorage.setItem(KEY, locale);
    } catch {
      /* ignore */
    }
    document.documentElement.lang = locale;
    set({ locale });
  },
}));

export const getLocale = () => useLocaleStore.getState().locale;
export const intlLocale = (l: Locale) => (l === "ru" ? "ru-RU" : l === "uz" ? "uz-Latn-UZ" : "en-GB");

export function translate(locale: Locale, key: TKey, params?: Record<string, string | number>): string {
  let s = DICTS[locale][key] ?? ru[key] ?? key;
  if (params) for (const [k, v] of Object.entries(params)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

export function useT() {
  const locale = useLocaleStore((s) => s.locale);
  return useCallback((key: TKey, params?: Record<string, string | number>) => translate(locale, key, params), [locale]);
}

export function useLocale() {
  return useLocaleStore((s) => s.locale);
}

export function useL() {
  const locale = useLocale();
  return useCallback((v: Loc) => v[locale], [locale]);
}

// Browsers ship no Uzbek month names (ICU prints "M06"), so Uzbek dates are formatted here.
const UZ_MONTHS = ["yan", "fev", "mar", "apr", "may", "iyn", "iyl", "avg", "sen", "okt", "noy", "dek"];
const pad = (n: number) => String(n).padStart(2, "0");

export function useFormat() {
  const locale = useLocale();
  const uz = locale === "uz";
  const il = intlLocale(locale);
  return {
    num: (v: number, digits = 0) => v.toLocaleString(uz ? "ru-RU" : il, { maximumFractionDigits: digits, minimumFractionDigits: digits }),
    date: (iso: string) => {
      const d = new Date(iso);
      return uz ? `${pad(d.getDate())} ${UZ_MONTHS[d.getMonth()]}. ${d.getFullYear()}` : d.toLocaleDateString(il, { day: "2-digit", month: "short", year: "numeric" });
    },
    dateTime: (iso: string) => {
      const d = new Date(iso);
      return uz ? `${pad(d.getDate())} ${UZ_MONTHS[d.getMonth()]}., ${pad(d.getHours())}:${pad(d.getMinutes())}` : d.toLocaleString(il, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
    },
    time: (iso: string) => new Date(iso).toLocaleTimeString(uz ? "ru-RU" : il, { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
  };
}
