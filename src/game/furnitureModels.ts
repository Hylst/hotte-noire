// ============================================================================
//  Mobilier 3D procédural (boîtes, cylindres, sphères) — zéro asset externe.
//  Les meshes statiques de chaque meuble sont fusionnés par matériau.
// ============================================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FurnitureInst } from './geometry';

const cache = new Map<string, THREE.MeshStandardMaterial>();

export function mat(color: number, rough = 0.85, metal = 0, emissive = 0, ei = 0): THREE.MeshStandardMaterial {
  const key = `${color}|${rough}|${metal}|${emissive}|${ei}`;
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, emissive, emissiveIntensity: ei });
    cache.set(key, m);
  }
  return m;
}

function bx(p: THREE.Object3D, w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  p.add(mesh);
  return mesh;
}
function cyl(p: THREE.Object3D, rt: number, rb: number, h: number, m: THREE.Material, x: number, y: number, z: number, seg = 14): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
  mesh.position.set(x, y, z);
  p.add(mesh);
  return mesh;
}
function sph(p: THREE.Object3D, r: number, m: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), m);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  p.add(mesh);
  return mesh;
}

/** Fusionne les meshes statiques (enfants directs) par matériau. */
export function mergeStatic(g: THREE.Group): void {
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const list: THREE.Mesh[] = [];
  g.children.forEach((c) => { if (c instanceof THREE.Mesh && !c.userData.dynamic) list.push(c); });
  for (const m of list) {
    m.updateMatrix();
    const geo = m.geometry.clone();
    geo.applyMatrix4(m.matrix);
    const mt = m.material as THREE.Material;
    if (!byMat.has(mt)) byMat.set(mt, []);
    byMat.get(mt)!.push(geo);
    g.remove(m);
    m.geometry.dispose();
  }
  byMat.forEach((geos, mt) => {
    const merged = mergeGeometries(geos, false);
    geos.forEach((x) => x.dispose());
    if (merged) g.add(new THREE.Mesh(merged, mt));
  });
}

const BOOK_COLORS = [0x7a1f2e, 0x1f4a34, 0x2a3f7a, 0x8a6a2a, 0x4a2a5a, 0x5a3a22, 0x2a5a5a];

export const TREE_BULB_COLORS = [0xff3b3b, 0xffd24a, 0x4aa8ff, 0x52e07a];

export interface FurnitureBuild {
  group: THREE.Group;
  bulbMats?: THREE.MeshStandardMaterial[];
  shadeMat?: THREE.MeshStandardMaterial;
  flames?: THREE.Mesh[];
}

