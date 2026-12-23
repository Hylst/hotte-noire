// ============================================================================
//  World — état runtime d'une maison (meshes, lumières, objets interactifs,
//  obstacles 2D, grille de navigation) + animations d'ambiance.
// ============================================================================
import * as THREE from 'three';
import type { Box, Circle, LevelDef, PlugDef, RoomDef, SwitchDef, Vec2 } from './types';
import type { FurnitureInst } from './geometry';
import type { PathfindingGrid } from './PathfindingGrid';
import type { VisionConeMesh } from './VisionConeMesh';
import type { CoalRig, SnackRig } from './models';
import { createCoalBlock } from './models';
import { makeGlowTexture, makeSmokeTexture } from './textures';

export interface LightSource {
  id: string;
  room: string | null;
  kind: 'lamp' | 'ceiling' | 'sconce' | 'tree' | 'fire';
  x: number; y: number; z: number;
  color: number;
  /** intensité de rendu (PointLight) */
  intensity: number;
  /** rayon d'action pour le calcul de furtivité (m) */
  radius: number;
  /** opacité de base de la flaque de lumière au sol */
  poolAlpha: number;
  level: number;
  target: number;
  /** intensité effective de la frame (niveau × vacillement) */
  current: number;
  flickerAmp: number;
  seed: number;
  owner?: string;
  treeId?: string;
  pool: VisionConeMesh;
  shadeMat?: THREE.MeshStandardMaterial;
  bulbMats?: THREE.MeshStandardMaterial[];
}

export interface SwitchRt { def: SwitchDef; x: number; z: number; lever: THREE.Mesh; led: THREE.MeshStandardMaterial; room: RoomRt }
export interface RoomRt { def: RoomDef; on: boolean; offSince: number; switches: SwitchRt[] }
export interface PlugRt { def: PlugDef; id: string; x: number; z: number; plugged: boolean; piece: THREE.Mesh; cable: THREE.Mesh; treeX: number; treeZ: number; unpluggedSince: number }
export interface GiftRt { id: number; x: number; z: number; tree: string; color: number; mesh: THREE.Group; stolen: boolean; coal?: CoalRig }
export interface SnackRt { x: number; z: number; rig: SnackRig; sabotaged: boolean }
export interface FireRt { inst: FurnitureInst; x: number; z: number; flames: THREE.Mesh[]; exit: boolean; embers: THREE.Points; emberData: Float32Array }
export interface DebrisRt { x: number; z: number; cooldown: number; mesh: THREE.Group }
export interface SootCloud { x: number; z: number; r: number; maxR: number; age: number; life: number; sprites: THREE.Sprite[]; base: Vec2[] }
export interface HideSpot { inst: FurnitureInst; zone: Box; kind: 'under' | 'behind' }

interface SmokeEmitter { sprites: THREE.Sprite[]; x: number; z: number }

export class World {
  root = new THREE.Group();
  walls: Box[] = [];
  furniture: FurnitureInst[] = [];
  visionBoxes: Box[] = [];
  collisionBoxes: Box[] = [];
  nav!: PathfindingGrid;
  rooms: RoomRt[] = [];
  lights: LightSource[] = [];
  lightPool: THREE.PointLight[] = [];
  plugs: PlugRt[] = [];
  gifts: GiftRt[] = [];
  snack!: SnackRt;
  fires: FireRt[] = [];
  debris: DebrisRt[] = [];
  clouds: SootCloud[] = [];
  cloudCircles: Circle[] = [];
  hideSpots: HideSpot[] = [];
  flameBoxes: Box[] = [];
  exitFire!: FireRt;
  snow!: THREE.Points;
  snowCells: Vec2[] = [];
  torchTargets: THREE.Object3D[] = [];
  time = 0;

  private smokeEmitters: SmokeEmitter[] = [];
  private smokeTex = makeSmokeTexture();
  private glowTex = makeGlowTexture();

  constructor(readonly def: LevelDef, readonly cols: number, readonly rows: number) {}

  roomAt(x: number, z: number): RoomRt | null {
    for (const r of this.rooms) {
      if (x >= r.def.x0 && x < r.def.x1 + 1 && z >= r.def.z0 && z < r.def.z1 + 1) return r;
    }
    return null;
  }

  setRoomLights(roomId: string, on: boolean): void {
    const r = this.rooms.find((q) => q.def.id === roomId);
    if (!r || r.on === on) return;
    r.on = on;
    r.offSince = on ? 0 : this.time;
    r.switches.forEach((s) => {
      s.lever.rotation.z = on ? 0.5 : -0.5;
      s.led.emissive.setHex(on ? 0x4aff7a : 0xff3030);
    });
  }

  setPlug(p: PlugRt, plugged: boolean): void {
    p.plugged = plugged;
    p.unpluggedSince = plugged ? 0 : this.time;
    p.piece.position.set(0, plugged ? 0 : -0.04, plugged ? 0.06 : 0.3);
    (p.cable.material as THREE.MeshStandardMaterial).color.setHex(plugged ? 0x111111 : 0x331111);
  }

