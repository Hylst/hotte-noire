// ============================================================================
//  LevelBuilder — transforme une matrice 2D (1 cellule = 1 m) en monde 3D :
//  murs « cutaway » à 1.6 m, sols peints (tapis / carrelage / parquet /
//  parquet grinçant), mobilier procédural, lumières, interrupteurs, cadeaux,
//  débris sonores, neige extérieure et grille de navigation A*.
// ============================================================================
import * as THREE from 'three';
import { CFG } from './types';
import type { Box, Facing, LevelDef, Vec2 } from './types';
import { buildInstances, mergeWalls } from './geometry';
import { PathfindingGrid } from './PathfindingGrid';
import { VisionConeMesh } from './VisionConeMesh';
import { buildFurniture, mergeStatic } from './furnitureModels';
import { makeFloorTexture, makeGlowTexture } from './textures';
import { createGiftBox, createSnack } from './models';
import { World } from './World';
import type { LightSource, PlugRt, RoomRt, SwitchRt, FireRt } from './World';

export const LIGHT_POOL_SIZE = 10;

const DIRS: Record<Facing, Vec2> = { n: { x: 0, z: -1 }, s: { x: 0, z: 1 }, e: { x: 1, z: 0 }, w: { x: -1, z: 0 } };

function mesh(g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  return o;
}

