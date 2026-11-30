/**
 * Client-side mock backend: workflow state of signals, drone missions, geoservice requests and the
 * event log. Persisted in localStorage so the demo survives reloads; "reset" restores the seed.
 * The territory itself (parcels, imagery) is regenerated deterministically and never stored.
 */
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { ACCOUNTS, DEMO_LOGIN, DEMO_PASSWORD, type Account } from "@/data/accounts";
import type { SignalStatus } from "@/data/types";
import { getWorld } from "@/data/world";
import { centroid, pointInPoly, rectPoly, type Rect, type XY } from "@/lib/geo";
import type { TKey } from "@/i18n";
import { fullPath, missionStats, simSpeed, PARAMS } from "@/sim/plan";

export type Actor = "ai-sat" | "ai-drone" | "system" | string;

export interface HistoryItem {
  at: string;
  status: SignalStatus;
  actor: Actor;
  comment?: string;
}

export interface SignalState {
  status: SignalStatus;
  history: HistoryItem[];
  missionId?: string;
  comment?: string;
}

export type MissionStatus = "PLANNED" | "PREFLIGHT" | "FLYING" | "LANDING" | "PROCESSING" | "PUBLISHED";
export type MissionPurpose = "SIGNAL" | "CORRIDOR" | "PORTAL" | "AREA";

export interface Mission {
  id: string;
  code: string;
  purpose: MissionPurpose;
  signalIds: string[];
  requestId?: string;
  rect: Rect;
  corridor?: XY[];
  path: XY[];
  status: MissionStatus;
  /** Share of the flight path flown (0..1). */
  progress: number;
  /** Seconds spent in the current phase (preflight, landing, processing). */
  phaseT: number;
  speedup: number;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  photos: number;
  lengthKm: number;
  areaHa: number;
}

export type Product = "ORTHO" | "DSM" | "MODEL3D" | "EXTRACT";
export type RequestStatus = "RECEIVED" | "FLIGHT_TASK" | "PROCESSING" | "READY";
export interface ServiceRequest {
  id: string;
  code: string;
  parcelId: string;
  product: Product;
  status: RequestStatus;
  missionId?: string;
  createdAt: string;
  readyAt?: string;
  freshFrom?: string;
}

export interface EventItem {
  id: string;
  at: string;
  key: TKey;
  params?: Record<string, string | number>;
  tone?: "ai" | "ok" | "warn" | "info";
  link?: string;
}

export interface UMapsExport {
  id: string;
  at: string;
  layers: string[];
  signals: number;
}

export const PREFLIGHT_S = 3;
export const LANDING_S = 2;
export const PROCESSING_S = 9;
/** Processing steps shown while a mission is PROCESSING (equal shares of PROCESSING_S). */
export const PROC_STEPS: TKey[] = ["proc.upload", "proc.rtk", "proc.at", "proc.cloud", "proc.dsm", "proc.ortho", "proc.ai"];
export const FRESH_DAYS = 180;

interface State {
  user: Account | null;
  signals: Record<string, SignalState>;
  missions: Mission[];
  requests: ServiceRequest[];
  events: EventItem[];
  exports: UMapsExport[];
  seq: number;
  /** Simulation time multiplier (the demo mode runs missions faster). Not persisted. */
  timeScale: number;
  setTimeScale: (v: number) => void;
  login: (username: string, email: string, password: string) => boolean;
  logout: () => void;
  planSurvey: (signalIds: string[]) => string | null;
  planCorridor: (canalLine: XY[], rect: Rect, signalIds: string[]) => string;
  planArea: (rect: Rect) => string;
  startMission: (id: string) => void;
  tick: (dt: number) => void;
  decide: (signalId: string, result: "CONFIRMED" | "REJECTED", comment: string) => void;
  send: (signalId: string) => void;
  createRequest: (parcelId: string, product: Product) => ServiceRequest;
  exportToUMaps: (layers: string[]) => void;
  reset: () => void;
}

const nowIso = () => new Date().toISOString();
const days = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

function makeMission(seq: number, purpose: MissionPurpose, signalIds: string[], rect: Rect, corridor?: XY[]): Mission {
  const path = fullPath(rect, corridor);
  const st = missionStats(path);
  return {
    id: `m${seq}`,
    code: `MSN-${String(seq).padStart(4, "0")}`,
    purpose,
    signalIds,
    rect,
    corridor,
    path,
    status: "PLANNED",
    progress: 0,
    phaseT: 0,
    speedup: simSpeed(path),
    createdAt: nowIso(),
    photos: st.photos,
    lengthKm: st.lengthKm,
    areaHa: ((rect.x1 - rect.x0) * (rect.y1 - rect.y0)) / 10_000,
  };
}

