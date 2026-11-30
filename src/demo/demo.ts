import { create } from "zustand";
import type { TKey } from "@/i18n";

export interface Caption {
  step: number;
  title: TKey;
  text: TKey;
}

/** The live "Now:" line. `step` is a key translated into the {step} parameter (a processing step). */
export interface Live {
  key: TKey;
  params?: Record<string, string | number>;
  step?: TKey;
}

interface DemoState {
  running: boolean;
  caption: Caption | null;
  live: Live | null;
  /** Swipe position driven by the demo on the change-control page (percent), or null. */
  split: number | null;
  start: () => void;
  stop: () => void;
  set: (p: Partial<Pick<DemoState, "caption" | "live" | "split">>) => void;
}

export const useDemo = create<DemoState>((set) => ({
  running: false,
  caption: null,
  live: null,
  split: null,
  start: () => set({ running: true, caption: null, live: null, split: null }),
  stop: () => set({ running: false, caption: null, live: null, split: null }),
  set: (p) => set(p),
}));

export const DEMO_STEPS = 6;
