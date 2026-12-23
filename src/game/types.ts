// ============================================================================
//  Types partagés — LA HOTTE NOIRE : L'Ombre de la Nuit Sainte
//  (module pur : aucune dépendance à Three.js pour pouvoir être testé en Node)
// ============================================================================

export type GameState = 'MENU' | 'PLAYING' | 'ALERT_ESCAPE' | 'VICTORY' | 'GAMEOVER';
export type FloorKind = 'carpet' | 'tile' | 'parquet' | 'creaky' | 'void';
export type EnemyState = 'PATROL' | 'INVESTIGATE' | 'SUSPICIOUS' | 'ALERT';
export type EnemyKind = 'father' | 'child' | 'dog';
export type Facing = 'n' | 's' | 'e' | 'w';
export type GadgetKind = 'coal' | 'soot' | 'nonos';

export type Difficulty = 'apprenti' | 'rodeur' | 'fantome';

export interface DifficultyConfig {
  id: Difficulty;
  name: string;
  desc: string;
  visionMul: number;
  suspMul: number;
  smellMul: number;
  panicMul: number;
}

export const DIFFICULTY_ORDER: Difficulty[] = ['apprenti', 'rodeur', 'fantome'];

export const DIFFICULTIES: Record<Difficulty, DifficultyConfig> = {
  apprenti: {
    id: 'apprenti',
    name: 'Apprenti',
    desc: 'Gardiens moins attentifs, chien moins sensible et alerte plus longue.',
    visionMul: 0.8,
    suspMul: 0.65,
    smellMul: 0.72,
    panicMul: 1.3,
  },
  rodeur: {
    id: 'rodeur',
    name: 'Rôdeur',
    desc: 'L\'équilibre de référence de la Nuit Sainte.',
    visionMul: 1,
    suspMul: 1,
    smellMul: 1,
    panicMul: 1,
  },
  fantome: {
    id: 'fantome',
    name: 'Fantôme',
    desc: 'Gardiens plus vigilants, chien plus sensible et alerte plus courte.',
    visionMul: 1.15,
    suspMul: 1.35,
    smellMul: 1.2,
    panicMul: 0.8,
  },
};

export type FurnitureType =
  | 'sofa' | 'armchair' | 'table' | 'coffeetable' | 'bed' | 'wardrobe'
  | 'bookshelf' | 'counter' | 'fridge' | 'rug' | 'lamp' | 'tree'
  | 'fireplace' | 'plant' | 'chest' | 'dogbed' | 'dresser';

/** Boîte alignée sur les axes dans le plan (x, z). 1 unité = 1 mètre. */
export interface Box {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
  /** identifiant du meuble propriétaire (permet d'ignorer sa propre ombre) */
  owner?: string;
}

export interface Circle {
  x: number;
  z: number;
  r: number;
}

export interface Vec2 {
  x: number;
  z: number;
}

// ----------------------------------------------------------------------------
//  Définition de niveau (données)
// ----------------------------------------------------------------------------
export interface RoomDef {
  id: string;
  name: string;
  /** coordonnées de cellules (incluses) */
  x0: number; z0: number; x1: number; z1: number;
}

export interface FurnitureDef {
  id?: string;
  type: FurnitureType;
  /** centre, en mètres */
  x: number;
  z: number;
  /** empreinte au sol (m) : w selon X, d selon Z */
  w: number;
  d: number;
  face?: Facing;
  color?: number;
  exit?: boolean;
}

export interface LightDef {
  room: string;
  kind: 'lamp' | 'ceiling' | 'sconce';
  x: number;
  z: number;
  wall?: Facing; // sconce : mur de fixation
  radius?: number;
}

export interface SwitchDef { room: string; x: number; z: number; wall: Facing }
export interface PlugDef { tree: string; x: number; z: number; wall: Facing }
export interface GiftDef { x: number; z: number; tree: string; color: number }

export interface EnemyDef {
  kind: EnemyKind;
  x: number;
  z: number;
  /** père : [x, z, attente en s] */
  route?: Array<[number, number, number]>;
  /** enfant : points d'intérêt */
  spots?: Array<{ x: number; z: number; kind: 'hide' | 'peek' }>;
  speed?: number;
}

export interface LevelDef {
  id: number;
  name: string;
  subtitle: string;
  intro: string;
  grid: string[];
  rooms: RoomDef[];
  furniture: FurnitureDef[];
  lights: LightDef[];
  switches: SwitchDef[];
  plugs: PlugDef[];
  gifts: GiftDef[];
  snack: { x: number; z: number };
  enemies: EnemyDef[];
  debris: Array<[number, number]>;
  spawn: Vec2;
  gadgets: Record<GadgetKind, number>;
}

// ----------------------------------------------------------------------------
//  Constantes de gameplay (centralisées pour l'équilibrage)
// ----------------------------------------------------------------------------
export const CFG = {
  PLAYER_RADIUS: 0.3,
  WALK_SPEED: 3.0,
  SPRINT_SPEED: 5.8,
  CROUCH_SPEED: 1.45,
  WALL_HEIGHT: 1.6,
  CAMERA_PITCH_DEG: 65,
  CAMERA_DIST: 16.5,
  CAMERA_LOOKAHEAD: 2.5,
  VISION_RAYS: 40,
  NOISE_WALK: 1.5,
  NOISE_SPRINT: 6.5,
  NOISE_CREAK: 7.0,
  NOISE_DEBRIS: 9.0,
  NOISE_COAL: 8.0,
  NOISE_BARK: 12.0,
  SOOT_RADIUS: 3.5,
  SOOT_DURATION: 8,
  NONOS_SLEEP: 20,
  DOG_SMELL_RADIUS: 3.5,
  DOG_SPRINT_WAKE: 6.0,
  PANIC_TIME: 10,
  SABOTAGE_HOLD: 1.5,
  THROW_RANGE: 11,
} as const;

export const FURNITURE_TRAITS: Record<
  FurnitureType,
  { solid: boolean; blocksVision: boolean; hide: 'none' | 'under' | 'behind' }
> = {
  sofa: { solid: true, blocksVision: true, hide: 'behind' },
  armchair: { solid: true, blocksVision: false, hide: 'none' },
  table: { solid: true, blocksVision: false, hide: 'under' },
  coffeetable: { solid: true, blocksVision: false, hide: 'none' },
  bed: { solid: true, blocksVision: false, hide: 'under' },
  wardrobe: { solid: true, blocksVision: true, hide: 'none' },
  bookshelf: { solid: true, blocksVision: true, hide: 'none' },
  counter: { solid: true, blocksVision: false, hide: 'none' },
  fridge: { solid: true, blocksVision: true, hide: 'none' },
  rug: { solid: false, blocksVision: false, hide: 'none' },
  lamp: { solid: true, blocksVision: false, hide: 'none' },
  tree: { solid: true, blocksVision: true, hide: 'none' },
  fireplace: { solid: true, blocksVision: true, hide: 'none' },
  plant: { solid: true, blocksVision: false, hide: 'none' },
  chest: { solid: true, blocksVision: false, hide: 'none' },
  dogbed: { solid: false, blocksVision: false, hide: 'none' },
  dresser: { solid: true, blocksVision: false, hide: 'none' },
};
