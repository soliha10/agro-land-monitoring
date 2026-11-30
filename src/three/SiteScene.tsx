/**
 * 3D view of a survey area: the photogrammetric surface (DSM) textured with the drone orthophoto,
 * buildings and trees as meshes, measurement tools, and the drone for flight footage.
 * Scene units are metres: x east, z south (north is -z), y up from the lowest point of the area.
 */
import { Html, Line, OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { Building } from "@/data/types";
import { getWorld } from "@/data/world";
import { useFormat, useT } from "@/i18n";
import { intersects, type Rect, type XY } from "@/lib/geo";
import { orthophoto, satellite, WORLD_RECT, type Raster } from "@/render/imagery";
import { groundAt, heightGrid, type HeightGrid } from "./terrain";

export type CameraMode = "orbit" | "onboard" | "chase" | "nadir";
export type SurfaceMode = "ortho" | "dsm";

export interface DronePose {
  p: XY;
  heading: number; // radians, 0 = east, counter-clockwise
  alt: number; // metres above ground
  flying: boolean;
}

export interface SiteSceneProps {
  rect: Rect;
  surface?: SurfaceMode;
  exaggeration?: number;
  tool?: "inspect" | "measure";
  camera?: CameraMode;
  /** Read every frame (no re-render): the drone pose for flight footage. */
  drone?: MutableRefObject<DronePose | null>;
  highlight?: XY[] | null;
  focus?: XY | null;
  onInfo?: (info: PickInfo | null) => void;
  /** Slow automatic orbit of the free camera (presentation mode). */
  spin?: boolean;
}

export type PickInfo =
  | { kind: "building"; height: number; area: number; since: number; elevation: number }
  | { kind: "ground"; elevation: number; p: XY }
  | { kind: "distance"; metres: number; dz: number };

/** Converts local metres to scene coordinates for a given area and vertical scale. */
function frame(rect: Rect, base: number, ex: number) {
  const cx = (rect.x0 + rect.x1) / 2;
  const cy = (rect.y0 + rect.y1) / 2;
  return {
    toScene: (p: XY, h: number) => new THREE.Vector3(p[0] - cx, (h - base) * ex, -(p[1] - cy)),
    toLocal: (v: THREE.Vector3): XY => [v.x + cx, -v.z + cy],
    height: (v: THREE.Vector3) => v.y / ex + base,
  };
}

export function SiteScene(props: SiteSceneProps) {
  const [raster, setRaster] = useState<Raster | null>(null);
  const key = [props.rect.x0, props.rect.y0, props.rect.x1, props.rect.y1].map(Math.round).join(",");
  useEffect(() => {
    let alive = true;
    setRaster(null);
    orthophoto(props.rect).then((r) => alive && setRaster(r));
    return () => {
      alive = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  // Parents pass a fresh rect object on every render (live missions re-render 10x/s): key it by value.
  const rect = useMemo(() => props.rect, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const grid = useMemo(() => heightGrid(rect, 200, "dsm"), [rect]);

  return (
    <Canvas camera={{ fov: 50, near: 1, far: 8000 }} gl={{ antialias: true, preserveDrawingBuffer: true }} dpr={[1, 1.75]}>
      <color attach="background" args={["#a9c4dc"]} />
      <fog attach="fog" args={["#b8cde0", 1200, 5200]} />
      <hemisphereLight args={["#f2f6ff", "#6b5d45", 0.9]} />
      <directionalLight position={[400, 600, 300]} intensity={1.6} />
      <Content {...props} rect={rect} grid={grid} raster={raster} />
    </Canvas>
  );
}

function Content({ grid, raster, ...p }: SiteSceneProps & { grid: HeightGrid; raster: Raster | null }) {
  const ex = p.exaggeration ?? 1;
  const f = useMemo(() => frame(p.rect, grid.min, ex), [p.rect, grid.min, ex]);
  const [measure, setMeasure] = useState<THREE.Vector3[]>([]);
  const [picked, setPicked] = useState<{ pos: THREE.Vector3; text: string } | null>(null);
  const t = useT();
  const fmt = useFormat();
  useEffect(() => {
    setMeasure([]);
    setPicked(null);
    p.onInfo?.(null);
  }, [p.tool, ex]); // eslint-disable-line react-hooks/exhaustive-deps

  const onGround = (e: ThreeEvent<MouseEvent>) => {
    if (p.camera && p.camera !== "orbit") return;
    e.stopPropagation();
    const pt = e.point.clone();
    if (p.tool === "measure") {
      const next = measure.length >= 2 ? [pt] : [...measure, pt];
      setMeasure(next);
      if (next.length === 2) {
        const [a, b] = next.map((v) => f.toLocal(v));
        const metres = Math.hypot(a[0] - b[0], a[1] - b[1]);
        const dz = f.height(next[1]) - f.height(next[0]);
        p.onInfo?.({ kind: "distance", metres, dz });
        setPicked({ pos: next[0].clone().lerp(next[1], 0.5), text: `${fmt.num(metres, 1)} ${t("unit.m")}` });
      } else {
        setPicked(null);
        p.onInfo?.(null);
      }
      return;
    }
    const elevation = f.height(pt);
    p.onInfo?.({ kind: "ground", elevation, p: f.toLocal(pt) });
    setPicked({ pos: pt, text: `${fmt.num(elevation, 2)} ${t("unit.m")}` });
  };
  const onBuilding = (b: Building, e: ThreeEvent<MouseEvent>) => {
    if (p.camera && p.camera !== "orbit") return;
    e.stopPropagation();
    if (p.tool === "measure") return onGround(e);
    const area = (b.rect.x1 - b.rect.x0) * (b.rect.y1 - b.rect.y0);
    const c: XY = [(b.rect.x0 + b.rect.x1) / 2, (b.rect.y0 + b.rect.y1) / 2];
    const g = groundAt(c);
    p.onInfo?.({ kind: "building", height: b.height, area, since: b.since, elevation: g });
    setPicked({ pos: f.toScene(c, g + b.height + 2), text: `${t("v3.height")} ${fmt.num(b.height, 1)} ${t("unit.m")}` });
  };

  return (
    <>
      <Terrain grid={grid} raster={raster} surface={p.surface ?? "ortho"} ex={ex} onClick={onGround} />
      <Context f={f} ex={ex} />
      <Objects rect={p.rect} f={f} ex={ex} onBuilding={onBuilding} />
      {p.highlight && <Contour poly={p.highlight} f={f} />}
      {measure.length > 0 && <Line points={measure.length === 1 ? [measure[0], measure[0].clone().add(new THREE.Vector3(0, 0.01, 0))] : measure} color="#facc15" lineWidth={3} depthTest={false} />}
      {measure.map((m, i) => (
        <mesh key={i} position={m}>
          <sphereGeometry args={[1.6, 12, 12]} />
          <meshBasicMaterial color="#facc15" depthTest={false} />
        </mesh>
      ))}
      {picked && (
        <Html position={picked.pos} center zIndexRange={[20, 0]}>
          <div className="pointer-events-none whitespace-nowrap rounded bg-black/75 px-2 py-1 text-xs font-semibold text-amber-200">{picked.text}</div>
        </Html>
      )}
      {p.drone && <Drone pose={p.drone} f={f} />}
      <Cameras {...p} f={f} grid={grid} />
    </>
  );
}

// --- terrain ---------------------------------------------------------------------------------------

function ramp(t: number): [number, number, number] {
  const stops: [number, [number, number, number]][] = [
    [0, [0.17, 0.32, 0.62]],
    [0.25, [0.16, 0.6, 0.55]],
    [0.5, [0.45, 0.75, 0.3]],
    [0.75, [0.95, 0.8, 0.25]],
    [1, [0.85, 0.3, 0.2]],
  ];
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const [t0, c0] = stops[i - 1];
      const [t1, c1] = stops[i];
      const k = (t - t0) / (t1 - t0);
      return [c0[0] + (c1[0] - c0[0]) * k, c0[1] + (c1[1] - c0[1]) * k, c0[2] + (c1[2] - c0[2]) * k];
    }
  }
  return stops[stops.length - 1][1];
}

function Terrain({ grid, raster, surface, ex, onClick }: { grid: HeightGrid; raster: Raster | null; surface: SurfaceMode; ex: number; onClick: (e: ThreeEvent<MouseEvent>) => void }) {
  const w = grid.rect.x1 - grid.rect.x0;
  const h = grid.rect.y1 - grid.rect.y0;
  const geom = useMemo(() => {
    const g = new THREE.PlaneGeometry(w, h, grid.nx - 1, grid.ny - 1);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    for (let k = 0; k < pos.count; k++) {
      const v = grid.heights[k];
      pos.setY(k, (v - grid.min) * ex);
      const c = ramp((v - grid.min) / Math.max(0.01, grid.max - grid.min));
      colors.set(c, k * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, [grid, ex, w, h]);
  const tex = useMemo(() => {
    if (!raster) return null;
    const t = new THREE.CanvasTexture(raster.canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, [raster]);
  useEffect(() => () => geom.dispose(), [geom]);
  const ortho = surface === "ortho";
  return (
    <mesh geometry={geom} onClick={onClick}>
      {ortho ? (
        <meshStandardMaterial key={tex ? "ortho" : "plain"} map={tex} color={tex ? "#ffffff" : "#9c8f6e"} roughness={0.95} />
      ) : (
        <meshStandardMaterial key="d" vertexColors roughness={0.9} />
      )}
    </mesh>
  );
}

/**
 * Surroundings beyond the survey area: the whole massif from the 2026 satellite epoch, slightly
 * below the detailed model, and plain land to the horizon (so flight footage has no edge).
 */
function Context({ f, ex }: { f: Frame; ex: number }) {
  const [sat, setSat] = useState<Raster | null>(null);
  useEffect(() => {
    let alive = true;
    satellite(2026).then((r) => alive && setSat(r));
    return () => {
      alive = false;
    };
  }, []);
  const world = useMemo(() => heightGrid(WORLD_RECT, 80, "dtm"), []);
  const geom = useMemo(() => {
    const g = new THREE.PlaneGeometry(WORLD_RECT.x1, WORLD_RECT.y1, world.nx - 1, world.ny - 1);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const base = f.toScene([0, 0], world.min).y;
    for (let k = 0; k < pos.count; k++) pos.setY(k, base + (world.heights[k] - world.min) * ex - 0.6);
    g.computeVertexNormals();
    return g;
  }, [world, f, ex]);
  const tex = useMemo(() => {
    if (!sat) return null;
    const t = new THREE.CanvasTexture(sat.canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [sat]);
  const centre = f.toScene([WORLD_RECT.x1 / 2, WORLD_RECT.y1 / 2], world.min);
  return (
    <>
      <mesh geometry={geom} position={[centre.x, 0, centre.z]}>
        <meshStandardMaterial key={tex ? "sat" : "plain"} map={tex} color={tex ? "#ffffff" : "#a99c7c"} roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[centre.x, centre.y - 2, centre.z]}>
        <planeGeometry args={[30000, 30000]} />
        <meshStandardMaterial color="#a8a083" roughness={1} />
      </mesh>
    </>
  );
}

// --- objects ---------------------------------------------------------------------------------------

type Frame = ReturnType<typeof frame>;

function Objects({ rect, f, ex, onBuilding }: { rect: Rect; f: Frame; ex: number; onBuilding: (b: Building, e: ThreeEvent<MouseEvent>) => void }) {
  const w = getWorld();
  const buildings = useMemo(() => w.buildings.filter((b) => b.since <= 2026 && intersects(b.rect, rect)), [w, rect]);
  const trees = useMemo(() => {
    const list: { p: XY; r: number; h: number }[] = [];
    for (const t of w.trees) if (t.p[0] > rect.x0 && t.p[0] < rect.x1 && t.p[1] > rect.y0 && t.p[1] < rect.y1) list.push({ p: t.p, r: t.r, h: t.r * 2.6 });
    for (const p of w.parcels) {
      if (!intersects(p.rect, rect)) continue;
      const c = p.cover[2026];
      if (c !== "orchard" && c !== "orchard_young") continue;
      const young = c === "orchard_young";
      const sx = young ? 4 : p.rowsVertical ? 4 : 6;
      const sy = young ? 4 : p.rowsVertical ? 6 : 4;
      for (let x = p.rect.x0 + sx / 2; x < p.rect.x1; x += sx)
        for (let y = p.rect.y0 + sy / 2; y < p.rect.y1; y += sy)
          if (x > rect.x0 && x < rect.x1 && y > rect.y0 && y < rect.y1) list.push({ p: [x, y], r: young ? 0.45 : 1.9, h: young ? 1.1 : 3.6 });
    }
    return list;
  }, [w, rect]);
  const fences = useMemo(() => w.changes.filter((c): c is Extract<typeof c, { kind: "fence" }> => c.kind === "fence"), [w]);
  const pumps = useMemo(() => w.changes.filter((c): c is Extract<typeof c, { kind: "pump" }> => c.kind === "pump" && c.at[0] > rect.x0 && c.at[0] < rect.x1 && c.at[1] > rect.y0 && c.at[1] < rect.y1), [w, rect]);

  return (
    <group>
      {buildings.map((b) => (
        <BuildingMesh key={b.id} b={b} f={f} ex={ex} onClick={(e) => onBuilding(b, e)} />
      ))}
      <Trees trees={trees} f={f} ex={ex} />
      {fences.map((fc, i) => (
        <Line key={i} points={[...fc.poly, fc.poly[0]].map((q) => f.toScene(q, groundAt(q) + 1.6))} color="#e5e1d6" lineWidth={2} />
      ))}
      {pumps.map((pm, i) => (
        <mesh key={i} position={f.toScene(pm.at, groundAt(pm.at) + 0.6)} scale={[1, ex, 1]}>
          <boxGeometry args={[2.4, 1.2, 1.8]} />
          <meshStandardMaterial color="#2f63b8" />
        </mesh>
      ))}
    </group>
  );
}

function BuildingMesh({ b, f, ex, onClick }: { b: Building; f: Frame; ex: number; onClick: (e: ThreeEvent<MouseEvent>) => void }) {
  const [hover, setHover] = useState(false);
  const c: XY = [(b.rect.x0 + b.rect.x1) / 2, (b.rect.y0 + b.rect.y1) / 2];
  const g = groundAt(c);
  const w = b.rect.x1 - b.rect.x0;
  const d = b.rect.y1 - b.rect.y0;
  const pos = f.toScene(c, g);
  const mats = useMemo(() => {
    const wall = new THREE.MeshStandardMaterial({ color: b.kind === "greenhouse" ? "#e8ece6" : "#d8d1c3", roughness: 0.85, transparent: b.kind === "greenhouse", opacity: 0.8 });
    const roof = new THREE.MeshStandardMaterial({ color: b.kind === "greenhouse" ? "#f1f4ef" : b.roof, roughness: 0.6, metalness: b.kind === "warehouse" ? 0.3 : 0 });
    return [wall, wall, roof, wall, wall, wall];
  }, [b]);
  return (
    <mesh
      position={[pos.x, pos.y + (b.height * ex) / 2, pos.z]}
      material={mats}
      onClick={onClick}
      onPointerOver={(e) => (e.stopPropagation(), setHover(true))}
      onPointerOut={() => setHover(false)}
    >
      <boxGeometry args={[w, b.height * ex, d]} />
      {hover && <Html center position={[0, (b.height * ex) / 2 + 3, 0]} zIndexRange={[10, 0]}><div className="pointer-events-none size-2 rounded-full bg-amber-300" /></Html>}
    </mesh>
  );
}

function Trees({ trees, f, ex }: { trees: { p: XY; r: number; h: number }[]; f: Frame; ex: number }) {
  const crowns = useRef<THREE.InstancedMesh>(null);
  const trunks = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const c = crowns.current;
    const tr = trunks.current;
    if (!c || !tr) return;
    const o = new THREE.Object3D();
    const color = new THREE.Color();
    trees.forEach((t, i) => {
      const g = groundAt(t.p);
      // crown: an ellipsoid on the upper 60% of the tree
      o.position.copy(f.toScene(t.p, g + t.h * 0.62));
      o.scale.set(t.r, t.h * 0.38 * ex, t.r);
      o.updateMatrix();
      c.setMatrixAt(i, o.matrix);
      c.setColorAt(i, color.setHSL(0.26 + ((i * 37) % 10) / 220, 0.42, 0.2 + ((i * 13) % 10) / 130));
      o.position.copy(f.toScene(t.p, g + t.h * 0.2));
      o.scale.set(Math.max(0.08, t.r * 0.09), t.h * 0.4 * ex, Math.max(0.08, t.r * 0.09));
      o.updateMatrix();
      tr.setMatrixAt(i, o.matrix);
    });
    c.instanceMatrix.needsUpdate = true;
    tr.instanceMatrix.needsUpdate = true;
    if (c.instanceColor) c.instanceColor.needsUpdate = true;
  }, [trees, f, ex]);
  if (!trees.length) return null;
  return (
    <>
      <instancedMesh ref={crowns} args={[undefined, undefined, trees.length]}>
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial roughness={0.95} flatShading />
      </instancedMesh>
      <instancedMesh ref={trunks} args={[undefined, undefined, trees.length]}>
        <cylinderGeometry args={[1, 1, 1, 6]} />
        <meshStandardMaterial color="#5b4630" roughness={1} />
      </instancedMesh>
    </>
  );
}

function Contour({ poly, f }: { poly: XY[]; f: Frame }) {
  const pts = useMemo(() => [...poly, poly[0]].map((q) => f.toScene(q, groundAt(q) + 2)), [poly, f]);
  return <Line points={pts} color="#ff9f43" lineWidth={3} dashed dashSize={6} gapSize={3} />;
}

// --- drone -------------------------------------------------------------------------------------------

/** DJI Matrice 4E-like quadcopter; drawn 4x larger so it reads in the chase view. */
const DRONE_SCALE = 4;

function Drone({ pose, f }: { pose: MutableRefObject<DronePose | null>; f: Frame }) {
  const group = useRef<THREE.Group>(null);
  const rotors = useRef<THREE.Mesh[]>([]);
  const yaw = useRef(0);
  useFrame((_, dt) => {
    const g = group.current;
    const p = pose.current;
    if (!g || !p) return;
    g.visible = true;
    const target = f.toScene(p.p, groundAt(p.p) + p.alt);
    g.position.lerp(target, 1 - Math.exp(-dt * 10));
    let dy = p.heading - yaw.current; // scene yaw: east = 0, north = +90° (counter-clockwise from above)
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    yaw.current += dy * (1 - Math.exp(-dt * 3));
    g.rotation.set(0, yaw.current, p.flying ? -0.12 : 0, "YXZ"); // nose slightly down in forward flight
    for (const r of rotors.current) r.rotation.y += dt * (p.flying || p.alt > 0.5 ? 60 : 0);
  });
  const arm = (a: number) => [Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55] as [number, number, number];
  return (
    <group ref={group} scale={DRONE_SCALE} visible={false}>
      <group rotation={[0, -Math.PI / 2, 0]}>
        <mesh>
          <boxGeometry args={[0.42, 0.16, 0.62]} />
          <meshStandardMaterial color="#2b2f36" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.1, 0]}>
          <boxGeometry args={[0.3, 0.05, 0.4]} />
          <meshStandardMaterial color="#3a3f48" />
        </mesh>
        {[Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4].map((a, i) => (
          <group key={i}>
            <mesh position={[arm(a)[0] / 2, 0, arm(a)[2] / 2]} rotation={[0, -a, Math.PI / 2]}>
              <cylinderGeometry args={[0.025, 0.025, 0.55, 8]} />
              <meshStandardMaterial color="#1f2328" />
            </mesh>
            <mesh position={[arm(a)[0], 0.05, arm(a)[2]]}>
              <cylinderGeometry args={[0.05, 0.05, 0.1, 10]} />
              <meshStandardMaterial color="#1f2328" />
            </mesh>
            <mesh ref={(m) => m && (rotors.current[i] = m)} position={[arm(a)[0], 0.11, arm(a)[2]]}>
              <cylinderGeometry args={[0.24, 0.24, 0.006, 24]} />
              <meshStandardMaterial color="#d1d5db" transparent opacity={0.35} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, -0.13, -0.22]}>
          <sphereGeometry args={[0.07, 12, 10]} />
          <meshStandardMaterial color="#111318" metalness={0.4} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.02, 0.31]}>
          <sphereGeometry args={[0.025, 8, 8]} />
          <meshBasicMaterial color="#22c55e" />
        </mesh>
      </group>
    </group>
  );
}

// --- cameras -----------------------------------------------------------------------------------------

function Cameras({ camera = "orbit", drone, f, grid, focus, highlight, spin }: SiteSceneProps & { f: Frame; grid: HeightGrid }) {
  const { camera: cam } = useThree();
  const controls = useRef<OrbitControlsImpl>(null);
  const look = useRef(new THREE.Vector3());
  const span = Math.max(grid.rect.x1 - grid.rect.x0, grid.rect.y1 - grid.rect.y0);
  const focusKey = focus ? focus.join(",") : "";
  const focusSize = highlight ? Math.max(...highlight.map((q) => Math.hypot(q[0] - (focus?.[0] ?? 0), q[1] - (focus?.[1] ?? 0)))) * 2 : 60;

  // Initial / reset view for the free camera: oblique from the south-west.
  useEffect(() => {
    if (camera !== "orbit") return;
    const target = focus ? f.toScene(focus, groundAt(focus)) : new THREE.Vector3(0, (grid.max - grid.min) * 0.3, 0);
    const d = focus ? Math.max(140, Math.min(span * 0.7, focusSize * 3.2)) : span * 0.75;
    cam.position.set(target.x - d * 0.45, target.y + d * 0.55, target.z + d * 0.75);
    cam.lookAt(target);
    controls.current?.target.copy(target);
    controls.current?.update();
  }, [camera, focusKey, span]); // eslint-disable-line react-hooks/exhaustive-deps

  useFrame((_, dt) => {
    const p = drone?.current;
    if (camera === "orbit" || !p) return;
    const g = groundAt(p.p);
    const d = f.toScene(p.p, g + p.alt);
    const fwd = new THREE.Vector3(Math.cos(p.heading), 0, -Math.sin(p.heading));
    let pos: THREE.Vector3;
    let tgt: THREE.Vector3;
    if (camera === "chase") {
      pos = d.clone().addScaledVector(fwd, -36).add(new THREE.Vector3(0, 9, 0));
      tgt = d.clone().addScaledVector(fwd, 40).add(new THREE.Vector3(0, -6, 0));
    } else if (camera === "onboard") {
      // Gimbal camera tilted ~35° down, looking along the flight direction.
      pos = d.clone().add(new THREE.Vector3(0, -1, 0));
      tgt = d.clone().addScaledVector(fwd, 100).add(new THREE.Vector3(0, -70, 0));
    } else {
      pos = d.clone().add(new THREE.Vector3(0, -1, 0));
      tgt = d.clone().addScaledVector(fwd, 0.5).add(new THREE.Vector3(0, -100, 0));
    }
    const k = 1 - Math.exp(-dt * (camera === "chase" ? 2.5 : 4));
    cam.position.lerp(pos, k);
    look.current.lerp(tgt, k);
    cam.lookAt(look.current);
  });

  return camera === "orbit" ? <OrbitControls ref={controls} makeDefault autoRotate={!!spin} autoRotateSpeed={0.6} maxPolarAngle={Math.PI / 2.1} minDistance={20} maxDistance={span * 2.5} /> : null;
}
