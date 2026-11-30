import { centroid, intersects, pointInPoly } from "@/lib/geo";
import { generateWorld } from "./world";

describe("synthetic territory", () => {
  const w = generateWorld();

  it("is deterministic", () => {
    const again = generateWorld();
    expect(again.parcels.map((p) => p.cadastral)).toEqual(w.parcels.map((p) => p.cadastral));
    expect(again.signals.map((s) => s.contour)).toEqual(w.signals.map((s) => s.contour));
  });

  it("has about two hundred parcels with unique synthetic cadastral numbers", () => {
    expect(w.parcels.length).toBeGreaterThan(180);
    expect(w.parcels.length).toBeLessThan(320);
    expect(new Set(w.parcels.map((p) => p.cadastral)).size).toBe(w.parcels.length);
    expect(w.parcels.every((p) => p.cadastral.startsWith("00:"))).toBe(true); // region code 00 never exists
  });

  it("does not overlap parcels", () => {
    const fields = w.parcels;
    for (let i = 0; i < fields.length; i++)
      for (let j = i + 1; j < fields.length; j++) {
        const a = fields[i].rect;
        const b = fields[j].rect;
        const overlap = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.5 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.5;
        expect(overlap, `${fields[i].id} / ${fields[j].id}`).toBe(false);
      }
  });

  it("plants the three storyboard scenarios with a reviewable mix of outcomes", () => {
    for (const sc of [1, 2, 3]) expect(w.signals.some((s) => s.scenario === sc)).toBe(true);
    expect(w.signals.some((s) => !s.drone.visible)).toBe(true); // the drone does not confirm every sign
    for (const s of w.signals) {
      expect(s.satConfidence).toBeGreaterThan(0);
      expect(s.satConfidence).toBeLessThan(1);
      expect(intersects(s.surveyRect, { x0: s.at[0] - 1, y0: s.at[1] - 1, x1: s.at[0] + 1, y1: s.at[1] + 1 })).toBe(true);
    }
  });

  it("makes the scenario 1 parcel look unused only in 2026", () => {
    const s = w.signals.find((x) => x.id === "SIG-101")!;
    const p = w.parcels.find((x) => x.id === s.parcelId)!;
    expect(p.cover[2025]).toBe("cotton");
    expect(p.cover[2026]).toBe("fallow");
    expect(pointInPoly(centroid(p.poly), s.contour)).toBe(true);
  });

  it("adds the new building only to the 2026 epoch", () => {
    expect(w.buildings.find((b) => b.id === "NEW-201")?.since).toBe(2026);
  });
});
