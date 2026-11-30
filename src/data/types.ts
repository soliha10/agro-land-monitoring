import type { Rect, XY } from "@/lib/geo";

export type Locale = "ru" | "uz" | "en";
export type Loc = Record<Locale, string>;

export type Epoch = 2025 | 2026;
/** What is on the ground in an epoch. June: wheat is ripe (or already harvested), cotton is young. */
export type Cover =
  | "cotton"
  | "wheat"
  | "wheat_stubble"
  | "orchard"
  | "orchard_young"
  | "vegetables"
  | "fallow"
  | "homestead";

export type LandCategory = "arable" | "orchard" | "homestead";

export interface Parcel {
  id: string;
  cadastral: string;
  poly: XY[];
  rect: Rect;
  areaHa: number;
  category: LandCategory;
  farmId: string | null;
  household: number | null;
  /** Crop declared by the farm for the season (the farm record). */
  declared: Cover;
  cover: Record<Epoch, Cover>;
  rowsVertical: boolean;
  canalId: string;
  block: string;
}

export interface Farm {
  id: string;
  name: string; // proper noun, the same in every language
  parcelIds: string[];
  areaHa: number;
}

export type CanalKind = "main" | "distributor" | "collector";
export interface Canal {
  id: string;
  kind: CanalKind;
  name: Loc;
  line: XY[];
  width: number;
  lined: boolean;
  lengthKm: number;
}

export interface Road {
  id: string;
  line: XY[];
  width: number;
  surface: "asphalt" | "gravel" | "dirt";
}

export interface Building {
  id: string;
  rect: Rect;
  roof: string;
  height: number;
  /** 2026-only buildings are the "new objects" of scenario 2. */
  since: Epoch;
  kind: "house" | "shed" | "warehouse" | "greenhouse";
}

export interface Tree {
  p: XY;
  r: number;
}

/** Ground-truth differences of the 2026 epoch, drawn by the renderer. */
export type Change =
  | { kind: "breach"; at: XY; spill: XY[] }
  /** Reeds in a north-south canal between two y coordinates. */
  | { kind: "reeds"; canalId: string; from: number; to: number }
  | { kind: "flood"; poly: XY[] }
  | { kind: "pump"; at: XY; pipe: XY[] }
  | { kind: "fence"; poly: XY[] }
  | { kind: "gravel"; rect: Rect }
  | { kind: "bales"; rect: Rect }
  | { kind: "straw"; rect: Rect };

export type SignalType =
  | "UNUSED_LAND"
  | "NEW_STRUCTURE"
  | "BOUNDARY_ENCROACHMENT"
  | "LAND_USE_CHANGE"
  | "CANAL_DAMAGE"
  | "CANAL_BLOCKAGE"
  | "WATERLOGGING"
  | "WATER_OFFTAKE";

export type Scenario = 1 | 2 | 3;

export type SignalStatus = "NEW" | "SURVEY_PLANNED" | "SURVEYED" | "CONFIRMED" | "REJECTED" | "SENT";

export interface SignalSeed {
  id: string;
  code: string;
  type: SignalType;
  scenario: Scenario;
  parcelId: string | null;
  canalId: string | null;
  contour: XY[];
  at: XY;
  /** Model output on the satellite pair: a possible change, never a finding. */
  satConfidence: number;
  detectedAt: string;
  /** What the detailed drone survey shows (fake AI on the orthophoto). */
  drone: { visible: boolean; confidence: number; finding: Loc };
  initial: SignalStatus;
  /** Survey area for the drone (metres). */
  surveyRect: Rect;
  surveyCorridor?: XY[];
}

export interface World {
  parcels: Parcel[];
  farms: Farm[];
  canals: Canal[];
  roads: Road[];
  buildings: Building[];
  trees: Tree[];
  changes: Change[];
  signals: SignalSeed[];
  epochs: Record<Epoch, { date: string; source: Loc }>;
}
