import { useEffect } from "react";
import { useApp } from "@/store/app";
import { along, polylineLength, type XY } from "@/lib/geo";
import type { Mission } from "@/store/app";

/** Drives the active mission. Uses wall-clock deltas, so a throttled background tab still catches up. */
export function MissionRunner() {
  useEffect(() => {
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      const dt = Math.min(2, (now - last) / 1000);
      last = now;
      useApp.getState().tick(dt);
    }, 100);
    return () => clearInterval(id);
  }, []);
  return null;
}

export function dronePose(m: Mission): { p: XY; heading: number; airborne: boolean } {
  if (m.status === "FLYING") {
    const { p, heading } = along(m.path, m.progress * polylineLength(m.path));
    return { p, heading, airborne: true };
  }
  return { p: m.path[0], heading: 0, airborne: m.status === "PREFLIGHT" || m.status === "LANDING" };
}
