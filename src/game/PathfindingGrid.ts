// ============================================================================
//  PathfindingGrid — grille de navigation 0.5 m + algorithme A* (A-Star)
//
//  • Les cellules proches des meubles (< 0.42 m du bord) ou dans les murs sont
//    bloquées : un agent de rayon 0.3 m ne peut donc jamais être guidé contre
//    l'angle d'une table.
//  • Voisinage 8 directions, diagonales interdites si un côté est bloqué
//    (pas de coupe de coin), heuristique octile, tas binaire.
//  • Les cellules proches d'un obstacle ont un coût majoré : les chemins
//    préfèrent le milieu des couloirs et des portes.
//  • Lissage "string pulling" avec test de dégagement latéral.
// ============================================================================
import type { Box, Vec2 } from './types';
import { isWallChar } from './geometry';
import { distToBox } from './raycast2d';

const SQRT2 = Math.SQRT2;
const DIRS: Array<[number, number, number]> = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, SQRT2], [1, -1, SQRT2], [-1, 1, SQRT2], [-1, -1, SQRT2],
];

export class PathfindingGrid {
  static readonly CELL = 0.5;
  readonly cols: number;
  readonly rows: number;
  readonly blocked: Uint8Array;
  readonly cost: Float32Array;

  constructor(widthM: number, heightM: number) {
    this.cols = Math.ceil(widthM / PathfindingGrid.CELL);
    this.rows = Math.ceil(heightM / PathfindingGrid.CELL);
    this.blocked = new Uint8Array(this.cols * this.rows);
    this.cost = new Float32Array(this.cols * this.rows).fill(1);
  }

  /** Construit la grille depuis la matrice du niveau et les boîtes solides. */
  static build(grid: string[], walls: Box[], solids: Box[]): PathfindingGrid {
    const g = new PathfindingGrid(grid[0].length, grid.length);
    const c = PathfindingGrid.CELL;
    for (let cz = 0; cz < g.rows; cz++) {
      for (let cx = 0; cx < g.cols; cx++) {
        const x = (cx + 0.5) * c;
        const z = (cz + 0.5) * c;
        const ch = grid[Math.floor(z)][Math.floor(x)];
        const idx = cz * g.cols + cx;
        if (isWallChar(ch) || ch === '_') { g.blocked[idx] = 1; continue; }
        let minD = Infinity;
        for (let k = 0; k < solids.length; k++) minD = Math.min(minD, distToBox(x, z, solids[k]));
        if (minD < 0.42) { g.blocked[idx] = 1; continue; }
        let near = minD;
        for (let k = 0; k < walls.length; k++) near = Math.min(near, distToBox(x, z, walls[k]));
        if (near < 0.6) g.cost[idx] = 1.7;
      }
    }
    return g;
  }

  cellX(x: number): number { return Math.floor(x / PathfindingGrid.CELL); }
  cellZ(z: number): number { return Math.floor(z / PathfindingGrid.CELL); }

  isFreeCell(cx: number, cz: number): boolean {
    if (cx < 0 || cz < 0 || cx >= this.cols || cz >= this.rows) return false;
    return this.blocked[cz * this.cols + cx] === 0;
  }

  isFreeAt(x: number, z: number): boolean {
    return this.isFreeCell(this.cellX(x), this.cellZ(z));
  }

  centerOf(cx: number, cz: number): Vec2 {
    return { x: (cx + 0.5) * PathfindingGrid.CELL, z: (cz + 0.5) * PathfindingGrid.CELL };
  }

