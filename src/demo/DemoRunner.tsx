/**
 * Demo mode (~2 min): plays the storyboard on live screens - principle of work, then the three
 * scenarios end to end (AI sign → drone survey → orthophoto → specialist decision → hand-over),
 * then the U-Maps hand-over. It drives the same store actions a user would. Each screen is held
 * long enough to read; flights run near real demo speed and a live "Now:" line narrates them.
 */
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { ACCOUNTS } from "@/data/accounts";
import { getWorld } from "@/data/world";
import { useT, type TKey } from "@/i18n";
import { PARAMS } from "@/sim/plan";
import { activeMission, PROC_STEPS, PROCESSING_S, useApp, type Mission } from "@/store/app";
import { DEMO_STEPS, useDemo, type Live } from "./demo";

class Cancelled extends Error {}

/** Wall-clock seconds a demo flight should take on screen (the time scale is set from it). */
const FLIGHT_S = 13;

/** Live line for the active mission: take-off, flight progress and frames, landing, processing step. */
function missionLine(m: Mission): Live {
  const code = m.code;
  if (m.status === "PREFLIGHT") return { key: "live.preflight", params: { code } };
  if (m.status === "FLYING") {
    if (m.progress < 0.05) return { key: "live.takeoff", params: { code, alt: PARAMS.altitude } };
    return { key: "live.flying", params: { code, p: Math.round(m.progress * 100), n: Math.round(m.photos * m.progress), total: m.photos, alt: PARAMS.altitude } };
  }
  if (m.status === "LANDING") return { key: "live.landing", params: { code, total: m.photos } };
  const i = Math.min(PROC_STEPS.length - 1, Math.floor((m.phaseT / PROCESSING_S) * PROC_STEPS.length));
  return { key: "live.proc", params: { i: i + 1, N: PROC_STEPS.length }, step: PROC_STEPS[i] };
}

