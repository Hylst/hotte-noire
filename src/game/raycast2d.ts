// ============================================================================
//  Raycasting 2D (plan x / z) — slab method contre AABB + intersection cercles
//  Utilisé par : cônes de vision, occlusion de la lumière, propagation du son,
//  portée des projectiles, lissage de chemin.
// ============================================================================
import type { Box, Circle, Vec2 } from './types';

const INF = Infinity;

/** Distance d'entrée t (>= 0) du rayon dans la boîte, Infinity sinon.
 *  Si l'origine est STRICTEMENT à l'intérieur, la boîte est ignorée
 *  (évite l'effondrement du cône quand un garde frôle un meuble). */
export function rayBox(ox: number, oz: number, dx: number, dz: number, b: Box): number {
  if (ox > b.minX && ox < b.maxX && oz > b.minZ && oz < b.maxZ) return INF;
  let tmin = 0;
  let tmax = INF;
  if (Math.abs(dx) < 1e-9) {
    if (ox <= b.minX || ox >= b.maxX) return INF;
  } else {
    const t1 = (b.minX - ox) / dx;
    const t2 = (b.maxX - ox) / dx;
    tmin = Math.max(tmin, Math.min(t1, t2));
    tmax = Math.min(tmax, Math.max(t1, t2));
  }
  if (Math.abs(dz) < 1e-9) {
    if (oz <= b.minZ || oz >= b.maxZ) return INF;
  } else {
    const t1 = (b.minZ - oz) / dz;
    const t2 = (b.maxZ - oz) / dz;
    tmin = Math.max(tmin, Math.min(t1, t2));
    tmax = Math.min(tmax, Math.max(t1, t2));
  }
  return tmin <= tmax ? tmin : INF;
}

/** Entrée du rayon dans un cercle (nuage de suie). Origine dedans => 0 (aveugle). */
export function rayCircle(ox: number, oz: number, dx: number, dz: number, c: Circle): number {
  const fx = ox - c.x;
  const fz = oz - c.z;
  const cc = fx * fx + fz * fz - c.r * c.r;
  if (cc <= 0) return 0;
  const b = fx * dx + fz * dz;
  const disc = b * b - cc; // |d| = 1
  if (disc < 0) return INF;
  const t = -b - Math.sqrt(disc);
  return t >= 0 ? t : INF;
}

/** Lance un rayon (direction unitaire) et renvoie la distance du premier obstacle (<= maxDist). */
export function castRay(
  ox: number, oz: number, dx: number, dz: number, maxDist: number,
  boxes: Box[], circles?: Circle[], ignoreOwner?: string,
): number {
  let best = maxDist;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (ignoreOwner !== undefined && b.owner === ignoreOwner) continue;
    const t = rayBox(ox, oz, dx, dz, b);
    if (t < best) best = t;
  }
  if (circles) {
    for (let i = 0; i < circles.length; i++) {
      const t = rayCircle(ox, oz, dx, dz, circles[i]);
      if (t < best) best = t;
    }
  }
  return best;
}

/** Vrai si le segment A->B est coupé par un obstacle. */
export function segmentBlocked(
  ax: number, az: number, bx: number, bz: number,
  boxes: Box[], circles?: Circle[], ignoreOwner?: string,
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return false;
  const t = castRay(ax, az, dx / len, dz / len, len, boxes, circles, ignoreOwner);
  return t < len - 1e-3;
}

export function pointInBox(x: number, z: number, b: Box, margin = 0): boolean {
  return x >= b.minX - margin && x <= b.maxX + margin && z >= b.minZ - margin && z <= b.maxZ + margin;
}

export function distToBox(x: number, z: number, b: Box): number {
  const dx = Math.max(b.minX - x, 0, x - b.maxX);
  const dz = Math.max(b.minZ - z, 0, z - b.maxZ);
  return Math.hypot(dx, dz);
}

/** Pousse un cercle hors des boîtes (collision glissante). Modifie `p` en place. */
export function resolveCircleBoxes(p: Vec2, r: number, boxes: Box[]): void {
  for (let iter = 0; iter < 3; iter++) {
    let moved = false;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (p.x < b.minX - r || p.x > b.maxX + r || p.z < b.minZ - r || p.z > b.maxZ + r) continue;
      const cx = Math.max(b.minX, Math.min(p.x, b.maxX));
      const cz = Math.max(b.minZ, Math.min(p.z, b.maxZ));
      let dx = p.x - cx;
      let dz = p.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 < 1e-10) {
        // centre à l'intérieur : sortir par la face la plus proche
        const l = p.x - b.minX, rr = b.maxX - p.x, t = p.z - b.minZ, bt = b.maxZ - p.z;
        const m = Math.min(l, rr, t, bt);
        if (m === l) p.x = b.minX - r;
        else if (m === rr) p.x = b.maxX + r;
        else if (m === t) p.z = b.minZ - r;
        else p.z = b.maxZ + r;
      } else {
        const d = Math.sqrt(d2);
        dx /= d; dz /= d;
        p.x = cx + dx * r;
        p.z = cz + dz * r;
      }
      moved = true;
    }
    if (!moved) break;
  }
}

/** Écart angulaire normalisé dans [-PI, PI]. */
export function angleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