  /** Cellule libre la plus proche d'un point (recherche en anneaux). */
  nearestFree(x: number, z: number, maxRing = 14): { cx: number; cz: number } | null {
    const c0x = this.cellX(x);
    const c0z = this.cellZ(z);
    if (this.isFreeCell(c0x, c0z)) return { cx: c0x, cz: c0z };
    for (let r = 1; r <= maxRing; r++) {
      let best: { cx: number; cz: number } | null = null;
      let bestD = Infinity;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const cx = c0x + dx;
          const cz = c0z + dz;
          if (!this.isFreeCell(cx, cz)) continue;
          const p = this.centerOf(cx, cz);
          const d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
          if (d < bestD) { bestD = d; best = { cx, cz }; }
        }
      }
      if (best) return best;
    }
    return null;
  }

  /** Point navigable le plus proche (utilitaire pour snapper un objectif). */
  snap(x: number, z: number): Vec2 {
    const n = this.nearestFree(x, z);
    return n ? this.centerOf(n.cx, n.cz) : { x, z };
  }

  /** Segment dégagé pour un agent de ~0.3 m de rayon ? */
  lineClear(ax: number, az: number, bx: number, bz: number): boolean {
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 1e-6) return true;
    const ux = dx / len;
    const uz = dz / len;
    const nx = -uz * 0.2;
    const nz = ux * 0.2;
    const steps = Math.ceil(len / 0.2);
    for (let s = 0; s <= steps; s++) {
      const t = Math.min(len, s * 0.2);
      const px = ax + ux * t;
      const pz = az + uz * t;
      if (!this.isFreeAt(px, pz)) return false;
      if (!this.isFreeAt(px + nx, pz + nz)) return false;
      if (!this.isFreeAt(px - nx, pz - nz)) return false;
    }
    return true;
  }

  /** A* — renvoie la liste de points à suivre (sans le point de départ), ou null. */
  findPath(sx: number, sz: number, ex: number, ez: number): Vec2[] | null {
    const s = this.nearestFree(sx, sz);
    const g = this.nearestFree(ex, ez);
    if (!s || !g) return null;
    const goalExact = this.isFreeAt(ex, ez);
    const goalPt: Vec2 = goalExact ? { x: ex, z: ez } : this.centerOf(g.cx, g.cz);
    if (s.cx === g.cx && s.cz === g.cz) return [goalPt];

    const cols = this.cols;
    const n = cols * this.rows;
    const gScore = new Float32Array(n).fill(Infinity);
    const parent = new Int32Array(n).fill(-1);
    const closed = new Uint8Array(n);
    const startI = s.cz * cols + s.cx;
    const goalI = g.cz * cols + g.cx;

    // tas binaire (clé f, valeur indice de cellule) — suppression paresseuse
    const hKeys: number[] = [];
    const hVals: number[] = [];
    const push = (k: number, v: number) => {
      let i = hKeys.length;
      hKeys.push(k); hVals.push(v);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (hKeys[p] <= hKeys[i]) break;
        [hKeys[p], hKeys[i]] = [hKeys[i], hKeys[p]];
        [hVals[p], hVals[i]] = [hVals[i], hVals[p]];
        i = p;
      }
    };
    const pop = (): number => {
      const top = hVals[0];
      const lastK = hKeys.pop() as number;
      const lastV = hVals.pop() as number;
      if (hKeys.length > 0) {
        hKeys[0] = lastK; hVals[0] = lastV;
        let i = 0;
        for (;;) {
          const l = i * 2 + 1;
          const r = l + 1;
          let m = i;
          if (l < hKeys.length && hKeys[l] < hKeys[m]) m = l;
          if (r < hKeys.length && hKeys[r] < hKeys[m]) m = r;
          if (m === i) break;
          [hKeys[m], hKeys[i]] = [hKeys[i], hKeys[m]];
          [hVals[m], hVals[i]] = [hVals[i], hVals[m]];
          i = m;
        }
      }
      return top;
    };
    const heur = (cx: number, cz: number) => {
      const dx = Math.abs(cx - g.cx);
      const dz = Math.abs(cz - g.cz);
      return (dx + dz) + (SQRT2 - 2) * Math.min(dx, dz);
    };

    gScore[startI] = 0;
    push(heur(s.cx, s.cz), startI);
    let found = false;
    while (hKeys.length > 0) {
      const cur = pop();
      if (closed[cur]) continue;
      closed[cur] = 1;
      if (cur === goalI) { found = true; break; }
      const cx = cur % cols;
      const cz = (cur - cx) / cols;
      for (let d = 0; d < 8; d++) {
        const [dx, dz, w] = DIRS[d];
        const nx = cx + dx;
        const nz = cz + dz;
        if (!this.isFreeCell(nx, nz)) continue;
        if (dx !== 0 && dz !== 0) {
          // pas de coupe de coin : les deux cases latérales doivent être libres
          if (!this.isFreeCell(cx + dx, cz) || !this.isFreeCell(cx, cz + dz)) continue;
        }
        const ni = nz * cols + nx;
        if (closed[ni]) continue;
        const ng = gScore[cur] + w * this.cost[ni];
        if (ng < gScore[ni]) {
          gScore[ni] = ng;
          parent[ni] = cur;
          push(ng + heur(nx, nz), ni);
        }
      }
    }
    if (!found) return null;

    const cells: Vec2[] = [];
    for (let i = goalI; i !== -1; i = parent[i]) {
      const cx = i % cols;
      cells.push(this.centerOf(cx, (i - cx) / cols));
    }
    cells.reverse();
    cells[0] = { x: sx, z: sz };
    cells[cells.length - 1] = goalPt;
    return this.smooth(cells);
  }

  /** String pulling : garde le plus petit nombre de points avec visibilité directe. */
  private smooth(pts: Vec2[]): Vec2[] {
    const out: Vec2[] = [];
    let a = 0;
    while (a < pts.length - 1) {
      let pick = a + 1;
      for (let j = pts.length - 1; j > a + 1; j--) {
        if (this.lineClear(pts[a].x, pts[a].z, pts[j].x, pts[j].z)) { pick = j; break; }
      }
      out.push(pts[pick]);
      a = pick;
    }
    return out;
  }
}