function seed() {
  const w = getWorld();
  const signals: Record<string, SignalState> = {};
  const missions: Mission[] = [];
  const events: EventItem[] = [];
  let seq = 21;
  const past = (s: (typeof w.signals)[number], publishedDaysAgo: number) => {
    const m = makeMission(seq++, s.surveyCorridor ? "CORRIDOR" : "SIGNAL", [s.id], s.surveyRect, s.surveyCorridor);
    m.status = "PUBLISHED";
    m.progress = 1;
    m.createdAt = days(publishedDaysAgo + 1);
    m.startedAt = days(publishedDaysAgo + 0.1);
    m.finishedAt = days(publishedDaysAgo);
    missions.push(m);
    return m;
  };
  for (const s of w.signals) {
    const h: HistoryItem[] = [{ at: s.detectedAt, status: "NEW", actor: "ai-sat" }];
    const st: SignalState = { status: s.initial, history: h };
    if (s.initial === "SURVEY_PLANNED") {
      const m = makeMission(seq++, s.surveyCorridor ? "CORRIDOR" : "SIGNAL", [s.id], s.surveyRect, s.surveyCorridor);
      m.createdAt = days(0.2);
      missions.push(m);
      st.missionId = m.id;
      h.push({ at: m.createdAt, status: "SURVEY_PLANNED", actor: ACCOUNTS[1].name });
    }
    if (["SURVEYED", "CONFIRMED", "REJECTED", "SENT"].includes(s.initial)) {
      const ago = s.initial === "SURVEYED" ? 4 : s.id === "SIG-103" ? 150 : 140;
      const m = past(s, ago);
      st.missionId = m.id;
      h.push({ at: m.createdAt, status: "SURVEY_PLANNED", actor: ACCOUNTS[0].name });
      h.push({ at: m.finishedAt!, status: "SURVEYED", actor: "ai-drone" });
      if (s.initial !== "SURVEYED") {
        const by = s.scenario === 3 ? ACCOUNTS[1].name : ACCOUNTS[0].name;
        const at = days(ago - 2);
        h.push({ at, status: s.initial === "REJECTED" ? "REJECTED" : "CONFIRMED", actor: by });
        if (s.initial === "SENT") h.push({ at: days(ago - 3), status: "SENT", actor: by });
      }
    }
    signals[s.id] = st;
  }
  events.push({ id: "e0", at: days(0.3), key: "ev.satIngest", params: { date: w.epochs[2026].date }, tone: "info" });
  events.push({ id: "e1", at: days(0.25), key: "ev.aiDone", params: { n: w.signals.length }, tone: "ai" });
  return { signals, missions, events, seq, requests: [] as ServiceRequest[], exports: [] as UMapsExport[] };
}

