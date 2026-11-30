import { useEffect, useRef } from "react";
import { along, polylineLength, type XY } from "@/lib/geo";
import { PARAMS } from "@/sim/plan";
import { LANDING_S, PREFLIGHT_S, useApp, type Mission } from "@/store/app";
import type { DronePose } from "@/three/SiteScene";

const CLIMB = 0.06; // share of the route used to climb to / descend from the survey altitude

/** Drone pose at a share of the route: climbs after launch, descends before landing. */
export function poseAt(path: XY[], progress: number): DronePose {
  const len = polylineLength(path);
  const { p, heading } = along(path, Math.min(len - 0.01, Math.max(0.01, progress * len)));
  const k = Math.min(1, progress / CLIMB, (1 - progress) / CLIMB);
  return { p, heading, alt: Math.max(0, k) * PARAMS.altitude, flying: true };
}

export function livePose(m: Mission): DronePose {
  if (m.status === "FLYING") return poseAt(m.path, m.progress);
  if (m.status === "PREFLIGHT") {
    const first = poseAt(m.path, 0.001);
    return { ...first, alt: Math.min(6, (m.phaseT / PREFLIGHT_S) * 6), flying: false };
  }
  if (m.status === "LANDING") {
    const last = poseAt(m.path, 0.999);
    return { ...last, alt: Math.max(0, 6 * (1 - m.phaseT / LANDING_S)), flying: false };
  }
  return { ...poseAt(m.path, 0.999), alt: 0, flying: false };
}

/**
 * A ref with the drone pose, updated every animation frame:
 * live missions follow the store; published missions replay the flight in a loop.
 */
export function useDroneFeed(m: Mission | undefined, playing = true) {
  const ref = useRef<DronePose | null>(null);
  const replay = useRef(0);
  useEffect(() => {
    if (!m) {
      ref.current = null;
      return;
    }
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const cur = useApp.getState().missions.find((x) => x.id === m.id);
      if (cur?.status === "PLANNED") {
        ref.current = { ...poseAt(cur.path, 0.001), alt: 0, flying: false }; // waiting at the launch point
      } else if (cur && cur.status !== "PUBLISHED") {
        ref.current = livePose(cur);
      } else if (cur) {
        if (playing) replay.current = (replay.current + (dt * PARAMS.speed * cur.speedup * 0.5) / (cur.lengthKm * 1000)) % 1;
        ref.current = poseAt(cur.path, replay.current);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [m?.id, playing]); // eslint-disable-line react-hooks/exhaustive-deps
  return ref;
}