  /** Remplace un cadeau par un bloc de charbon fumant. */
  stealGift(g: GiftRt): void {
    g.stolen = true;
    g.mesh.visible = false;
    const coal = createCoalBlock();
    coal.group.position.set(g.x, 0, g.z);
    coal.group.rotation.y = Math.random() * 6;
    this.root.add(coal.group);
    g.coal = coal;
    const sprites: THREE.Sprite[] = [];
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.smokeTex, color: 0x3a3a44, transparent: true, opacity: 0, depthWrite: false }));
      s.scale.set(0.5, 0.5, 0.5);
      s.position.set(g.x, 0.3, g.z);
      s.userData.phase = i / 4;
      this.root.add(s);
      sprites.push(s);
    }
    this.smokeEmitters.push({ sprites, x: g.x, z: g.z });
  }

  sabotageSnack(): void {
    this.snack.sabotaged = true;
    this.snack.rig.cookieMat.color.setHex(0x0a0a0a);
    this.snack.rig.milkMat.color.setHex(0x7d8f3a);
    this.snack.rig.milkMat.emissive.setHex(0x2a3a10);
  }

  addSootCloud(x: number, z: number, radius: number, life: number): SootCloud {
    const sprites: THREE.Sprite[] = [];
    const base: Vec2[] = [];
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.sqrt(Math.random()) * radius * 0.9;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.smokeTex, color: 0x15131a, transparent: true, opacity: 0.8, depthWrite: false, rotation: Math.random() * 6 }));
      const sc = 2.0 + Math.random() * 1.6;
      s.scale.set(sc, sc, sc);
      base.push({ x: Math.cos(a) * d, z: Math.sin(a) * d });
      s.position.set(x, 0.3 + Math.random() * 1.7, z);
      this.root.add(s);
      sprites.push(s);
    }
    const c: SootCloud = { x, z, r: 0.3, maxR: radius, age: 0, life, sprites, base };
    this.clouds.push(c);
    return c;
  }

  /** Animations d'ambiance : flammes, braises, neige, fumée, nuages de suie. */
  update(dt: number, time: number): void {
    this.time = time;
    // flammes + braises
    for (const f of this.fires) {
      f.flames.forEach((m, i) => {
        const k = 0.8 + Math.sin(time * (9 + i * 2.3) + i) * 0.22 + Math.sin(time * 23 + i * 5) * 0.1;
        m.scale.set(0.9 + (1 - k) * 0.4, k, 0.9 + (1 - k) * 0.4);
      });
      const pos = f.embers.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) + dt * (0.45 + (i % 5) * 0.12);
        const x = pos.getX(i) + Math.sin(time * 2 + i) * dt * 0.08;
        if (y > f.emberData[i] + 1.7) y = 0.35;
        pos.setXYZ(i, x, y, pos.getZ(i));
      }
      pos.needsUpdate = true;
    }
    // neige extérieure
    const sp = this.snow.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < sp.count; i++) {
      let y = sp.getY(i) - dt * (0.7 + (i % 7) * 0.12);
      let x = sp.getX(i) + Math.sin(time * 0.8 + i) * dt * 0.25;
      let z = sp.getZ(i);
      if (y < 0) {
        const c = this.snowCells[(Math.random() * this.snowCells.length) | 0];
        x = c.x + Math.random(); z = c.z + Math.random(); y = 3 + Math.random() * 2;
      }
      sp.setXYZ(i, x, y, z);
    }
    sp.needsUpdate = true;
    // fumée de charbon
    for (const e of this.smokeEmitters) {
      for (const s of e.sprites) {
        const ph = ((time * 0.35 + (s.userData.phase as number)) % 1);
        s.position.set(e.x + Math.sin(ph * 6 + (s.userData.phase as number) * 9) * 0.08, 0.3 + ph * 1.1, e.z);
        (s.material as THREE.SpriteMaterial).opacity = Math.sin(ph * Math.PI) * 0.4;
        const sc = 0.3 + ph * 0.6;
        s.scale.set(sc, sc, sc);
      }
    }
    for (const g of this.gifts) if (g.coal) g.coal.glow.emissiveIntensity = 1.0 + Math.sin(time * 3 + g.id) * 0.5;
    // nuages de suie
    for (let i = this.clouds.length - 1; i >= 0; i--) {
      const c = this.clouds[i];
      c.age += dt;
      const grow = Math.min(1, c.age / 0.7);
      const fade = Math.min(1, Math.max(0, (c.life - c.age) / 1.5));
      c.r = Math.max(0.01, c.maxR * (0.15 + 0.85 * grow) * (0.7 + 0.3 * fade));
      c.sprites.forEach((s, k) => {
        const b = c.base[k];
        const t = c.age * 0.3 + k;
        s.position.x = c.x + b.x * grow + Math.sin(t) * 0.15;
        s.position.z = c.z + b.z * grow + Math.cos(t) * 0.15;
        (s.material as THREE.SpriteMaterial).opacity = 0.8 * fade * Math.min(1, c.age * 3);
        s.material.rotation += dt * 0.1;
      });
      if (c.age >= c.life) {
        c.sprites.forEach((s) => { this.root.remove(s); (s.material as THREE.Material).dispose(); });
        this.clouds.splice(i, 1);
      }
    }
    this.cloudCircles.length = 0;
    for (const c of this.clouds) this.cloudCircles.push({ x: c.x, z: c.z, r: c.r });
  }

  dispose(): void {
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (mat) {
        const arr = Array.isArray(mat) ? mat : [mat];
        arr.forEach((q) => {
          const map = (q as THREE.MeshStandardMaterial).map;
          if (map && map !== this.smokeTex && map !== this.glowTex) map.dispose();
          q.dispose();
        });
      }
    });
    this.smokeTex.dispose();
    this.glowTex.dispose();
  }

  get glow(): THREE.Texture { return this.glowTex; }
}