export const useApp = create<State>()(
  persist(
    (set, get) => ({
      user: null,
      ...seed(),
      timeScale: 1,
      setTimeScale: (timeScale) => set({ timeScale }),

      login: (username, email, password) => {
        const acc = ACCOUNTS.find((a) => a.email === email.trim().toLowerCase());
        if (!acc || username.trim() !== DEMO_LOGIN || password !== DEMO_PASSWORD) return false;
        set({ user: acc });
        return true;
      },
      logout: () => set({ user: null }),

      planSurvey: (signalIds) => {
        const w = getWorld();
        const seeds = w.signals.filter((s) => signalIds.includes(s.id));
        if (!seeds.length) return null;
        if (get().missions.some((m) => m.status !== "PUBLISHED" && m.signalIds.some((id) => signalIds.includes(id)))) {
          return get().missions.find((m) => m.status !== "PUBLISHED" && m.signalIds.some((id) => signalIds.includes(id)))!.id;
        }
        const rect = seeds.reduce<Rect>(
          (r, s) => ({ x0: Math.min(r.x0, s.surveyRect.x0), y0: Math.min(r.y0, s.surveyRect.y0), x1: Math.max(r.x1, s.surveyRect.x1), y1: Math.max(r.y1, s.surveyRect.y1) }),
          { ...seeds[0].surveyRect },
        );
        const corridor = seeds.length === 1 ? seeds[0].surveyCorridor : undefined;
        const seq = get().seq;
        const m = makeMission(seq, corridor ? "CORRIDOR" : "SIGNAL", signalIds, rect, corridor);
        const actor = get().user?.name ?? "system";
        set((s) => ({
          seq: seq + 1,
          missions: [m, ...s.missions],
          signals: Object.fromEntries(
            Object.entries(s.signals).map(([id, st]) =>
              signalIds.includes(id) && st.status === "NEW"
                ? [id, { ...st, status: "SURVEY_PLANNED" as const, missionId: m.id, history: [...st.history, { at: nowIso(), status: "SURVEY_PLANNED" as const, actor }] }]
                : [id, st],
            ),
          ),
          events: [{ id: `e${Date.now()}`, at: nowIso(), key: "ev.planned", params: { code: m.code, n: signalIds.length }, tone: "info", link: "/missions" }, ...s.events],
        }));
        return m.id;
      },

      planCorridor: (line, rect, signalIds) => {
        const seq = get().seq;
        const m = makeMission(seq, "CORRIDOR", signalIds, rect, line);
        const actor = get().user?.name ?? "system";
        set((s) => ({
          seq: seq + 1,
          missions: [m, ...s.missions],
          signals: Object.fromEntries(
            Object.entries(s.signals).map(([id, st]) =>
              signalIds.includes(id) && st.status === "NEW"
                ? [id, { ...st, status: "SURVEY_PLANNED" as const, missionId: m.id, history: [...st.history, { at: nowIso(), status: "SURVEY_PLANNED" as const, actor }] }]
                : [id, st],
            ),
          ),
          events: [{ id: `e${Date.now()}`, at: nowIso(), key: "ev.planned", params: { code: m.code, n: signalIds.length }, tone: "info", link: "/missions" }, ...s.events],
        }));
        return m.id;
      },

      planArea: (rect) => {
        const seq = get().seq;
        const m = makeMission(seq, "AREA", [], rect);
        set((s) => ({
          seq: seq + 1,
          missions: [m, ...s.missions],
          events: [{ id: `e${Date.now()}`, at: nowIso(), key: "ev.plannedArea", params: { code: m.code }, tone: "info", link: "/missions" }, ...s.events],
        }));
        return m.id;
      },

      startMission: (id) => {
        if (get().missions.some((m) => ["PREFLIGHT", "FLYING", "LANDING"].includes(m.status))) return; // one crew, one drone
        set((s) => ({
          missions: s.missions.map((m) => (m.id === id && m.status === "PLANNED" ? { ...m, status: "PREFLIGHT", phaseT: 0, startedAt: nowIso() } : m)),
          events: [{ id: `e${Date.now()}`, at: nowIso(), key: "ev.started", params: { code: s.missions.find((m) => m.id === id)?.code ?? "" }, tone: "info", link: "/missions" }, ...s.events],
        }));
      },

      tick: (rawDt) => {
        const { missions, timeScale } = get();
        const dt = rawDt * timeScale;
        const active = missions.filter((m) => ["PREFLIGHT", "FLYING", "LANDING", "PROCESSING"].includes(m.status));
        if (!active.length) return;
        const events: EventItem[] = [];
        const published: Mission[] = [];
        const next = missions.map((m) => {
          if (!active.includes(m)) return m;
          const t = m.phaseT + dt;
          if (m.status === "PREFLIGHT") return t >= PREFLIGHT_S ? { ...m, status: "FLYING" as const, phaseT: 0 } : { ...m, phaseT: t };
          if (m.status === "FLYING") {
            const len = m.lengthKm * 1000;
            const progress = Math.min(1, m.progress + (dt * PARAMS.speed * m.speedup) / len);
            return progress >= 1 ? { ...m, progress: 1, status: "LANDING" as const, phaseT: 0 } : { ...m, progress };
          }
          if (m.status === "LANDING") {
            if (t < LANDING_S) return { ...m, phaseT: t };
            events.push({ id: `e${Date.now()}l${m.id}`, at: nowIso(), key: "ev.landed", params: { code: m.code, photos: m.photos }, tone: "info", link: "/missions" });
            return { ...m, status: "PROCESSING" as const, phaseT: 0 };
          }
          if (t < PROCESSING_S) return { ...m, phaseT: t };
          const done = { ...m, status: "PUBLISHED" as const, phaseT: 0, finishedAt: nowIso() };
          published.push(done);
          return done;
        });
        const patch: Partial<State> = { missions: next };
        if (published.length) {
          const w = getWorld();
          const signals = { ...get().signals };
          const requests = get().requests.map((r) => (published.some((m) => m.id === r.missionId) ? { ...r, status: "READY" as const, readyAt: nowIso() } : r));
          for (const m of published) {
            events.push({ id: `e${Date.now()}p${m.id}`, at: nowIso(), key: "ev.published", params: { code: m.code }, tone: "ok", link: "/missions" });
            for (const id of m.signalIds) {
              const st = signals[id];
              const sd = w.signals.find((s) => s.id === id)!;
              if (st && (st.status === "SURVEY_PLANNED" || st.status === "NEW")) {
                signals[id] = { ...st, status: "SURVEYED", missionId: m.id, history: [...st.history, { at: nowIso(), status: "SURVEYED", actor: "ai-drone" }] };
                events.push({
                  id: `e${Date.now()}s${id}`, at: nowIso(), key: sd.drone.visible ? "ev.droneVisible" : "ev.droneNotVisible",
                  params: { code: sd.code, conf: Math.round(sd.drone.confidence * 100) }, tone: "ai", link: `/signals?id=${id}`,
                });
              }
            }
            if (m.requestId) events.push({ id: `e${Date.now()}r${m.id}`, at: nowIso(), key: "ev.requestReady", params: { code: get().requests.find((r) => r.id === m.requestId)?.code ?? "" }, tone: "ok", link: "/portal" });
          }
          patch.signals = signals;
          patch.requests = requests;
        }
        if (events.length) patch.events = [...events.reverse(), ...get().events].slice(0, 200);
        set(patch);
      },

      decide: (signalId, result, comment) => {
        const actor = get().user?.name ?? "system";
        const sd = getWorld().signals.find((s) => s.id === signalId);
        set((s) => ({
          signals: { ...s.signals, [signalId]: { ...s.signals[signalId], status: result, comment, history: [...s.signals[signalId].history, { at: nowIso(), status: result, actor, comment }] } },
          events: [{ id: `e${Date.now()}`, at: nowIso(), key: result === "CONFIRMED" ? "ev.confirmed" : "ev.rejected", params: { code: sd?.code ?? signalId, by: actor }, tone: result === "CONFIRMED" ? "warn" : "info", link: `/signals?id=${signalId}` }, ...s.events],
        }));
      },

      send: (signalId) => {
        const actor = get().user?.name ?? "system";
        const sd = getWorld().signals.find((s) => s.id === signalId);
        set((s) => ({
          signals: { ...s.signals, [signalId]: { ...s.signals[signalId], status: "SENT", history: [...s.signals[signalId].history, { at: nowIso(), status: "SENT", actor }] } },
          events: [{ id: `e${Date.now()}`, at: nowIso(), key: sd?.scenario === 3 ? "ev.sentWater" : "ev.sentLand", params: { code: sd?.code ?? signalId }, tone: "ok", link: `/signals?id=${signalId}` }, ...s.events],
        }));
      },

      createRequest: (parcelId, product) => {
        const w = getWorld();
        const parcel = w.parcels.find((p) => p.id === parcelId)!;
        const c = centroid(parcel.poly);
        const cutoff = Date.now() - FRESH_DAYS * 86_400_000;
        const fresh = get()
          .missions.filter((m) => m.status === "PUBLISHED" && m.finishedAt && Date.parse(m.finishedAt) >= cutoff && pointInPoly(c, rectPoly(m.rect)))
          .sort((a, b) => Date.parse(b.finishedAt!) - Date.parse(a.finishedAt!))[0];
        const seq = get().seq;
        const req: ServiceRequest = {
          id: `r${seq}`,
          code: `GEO-${String(seq).padStart(5, "0")}`,
          parcelId,
          product,
          status: fresh ? "READY" : "FLIGHT_TASK",
          createdAt: nowIso(),
          readyAt: fresh ? nowIso() : undefined,
          missionId: fresh?.id,
          freshFrom: fresh?.finishedAt,
        };
        const missions = [...get().missions];
        let nextSeq = seq + 1;
        if (!fresh) {
          const m = makeMission(nextSeq++, "PORTAL", [], { x0: parcel.rect.x0 - 30, y0: parcel.rect.y0 - 30, x1: parcel.rect.x1 + 30, y1: parcel.rect.y1 + 30 });
          m.requestId = req.id;
          req.missionId = m.id;
          missions.unshift(m);
        }
        set((s) => ({
          seq: nextSeq,
          missions,
          requests: [req, ...s.requests],
          events: [{ id: `e${Date.now()}`, at: nowIso(), key: fresh ? "ev.requestFresh" : "ev.requestFlight", params: { code: req.code, cad: parcel.cadastral }, tone: "info", link: "/portal" }, ...s.events],
        }));
        return req;
      },

      exportToUMaps: (layers) => {
        const sent = Object.values(get().signals).filter((s) => s.status === "SENT" || s.status === "CONFIRMED").length;
        set((s) => ({
          exports: [{ id: `x${Date.now()}`, at: nowIso(), layers, signals: sent }, ...s.exports],
          events: [{ id: `e${Date.now()}`, at: nowIso(), key: "ev.umaps", params: { n: layers.length }, tone: "ok" }, ...s.events],
        }));
      },

      reset: () => set({ ...seed() }),
    }),
    {
      name: "alm.state",
      version: 1,
      partialize: (s) => ({ user: s.user, signals: s.signals, missions: s.missions, requests: s.requests, events: s.events, exports: s.exports, seq: s.seq }),
    },
  ),
);

export const activeMission = (ms: Mission[]) => ms.find((m) => ["PREFLIGHT", "FLYING", "LANDING", "PROCESSING"].includes(m.status));