export function DemoRunner() {
  const running = useDemo((s) => s.running);
  const nav = useNavigate();
  const t = useT();

  useEffect(() => {
    if (!running) return;
    let cancelled = false;
    const demo = useDemo.getState();
    const app = () => useApp.getState();
    const w = getWorld();
    const sig = (id: string) => w.signals.find((s) => s.id === id)!;
    const mission = (id: string) => app().missions.find((m) => m.id === id);
    // The script sets a note; while a mission is active the pulse narrates it from the store instead.
    let note: Live | null = null;
    const say = (key: TKey, params?: Live["params"]) => {
      note = { key, params };
      const m = activeMission(app().missions);
      demo.set({ live: m ? missionLine(m) : note });
    };
    const pulse = setInterval(() => {
      if (!useDemo.getState().running) return;
      const m = activeMission(app().missions);
      demo.set({ live: m ? missionLine(m) : note });
    }, 500);
    const check = () => {
      if (cancelled || !useDemo.getState().running) throw new Cancelled();
    };
    const wait = async (ms: number) => {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        check();
        await new Promise((r) => setTimeout(r, 50));
      }
    };
    const waitFor = async (pred: () => boolean, ms: number) => {
      const end = Date.now() + ms;
      while (!pred() && Date.now() < end) await wait(100);
    };
    const cap = (step: number, title: TKey, text: TKey) => demo.set({ caption: { step, title, text } });
    const swipe = async (from: number, to: number, ms: number) => {
      const t0 = Date.now();
      while (Date.now() - t0 < ms) {
        const k = (Date.now() - t0) / ms;
        demo.set({ split: from + (to - from) * (0.5 - Math.cos(Math.PI * k) / 2) });
        await wait(30);
      }
      demo.set({ split: to });
    };
    const fly = async (signalId: string, cam: "onboard" | "chase") => {
      const mid = app().planSurvey([signalId]);
      const m0 = mid ? mission(mid) : undefined;
      if (!mid || !m0) return;
      nav(`/missions?id=${mid}`);
      say("live.planned", { code: m0.code, km: Math.round(m0.lengthKm * 10) / 10, photos: m0.photos });
      await wait(2500);
      // Slow the clock so the flight itself lasts about FLIGHT_S seconds on screen.
      const flightSim = (m0.lengthKm * 1000) / (PARAMS.speed * m0.speedup);
      app().setTimeScale(Math.min(1.6, Math.max(0.8, flightSim / FLIGHT_S)));
      app().startMission(mid);
      // Take-off on the map, then the drone footage until the landing is over.
      await waitFor(() => mission(mid)?.status === "FLYING", 10_000);
      await wait(2500);
      nav(`/missions?id=${mid}&view=3d&cam=${cam}`);
      await waitFor(() => ["PROCESSING", "PUBLISHED"].includes(mission(mid)?.status ?? ""), 60_000);
      // Processing steps on the mission page (~7 s).
      app().setTimeScale(1.25);
      nav(`/missions?id=${mid}`);
      await waitFor(() => mission(mid)?.status === "PUBLISHED", 30_000);
      const s = sig(signalId);
      say(s.drone.visible ? "live.aiVisible" : "live.aiNotVisible", { code: s.code, conf: Math.round(s.drone.confidence * 100) });
      await wait(2500);
    };

    (async () => {
      try {
        app().reset();
        useApp.setState({ user: ACCOUNTS[2] });
        app().setTimeScale(1);

        cap(0, "demo.t0", "demo.c0");
        nav("/");
        say("live.overview", { n: w.signals.length });
        await wait(6500);

        cap(1, "demo.t1", "demo.c1");
        nav("/changes?id=SIG-101");
        say("live.compare");
        await wait(1500);
        await swipe(92, 18, 5000);
        say("live.signFound", { code: sig("SIG-101").code, conf: Math.round(sig("SIG-101").satConfidence * 100) });
        await wait(3500);

        cap(2, "demo.t2", "demo.c2");
        await fly("SIG-101", "onboard");
        nav("/signals?id=SIG-101");
        say("live.review", { code: sig("SIG-101").code });
        await wait(4500);
        app().decide("SIG-101", "CONFIRMED", t("signal.defaultConfirm"));
        say("live.decided", { code: sig("SIG-101").code });
        await wait(3500);
        app().send("SIG-101");
        say("live.sentLand", { code: sig("SIG-101").code });
        await wait(3500);

        cap(3, "demo.t3", "demo.c3");
        demo.set({ split: null });
        nav("/changes?id=SIG-201");
        say("live.compare");
        await wait(1500);
        await swipe(90, 25, 4500);
        say("live.signFound", { code: sig("SIG-201").code, conf: Math.round(sig("SIG-201").satConfidence * 100) });
        await wait(2500);
        nav("/signals?id=SIG-202");
        say("live.review", { code: sig("SIG-202").code });
        await wait(5000);
        app().decide("SIG-202", "CONFIRMED", t("signal.defaultConfirm"));
        say("live.decided", { code: sig("SIG-202").code });
        await wait(3500);
        const m202 = app().signals["SIG-202"].missionId;
        if (m202) {
          nav(`/viewer?mission=${m202}&signal=SIG-202&spin=1`);
          say("live.model3d", { code: sig("SIG-202").code });
          await wait(6000);
        }

        cap(4, "demo.t4", "demo.c4");
        demo.set({ split: null });
        nav("/irrigation");
        say("live.canal", { n: w.signals.filter((s) => s.scenario === 3).length });
        await wait(4000);
        await fly("SIG-301", "chase");
        nav("/signals?id=SIG-301");
        await wait(4500);

        cap(5, "demo.t5", "demo.c5");
        nav("/reports");
        say("live.export");
        await wait(2500);
        const layers = [t("rep.layer.parcels"), t("rep.layer.orthos"), t("rep.layer.signals"), t("rep.layer.irrigation")];
        app().exportToUMaps(layers);
        say("live.exported", { n: layers.length });
        await wait(5500);
        nav("/");
      } catch (e) {
        if (!(e instanceof Cancelled)) console.error(e);
      } finally {
        clearInterval(pulse);
        useApp.getState().setTimeScale(1);
        if (!cancelled) useDemo.getState().stop();
      }
    })();
    return () => {
      cancelled = true;
      clearInterval(pulse);
      useApp.getState().setTimeScale(1);
    };
  }, [running]); // eslint-disable-line react-hooks/exhaustive-deps

  return <DemoCaption />;
}

function DemoCaption() {
  const t = useT();
  const caption = useDemo((s) => s.caption);
  const live = useDemo((s) => s.live);
  const running = useDemo((s) => s.running);
  if (!running || !caption) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex justify-center px-6">
      <div className="max-w-3xl rounded-xl border border-white/15 bg-black/80 px-5 py-3.5 text-white shadow-2xl backdrop-blur">
        <div className="mb-1 flex items-center gap-3">
          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-green-300">{t(caption.title)}</span>
          <span className="flex gap-1">
            {Array.from({ length: DEMO_STEPS }, (_, i) => (
              <span key={i} className={`h-1 w-5 rounded-full ${i <= caption.step ? "bg-green-400" : "bg-white/20"}`} />
            ))}
          </span>
          <span className="ml-auto text-[11px] tabular-nums text-white/50">{t("demo.stepN", { n: caption.step + 1, N: DEMO_STEPS })}</span>
        </div>
        <p className="text-sm leading-snug text-white/90">{t(caption.text)}</p>
        {live && (
          <p className="mt-2 flex items-start gap-2 border-t border-white/10 pt-2 text-sm leading-snug">
            <span className="mt-1.5 size-2 shrink-0 animate-pulse rounded-full bg-amber-300" />
            <span className="font-semibold text-amber-200">{t("demo.now")}</span>
            <span className="tabular-nums text-white">{t(live.key, { ...live.params, ...(live.step ? { step: t(live.step) } : {}) })}</span>
          </p>
        )}
      </div>
    </div>
  );
}