export function buildFurniture(inst: FurnitureInst, index: number): FurnitureBuild {
  const def = inst.def;
  const face = def.face ?? 's';
  const swap = face === 'e' || face === 'w';
  const lw = swap ? def.d : def.w;
  const ld = swap ? def.w : def.d;
  const g = new THREE.Group();
  g.position.set(def.x, 0, def.z);
  g.rotation.y = face === 's' ? 0 : face === 'n' ? Math.PI : face === 'e' ? Math.PI / 2 : -Math.PI / 2;
  const out: FurnitureBuild = { group: g };
  const alt = index % 2 === 0;

  switch (def.type) {
    case 'sofa':
    case 'armchair': {
      const col = def.color ?? (def.type === 'sofa' ? (alt ? 0x6b1f2a : 0x1f4a3a) : 0x7a5a1f);
      const m = mat(col, 0.95);
      const mLight = mat(col, 0.95);
      bx(g, lw, 0.36, ld, m, 0, 0.28, 0);
      bx(g, lw, 0.85, 0.26, m, 0, 0.55, -ld / 2 + 0.13);
      bx(g, 0.24, 0.6, ld, m, -(lw / 2 - 0.12), 0.42, 0);
      bx(g, 0.24, 0.6, ld, m, lw / 2 - 0.12, 0.42, 0);
      const n = Math.max(1, Math.round((lw - 0.4) / 0.95));
      const cw = (lw - 0.52) / n;
      for (let i = 0; i < n; i++) bx(g, cw - 0.04, 0.16, ld - 0.4, mLight, -((n - 1) / 2) * cw + i * cw, 0.54, 0.12);
      const gold = mat(0xc9a13a, 0.4, 0.8);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => bx(g, 0.07, 0.1, 0.07, gold, sx * (lw / 2 - 0.1), 0.05, sz * (ld / 2 - 0.1)));
      break;
    }
    case 'table': {
      const wood = mat(0x4a2e1a, 0.6);
      bx(g, lw, 0.07, ld, wood, 0, 0.76, 0);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => bx(g, 0.09, 0.73, 0.09, wood, sx * (lw / 2 - 0.12), 0.365, sz * (ld / 2 - 0.12)));
      bx(g, lw * 0.72, 0.012, Math.min(0.4, ld * 0.5), mat(0x8a1c24, 0.9), 0, 0.806, 0);
      const chairM = mat(0x5a3a22, 0.7);
      const n = Math.max(1, Math.floor(lw / 1.1));
      for (const s of [-1, 1]) {
        for (let i = 0; i < n; i++) {
          const cx = (i - (n - 1) / 2) * 1.0;
          const cz = s * (ld / 2 - 0.22);
          bx(g, 0.4, 0.05, 0.4, chairM, cx, 0.45, cz);
          bx(g, 0.4, 0.46, 0.05, chairM, cx, 0.7, cz + s * 0.18);
          [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([ax, az]) => bx(g, 0.04, 0.43, 0.04, chairM, cx + ax * 0.17, 0.215, cz + az * 0.17));
        }
      }
      break;
    }
    case 'coffeetable': {
      const wood = mat(0x3a2414, 0.5);
      bx(g, lw, 0.06, ld, wood, 0, 0.4, 0);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => bx(g, 0.07, 0.38, 0.07, wood, sx * (lw / 2 - 0.08), 0.19, sz * (ld / 2 - 0.08)));
      cyl(g, 0.09, 0.07, 0.12, mat(0xd8d2c0, 0.4), 0.2, 0.49, 0, 10);
      break;
    }
    case 'bed': {
      const wood = mat(0x4a2e1a, 0.6);
      bx(g, lw, 0.28, ld, wood, 0, 0.24, 0);
      bx(g, lw - 0.1, 0.2, ld - 0.14, mat(0xe9e4da, 0.95), 0, 0.5, 0);
      bx(g, lw - 0.08, 0.1, ld * 0.62, mat(def.color ?? (alt ? 0x2a4a8a : 0x7a1f3a), 0.95), 0, 0.62, ld * 0.17);
      const pill = mat(0xf4f1ea, 0.95);
      if (lw > 1.5) { bx(g, lw * 0.4, 0.12, 0.34, pill, -lw * 0.23, 0.66, -ld / 2 + 0.3); bx(g, lw * 0.4, 0.12, 0.34, pill, lw * 0.23, 0.66, -ld / 2 + 0.3); }
      else bx(g, lw * 0.7, 0.12, 0.34, pill, 0, 0.66, -ld / 2 + 0.3);
      bx(g, lw, 0.9, 0.1, wood, 0, 0.6, -ld / 2 + 0.05);
      bx(g, lw, 0.42, 0.08, wood, 0, 0.35, ld / 2 - 0.04);
      break;
    }
    case 'wardrobe': {
      const wood = mat(0x3a2418, 0.6);
      bx(g, lw, 1.9, ld, wood, 0, 0.95, 0);
      bx(g, lw + 0.06, 0.08, ld + 0.04, mat(0x57361f, 0.6), 0, 1.94, 0);
      bx(g, 0.025, 1.7, 0.02, mat(0x140c08, 0.9), 0, 0.95, ld / 2 + 0.005);
      const gold = mat(0xc9a13a, 0.35, 0.85);
      sph(g, 0.035, gold, -0.1, 0.95, ld / 2 + 0.03);
      sph(g, 0.035, gold, 0.1, 0.95, ld / 2 + 0.03);
      break;
    }
    case 'bookshelf': {
      const wood = mat(0x35200f, 0.65);
      bx(g, lw, 1.8, ld, mat(0x1c1109, 0.9), 0, 0.9, 0);
      [0.02, 0.62, 1.2, 1.78].forEach((y) => bx(g, lw, 0.05, ld, wood, 0, y, 0.0));
      bx(g, 0.05, 1.8, ld, wood, -lw / 2 + 0.025, 0.9, 0);
      bx(g, 0.05, 1.8, ld, wood, lw / 2 - 0.025, 0.9, 0);
      let seed = Math.floor(def.x * 13 + def.z * 7);
      const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      [0.05, 0.64, 1.22].forEach((y) => {
        let x = -lw / 2 + 0.1;
        while (x < lw / 2 - 0.3) {
          const w = 0.18 + rnd() * 0.18;
          const h = 0.34 + rnd() * 0.16;
          bx(g, w, h, ld * 0.72, mat(BOOK_COLORS[Math.floor(rnd() * BOOK_COLORS.length)], 0.8), x + w / 2, y + h / 2 + 0.03, 0.04);
          x += w + 0.03;
        }
      });
      break;
    }
    case 'counter': {
      bx(g, lw, 0.88, ld, mat(0x2f4858, 0.7), 0, 0.44, 0);
      bx(g, lw + 0.04, 0.05, ld + 0.04, mat(0xcfd3d8, 0.25, 0.1), 0, 0.905, 0);
      for (let i = 1; i < Math.floor(lw); i++) bx(g, 0.02, 0.8, 0.02, mat(0x101820, 0.9), -lw / 2 + i, 0.44, ld / 2 + 0.005);
      bx(g, 0.7, 0.04, 0.45, mat(0x14181e, 0.4, 0.6), -lw / 2 + 0.9, 0.93, 0);
      cyl(g, 0.12, 0.12, 0.03, mat(0x111111, 0.5), lw / 2 - 0.5, 0.94, -0.12, 12);
      cyl(g, 0.12, 0.12, 0.03, mat(0x111111, 0.5), lw / 2 - 0.5, 0.94, 0.14, 12);
      break;
    }
    case 'fridge': {
      bx(g, lw, 1.85, ld, mat(0xdfe5ec, 0.35, 0.3), 0, 0.925, 0);
      bx(g, lw - 0.02, 0.02, 0.02, mat(0x555d68, 0.5), 0, 1.15, ld / 2 + 0.005);
      bx(g, 0.04, 0.5, 0.05, mat(0x8a929e, 0.3, 0.8), lw / 2 - 0.15, 1.45, ld / 2 + 0.03);
      bx(g, 0.04, 0.4, 0.05, mat(0x8a929e, 0.3, 0.8), lw / 2 - 0.15, 0.7, ld / 2 + 0.03);
      break;
    }
    case 'rug': {
      bx(g, lw + 0.12, 0.012, ld + 0.12, mat(0xc9a13a, 0.7), 0, 0.006, 0);
      bx(g, lw, 0.02, ld, mat(def.color ?? 0x6a1d2c, 0.98), 0, 0.012, 0);
      break;
    }
    case 'lamp': {
      const gold = mat(0xc9a13a, 0.4, 0.8);
      cyl(g, 0.17, 0.19, 0.05, gold, 0, 0.025, 0);
      cyl(g, 0.022, 0.022, 1.45, gold, 0, 0.75, 0, 8);
      const shade = new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffb860, emissiveIntensity: 1.6, roughness: 0.9 });
      const s = cyl(g, 0.13, 0.22, 0.3, shade, 0, 1.58, 0, 14);
      s.userData.dynamic = true;
      out.shadeMat = shade;
      break;
    }
    case 'plant': {
      cyl(g, 0.2, 0.15, 0.32, mat(0x9a4a2a, 0.9), 0, 0.16, 0, 10);
      const leaf = mat(0x2a6a32, 0.8);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        sph(g, 0.16, leaf, Math.cos(a) * 0.13, 0.55 + (i % 2) * 0.12, Math.sin(a) * 0.13, 1, 1.5, 0.7);
      }
      break;
    }
    case 'chest': {
      bx(g, lw, 0.46, ld, mat(0x4a2e1a, 0.6), 0, 0.23, 0);
      bx(g, lw + 0.02, 0.12, ld + 0.02, mat(0x5a3a22, 0.6), 0, 0.52, 0);
      const gold = mat(0xc9a13a, 0.4, 0.8);
      bx(g, 0.06, 0.6, ld + 0.03, gold, -lw / 3, 0.28, 0);
      bx(g, 0.06, 0.6, ld + 0.03, gold, lw / 3, 0.28, 0);
      break;
    }
    case 'dresser': {
      bx(g, lw, 0.85, ld, mat(0x4a2e1a, 0.6), 0, 0.425, 0);
      bx(g, lw + 0.04, 0.04, ld + 0.04, mat(0x5a3a22, 0.5), 0, 0.87, 0);
      const gold = mat(0xc9a13a, 0.4, 0.8);
      [0.2, 0.45, 0.7].forEach((y) => { bx(g, lw - 0.1, 0.012, 0.01, mat(0x120a06, 1), 0, y - 0.1, ld / 2 + 0.003); sph(g, 0.025, gold, 0, y, ld / 2 + 0.02); });
      break;
    }
    case 'dogbed': {
      const r = Math.min(lw, ld) / 2;
      cyl(g, r, r * 0.95, 0.14, mat(0x7a1020, 0.95), 0, 0.07, 0, 20);
      cyl(g, r * 0.8, r * 0.8, 0.08, mat(0xa02a3c, 0.95), 0, 0.16, 0, 20);
      const gold = mat(0xc9a13a, 0.4, 0.8);
      for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; sph(g, 0.05, gold, Math.cos(a) * r, 0.08, Math.sin(a) * r); }
      break;
    }
    case 'tree': {
      const bulbMats = TREE_BULB_COLORS.map((c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2.2, roughness: 0.4 }));
      out.bulbMats = bulbMats;
      cyl(g, 0.12, 0.16, 0.5, mat(0x4a2e1a, 0.9), 0, 0.25, 0, 8);
      const leaf = mat(0x14502a, 0.9);
      const layers: Array<[number, number, number]> = [[0.92, 1.0, 0.9], [0.74, 1.0, 1.5], [0.56, 0.95, 2.05], [0.38, 0.9, 2.55]];
      layers.forEach(([r, h, y]) => cyl(g, 0.02, r, h, leaf, 0, y, 0, 16));
      cyl(g, 1.0, 1.0, 0.08, mat(0x8a1c24, 0.9), 0, 0.04, 0, 20);
      cyl(g, 1.02, 1.02, 0.03, mat(0xf0ece0, 0.9), 0, 0.09, 0, 20);
      const gold = new THREE.MeshStandardMaterial({ color: 0xffd24a, emissive: 0xffb800, emissiveIntensity: 1.8, metalness: 0.5, roughness: 0.3 });
      out.bulbMats.push(gold);
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), gold);
      star.position.set(0, 3.08, 0); star.scale.set(1, 1.2, 0.6);
      g.add(star);
      [[0.62, 0.95], [0.48, 1.55], [0.34, 2.1]].forEach(([rad, y], li) => {
        const tor = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.018, 6, 24), mat(0xc9a13a, 0.4, 0.7));
        tor.rotation.x = Math.PI / 2; tor.position.y = y; g.add(tor);
        const n = 10 + li * 2;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + li;
          sph(g, 0.055, bulbMats[(i + li) % 4], Math.cos(a) * rad, y - 0.04, Math.sin(a) * rad);
        }
      });
      break;
    }
    case 'fireplace': {
      const stone = mat(0x7a756f, 0.95, 0, 0x1c1c26, 1);
      bx(g, lw, 1.9, ld, stone, 0, 0.95, 0);
      bx(g, lw * 0.5, 0.95, 0.08, mat(0x0a0605, 1), 0, 0.5, ld / 2 + 0.01);
      bx(g, lw * 0.56, 0.06, 0.14, mat(0x3a3733, 0.9), 0, 1.0, ld / 2 + 0.03);
      bx(g, lw + 0.25, 0.1, ld + 0.18, mat(0x3a2418, 0.6), 0, 1.3, 0.05);
      bx(g, lw + 0.5, 0.05, 0.55, mat(0x45403b, 0.95), 0, 0.025, ld / 2 + 0.28);
      const log = mat(0x2a1a10, 0.9);
      const l1 = cyl(g, 0.07, 0.07, lw * 0.4, log, 0, 0.12, ld / 2 - 0.02, 8); l1.rotation.z = Math.PI / 2;
      const l2 = cyl(g, 0.06, 0.06, lw * 0.35, log, 0, 0.22, ld / 2 - 0.06, 8); l2.rotation.z = Math.PI / 2 + 0.1;
      [-1, 0, 1].forEach((k) => bx(g, 0.18, 0.34, 0.03, mat(k === 0 ? 0x1f7a3a : 0xb3202a, 0.9), k * 0.38, 1.1, ld / 2 + 0.17));
      const flames: THREE.Mesh[] = [];
      const flameMat = new THREE.MeshStandardMaterial({ color: 0xff7a1a, emissive: 0xff6a10, emissiveIntensity: 3, transparent: true, opacity: 0.92 });
      const flameMat2 = new THREE.MeshStandardMaterial({ color: 0xffd25a, emissive: 0xffc030, emissiveIntensity: 3.5, transparent: true, opacity: 0.95 });
      [[-0.22, 0.32, flameMat], [0.0, 0.42, flameMat2], [0.24, 0.3, flameMat]].forEach(([x, h, m]) => {
        const f = new THREE.Mesh(new THREE.ConeGeometry(0.11, h as number, 7), m as THREE.Material);
        f.position.set(x as number, 0.3 + (h as number) / 2, ld / 2 - 0.05);
        f.userData.dynamic = true;
        g.add(f);
        flames.push(f);
      });
      out.flames = flames;
      break;
    }
  }
  mergeStatic(g);
  return out;
}
