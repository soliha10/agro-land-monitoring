import { getWorld } from "@/data/world";
import { yAt } from "@/lib/geo";
import { BASE_ELEVATION, groundAt, heightGrid } from "./terrain";

describe("synthetic terrain (DTM)", () => {
  const w = getWorld();
  const k1 = w.canals.find((c) => c.id === "K-1")!;

  it("sits on the Gulistan plain level", () => {
    const h = groundAt([1600, 800]);
    expect(h).toBeGreaterThan(BASE_ELEVATION - 3);
    expect(h).toBeLessThan(BASE_ELEVATION + 6);
  });

  it("cuts the canal bed below the banks and raises the embankments", () => {
    const x = 600;
    const y = yAt(k1.line, x);
    const bed = groundAt([x, y]);
    const bank = groundAt([x, y + k1.width / 2 + 4]);
    const field = groundAt([x, y + 60]);
    expect(bed).toBeLessThan(field - 1.5);
    expect(bank).toBeGreaterThan(field + 0.8);
  });

  it("opens the embankment at the scenario 3 breach only in 2026", () => {
    const breach = w.changes.find((c) => c.kind === "breach")!;
    if (breach.kind !== "breach") throw new Error();
    const p = breach.at;
    expect(groundAt(p, 2026)).toBeLessThan(groundAt(p, 2025) - 0.8);
  });

  it("builds a north-west-first height grid", () => {
    const g = heightGrid({ x0: 0, y0: 0, x1: 400, y1: 200 }, 40);
    expect(g.heights.length).toBe(g.nx * g.ny);
    expect(g.max).toBeGreaterThan(g.min);
  });
});
