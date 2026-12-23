// ============================================================================
//  Géométrie 2D pure du niveau : murs fusionnés, boîtes de meubles, cachettes.
//  Matrice : '#' mur, 'W' mur-fenêtre, '_' extérieur,
//            'c' tapis, 't' carrelage, 'p' parquet, 'g' parquet grinçant.
// ============================================================================
import { FURNITURE_TRAITS } from './types';
import type { Box, FloorKind, FurnitureDef, Facing } from './types';

export function isWallChar(ch: string): boolean {
  return ch === '#' || ch === 'W';
}

export function floorKindOfChar(ch: string): FloorKind {
  switch (ch) {
    case 'c': return 'carpet';
    case 't': return 'tile';
    case 'p': return 'parquet';
    case 'g': return 'creaky';
    default: return 'void';
  }
}

export function floorKindAt(grid: string[], x: number, z: number): FloorKind {
  const j = Math.floor(z);
  const i = Math.floor(x);
  if (j < 0 || j >= grid.length || i < 0 || i >= grid[0].length) return 'void';
  return floorKindOfChar(grid[j][i]);
}

/** Fusionne les cellules de mur en rectangles (runs horizontaux puis fusion verticale). */
export function mergeWalls(grid: string[]): Box[] {
  const rects: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [];
  let prevRow: typeof rects = [];
  for (let j = 0; j < grid.length; j++) {
    const row = grid[j];
    const current: typeof rects = [];
    let i = 0;
    while (i < row.length) {
      if (!isWallChar(row[i])) { i++; continue; }
      let k = i;
      while (k < row.length && isWallChar(row[k])) k++;
      const above = prevRow.find((r) => r.minX === i && r.maxX === k);
      if (above) {
        above.maxZ = j + 1;
        current.push(above);
      } else {
        const r = { minX: i, maxX: k, minZ: j, maxZ: j + 1 };
        rects.push(r);
        current.push(r);
      }
      i = k;
    }
    prevRow = current;
  }
  return rects.map((r) => ({ ...r, owner: 'wall' }));
}

export function furnitureBox(def: FurnitureDef, id: string): Box {
  return {
    minX: def.x - def.w / 2,
    maxX: def.x + def.w / 2,
    minZ: def.z - def.d / 2,
    maxZ: def.z + def.d / 2,
    owner: id,
  };
}

/** Zone où l'on peut se cacher : sous (table, lit) ou derrière (canapé). */
export function hideZoneOf(def: FurnitureDef, box: Box): Box | null {
  const hide = FURNITURE_TRAITS[def.type].hide;
  if (hide === 'none') return null;
  if (hide === 'under') {
    return { minX: box.minX + 0.1, maxX: box.maxX - 0.1, minZ: box.minZ + 0.1, maxZ: box.maxZ - 0.1, owner: box.owner };
  }
  const depth = 0.95;
  const face: Facing = def.face ?? 's';
  switch (face) {
    case 'n': return { minX: box.minX, maxX: box.maxX, minZ: box.maxZ, maxZ: box.maxZ + depth, owner: box.owner };
    case 's': return { minX: box.minX, maxX: box.maxX, minZ: box.minZ - depth, maxZ: box.minZ, owner: box.owner };
    case 'e': return { minX: box.minX - depth, maxX: box.minX, minZ: box.minZ, maxZ: box.maxZ, owner: box.owner };
    default: return { minX: box.maxX, maxX: box.maxX + depth, minZ: box.minZ, maxZ: box.maxZ, owner: box.owner };
  }
}

export interface FurnitureInst {
  id: string;
  def: FurnitureDef;
  box: Box;
  solid: boolean;
  blocksVision: boolean;
  crawlUnder: boolean;
  hideZone: Box | null;
}

export function buildInstances(defs: FurnitureDef[]): FurnitureInst[] {
  return defs.map((def, n) => {
    const id = def.id ?? `${def.type}-${n}`;
    const t = FURNITURE_TRAITS[def.type];
    const box = furnitureBox(def, id);
    return {
      id,
      def,
      box,
      solid: t.solid,
      blocksVision: t.blocksVision,
      crawlUnder: t.hide === 'under',
      hideZone: hideZoneOf(def, box),
    };
  });
}