export class LevelBuilder {
  static build(def: LevelDef): World {
    const grid = def.grid;
    const rows = grid.length;
    const cols = grid[0].length;
    const w = new World(def, cols, rows);
    const root = w.root;

    // ---------------------------------------------------------------- sols
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(cols, rows),
      new THREE.MeshStandardMaterial({ map: makeFloorTexture(grid, 64), roughness: 0.92, metalness: 0 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cols / 2, 0, rows / 2);
    root.add(floor);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(cols + 120, rows + 120), new THREE.MeshStandardMaterial({ color: 0x27324d, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(cols / 2, -0.04, rows / 2);
    root.add(ground);

    // ---------------------------------------------------------------- murs
    w.walls = mergeWalls(grid);
    const wallG = new THREE.Group();
    const H = CFG.WALL_HEIGHT;
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x2f2a46, roughness: 0.95, emissive: 0x0f0d1a, emissiveIntensity: 1 });
    const wainMat = new THREE.MeshStandardMaterial({ color: 0x33211a, roughness: 0.8, emissive: 0x0a0605, emissiveIntensity: 1 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0x5a5575, roughness: 0.7, emissive: 0x1d1a30, emissiveIntensity: 1 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x9fc0ff, emissive: 0x6f9aff, emissiveIntensity: 1.1, transparent: true, opacity: 0.6, roughness: 0.1 });
    for (const r of w.walls) {
      const ww = r.maxX - r.minX;
      const dd = r.maxZ - r.minZ;
      const cx = (r.minX + r.maxX) / 2;
      const cz = (r.minZ + r.maxZ) / 2;
      wallG.add(mesh(new THREE.BoxGeometry(ww, H, dd), wallMat, cx, H / 2, cz));
      wallG.add(mesh(new THREE.BoxGeometry(ww + 0.02, 0.7, dd + 0.02), wainMat, cx, 0.35, cz));
      wallG.add(mesh(new THREE.BoxGeometry(ww + 0.06, 0.07, dd + 0.06), capMat, cx, H + 0.035, cz));
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      if (grid[j][i] === 'W') wallG.add(mesh(new THREE.BoxGeometry(1.03, 0.62, 1.03), glassMat, i + 0.5, 1.0, j + 0.5));
    }
    mergeStatic(wallG);
    root.add(wallG);

    // ------------------------------------------------------------- meubles
    w.furniture = buildInstances(def.furniture);
    w.visionBoxes = w.walls.slice();
    w.collisionBoxes = w.walls.slice();
    const solidBoxes: Box[] = [];
    const lightDefIndex = new Map<string, number>();
    def.lights.forEach((_, i) => lightDefIndex.set(`lamp-${i}`, i));
    const furnitureBuilds = new Map<string, ReturnType<typeof buildFurniture>>();

    w.furniture.forEach((inst, idx) => {
      const b = buildFurniture(inst, idx);
      root.add(b.group);
      furnitureBuilds.set(inst.id, b);
      if (inst.solid) { w.collisionBoxes.push(inst.box); solidBoxes.push(inst.box); }
      if (inst.blocksVision) w.visionBoxes.push(inst.box);
      if (inst.hideZone) w.hideSpots.push({ inst, zone: inst.hideZone, kind: inst.def.type === 'sofa' ? 'behind' : 'under' });
    });

    // --------------------------------------------------------------- pièces
    const roomMap = new Map<string, RoomRt>();
    def.rooms.forEach((r) => {
      const rt: RoomRt = { def: r, on: true, offSince: 0, switches: [] };
      w.rooms.push(rt);
      roomMap.set(r.id, rt);
    });

    // ------------------------------------------------------------- lumières
    const addLight = (p: Omit<LightSource, 'pool' | 'level' | 'target' | 'current'>): LightSource => {
      const pool = new VisionConeMesh({ rays: 56, fov: Math.PI * 2, range: p.radius, pool: true, color: p.color, alpha: p.poolAlpha });
      pool.update(p.x, p.z, 0, w.visionBoxes, undefined, p.owner);
      root.add(pool.mesh);
      const l: LightSource = { ...p, pool, level: 1, target: 1, current: 1 };
      w.lights.push(l);
      return l;
    };

    def.lights.forEach((ld, i) => {
      if (ld.kind === 'lamp') {
        const fb = furnitureBuilds.get(`lamp-${i}`);
        addLight({ id: `light-${i}`, room: ld.room, kind: 'lamp', x: ld.x, y: 1.55, z: ld.z, color: 0xffd9a0, intensity: 16, radius: ld.radius ?? 6.2, poolAlpha: 0.36, flickerAmp: 0.02, seed: i * 3.1, owner: `lamp-${i}`, shadeMat: fb?.shadeMat });
      } else if (ld.kind === 'ceiling') {
        // lustre
        const g = new THREE.Group();
        const gold = new THREE.MeshStandardMaterial({ color: 0xc9a13a, metalness: 0.8, roughness: 0.35 });
        const shade = new THREE.MeshStandardMaterial({ color: 0xfff0c8, emissive: 0xffc870, emissiveIntensity: 2, roughness: 0.6 });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.025, 6, 20), gold);
        ring.rotation.x = Math.PI / 2; ring.position.y = 2.5; g.add(ring);
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          g.add(mesh(new THREE.SphereGeometry(0.07, 8, 8), shade, Math.cos(a) * 0.34, 2.56, Math.sin(a) * 0.34));
        }
        g.position.set(ld.x, 0, ld.z);
        root.add(g);
        addLight({ id: `light-${i}`, room: ld.room, kind: 'ceiling', x: ld.x, y: 2.3, z: ld.z, color: 0xffe2b0, intensity: 18, radius: ld.radius ?? 7.2, poolAlpha: 0.32, flickerAmp: 0, seed: i, shadeMat: shade });
      } else {
        const d = DIRS[ld.wall ?? 'n'];
        const cx = Math.floor(ld.x) + 0.5 + d.x * 0.42;
        const cz = Math.floor(ld.z) + 0.5 + d.z * 0.42;
        const shade = new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffb860, emissiveIntensity: 2, roughness: 0.7 });
        root.add(mesh(new THREE.BoxGeometry(0.16, 0.26, 0.16), shade, cx, 1.25, cz));
        addLight({ id: `light-${i}`, room: ld.room, kind: 'sconce', x: cx - d.x * 0.1, y: 1.25, z: cz - d.z * 0.1, color: 0xffd0a0, intensity: 11, radius: ld.radius ?? 5.5, poolAlpha: 0.3, flickerAmp: 0.03, seed: i * 1.7, shadeMat: shade });
      }
    });

    // Sapins illuminés + cheminées (lumières automatiques)
    const emberTex = makeGlowTexture();
    w.furniture.forEach((inst) => {
      const fb = furnitureBuilds.get(inst.id);
      if (inst.def.type === 'tree') {
        addLight({ id: `light-${inst.id}`, room: null, kind: 'tree', x: inst.def.x, y: 1.5, z: inst.def.z, color: 0xffc27a, intensity: 14, radius: 6.0, poolAlpha: 0.34, flickerAmp: 0.05, seed: inst.def.x, owner: inst.id, treeId: inst.id, bulbMats: fb?.bulbMats });
      }
      if (inst.def.type === 'fireplace') {
        const face = inst.def.face ?? 's';
        const d = DIRS[face];
        const swap = face === 'e' || face === 'w';
        const depth = swap ? inst.def.w : inst.def.d;
        const fx = inst.def.x + d.x * (depth / 2 + 0.3);
        const fz = inst.def.z + d.z * (depth / 2 + 0.3);
        addLight({ id: `light-${inst.id}`, room: null, kind: 'fire', x: fx, y: 0.6, z: fz, color: 0xff8a3a, intensity: 20, radius: 8.0, poolAlpha: 0.42, flickerAmp: 0.2, seed: inst.def.z, owner: inst.id });
        // braises montantes
        const N = 26;
        const arr = new Float32Array(N * 3);
        const data = new Float32Array(N);
        const lateral = swap ? { x: 0, z: 1 } : { x: 1, z: 0 };
        const span = swap ? inst.def.d : inst.def.w;
        for (let k = 0; k < N; k++) {
          const t = (Math.random() - 0.5) * span * 0.5;
          arr[k * 3] = fx - d.x * 0.1 + lateral.x * t;
          arr[k * 3 + 1] = 0.35 + Math.random() * 1.6;
          arr[k * 3 + 2] = fz - d.z * 0.1 + lateral.z * t;
          data[k] = 0.35;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
        const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: emberTex, color: 0xff9a3a, size: 0.13, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        pts.frustumCulled = false;
        root.add(pts);
        const fr: FireRt = { inst, x: fx, z: fz, flames: fb?.flames ?? [], exit: !!inst.def.exit, embers: pts, emberData: data };
        w.fires.push(fr);
        if (fr.exit) w.exitFire = fr;
      }
    });
    if (!w.exitFire) w.exitFire = w.fires[0];

    // Pool de PointLights réelles (nombre constant : pas de recompilation des shaders)
    for (let i = 0; i < LIGHT_POOL_SIZE; i++) {
      const pl = new THREE.PointLight(0xffffff, 0, 9, 1.6);
      root.add(pl);
      w.lightPool.push(pl);
    }

    // --------------------------------------------------------- interrupteurs
    const plateMat = new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.5, emissive: 0x3a3426, emissiveIntensity: 0.6 });
    const leverMat = new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 0.6 });
    def.switches.forEach((sd) => {
      const room = roomMap.get(sd.room)!;
      const d = DIRS[sd.wall];
      const px = Math.floor(sd.x) + 0.5 + d.x * 0.47;
      const pz = Math.floor(sd.z) + 0.5 + d.z * 0.47;
      const g = new THREE.Group();
      g.position.set(px, 1.1, pz);
      g.rotation.y = d.x !== 0 ? Math.PI / 2 : 0;
      g.add(mesh(new THREE.BoxGeometry(0.26, 0.36, 0.05), plateMat, 0, 0, 0));
      const lever = mesh(new THREE.BoxGeometry(0.05, 0.16, 0.07), leverMat, 0, 0, 0.04);
      lever.rotation.z = 0.5;
      g.add(lever);
      const led = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x4aff7a, emissiveIntensity: 2.5 });
      g.add(mesh(new THREE.SphereGeometry(0.025, 8, 8), led, 0, 0.14, 0.04));
      root.add(g);
      const sw: SwitchRt = { def: sd, x: sd.x, z: sd.z, lever, led, room };
      room.switches.push(sw);
    });

    // ----------------------------------------------------------- prises sapin
    def.plugs.forEach((pd, i) => {
      const tree = w.furniture.find((f) => f.id === pd.tree)!;
      const d = DIRS[pd.wall];
      const px = Math.floor(pd.x) + 0.5 + d.x * 0.47;
      const pz = Math.floor(pd.z) + 0.5 + d.z * 0.47;
      const g = new THREE.Group();
      g.position.set(px, 0.45, pz);
      g.rotation.y = d.x !== 0 ? Math.PI / 2 : 0;
      g.add(mesh(new THREE.BoxGeometry(0.24, 0.24, 0.05), plateMat, 0, 0, 0));
      const piece = mesh(new THREE.BoxGeometry(0.12, 0.14, 0.08), new THREE.MeshStandardMaterial({ color: 0xc9a13a, roughness: 0.4, metalness: 0.6, emissive: 0x4a3a10, emissiveIntensity: 0.5 }), 0, 0, 0.06);
      g.add(piece);
      root.add(g);
      // câble au sol vers le sapin
      const ex = tree.def.x, ez = tree.def.z;
      const sx = px - d.x * 0.4, sz = pz - d.z * 0.4;
      const len = Math.hypot(ex - sx, ez - sz);
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, len, 6), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.8 }));
      cable.position.set((sx + ex) / 2, 0.025, (sz + ez) / 2);
      cable.rotation.z = Math.PI / 2;
      cable.rotation.y = -Math.atan2(ez - sz, ex - sx);
      root.add(cable);
      const plug: PlugRt = { def: pd, id: `plug-${i}`, x: pd.x, z: pd.z, plugged: true, piece, cable, treeX: ex, treeZ: ez, unpluggedSince: 0 };
      w.plugs.push(plug);
    });

    // --------------------------------------------------------------- cadeaux
    def.gifts.forEach((gd, i) => {
      const m = createGiftBox(gd.color);
      m.position.set(gd.x, 0, gd.z);
      m.rotation.y = (i * 1.37) % 3;
      root.add(m);
      w.gifts.push({ id: i, x: gd.x, z: gd.z, tree: gd.tree, color: gd.color, mesh: m, stolen: false });
    });

    // ---------------------------------------------------- lait & biscuits
    const rig = createSnack();
    rig.group.position.set(def.snack.x, 0.8, def.snack.z);
    root.add(rig.group);
    w.snack = { x: def.snack.x, z: def.snack.z, rig, sabotaged: false };

    // ------------------------------------------------ papier cadeau froissé
    const paperCols = [0xe6e6f2, 0xd4a935, 0xb3202a, 0x1f7a3a];
    def.debris.forEach(([x, z], i) => {
      const g = new THREE.Group();
      for (let k = 0; k < 5; k++) {
        const m = new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.07 + (k % 3) * 0.03, 0),
          new THREE.MeshStandardMaterial({ color: paperCols[(i + k) % 4], roughness: 0.6, flatShading: true, emissive: 0x222222, emissiveIntensity: 0.4 }),
        );
        m.position.set((Math.random() - 0.5) * 0.5, 0.05, (Math.random() - 0.5) * 0.5);
        m.scale.y = 0.6;
        g.add(m);
      }
      g.position.set(x, 0, z);
      root.add(g);
      w.debris.push({ x, z, cooldown: 0, mesh: g });
    });

    // ------------------------------------------------- neige extérieure
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if (grid[j][i] === '_') w.snowCells.push({ x: i, z: j });
    const N = 1100;
    const sp = new Float32Array(N * 3);
    for (let k = 0; k < N; k++) {
      const c = w.snowCells[(Math.random() * w.snowCells.length) | 0];
      sp[k * 3] = c.x + Math.random();
      sp[k * 3 + 1] = Math.random() * 5;
      sp[k * 3 + 2] = c.z + Math.random();
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    w.snow = new THREE.Points(sg, new THREE.PointsMaterial({ map: emberTex, color: 0xeaf2ff, size: 0.12, transparent: true, opacity: 0.9, depthWrite: false }));
    w.snow.frustumCulled = false;
    root.add(w.snow);

    // ---------------------------------------------- navigation A*
    w.nav = PathfindingGrid.build(grid, w.walls, solidBoxes);
    return w;
  }
}
