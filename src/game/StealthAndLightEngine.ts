// ============================================================================
//  StealthAndLightEngine
//   • Exposition lumineuse continue du rôdeur (visibilityScore 0..1) :
//     chaque source active est testée par RAYCAST d'occlusion (mur, sapin,
//     armoire… bloquent la lumière → ombre = 0.1).
//   • Pool de PointLights réelles + flaques de lumière raycastées (sol).
//   • Propagation sonore : ondes visuelles + diffusion aux ennemis
//     (les murs étouffent le son).
// ============================================================================
import * as THREE from 'three';
import type { Vec2 } from './types';
import { segmentBlocked } from './raycast2d';
import type { World, LightSource } from './World';
import type { Player } from './Player';
import type { Enemy } from './Enemy';

export type SoundSource = 'step' | 'sprint' | 'creak' | 'debris' | 'impact' | 'bark' | 'switch' | 'sabotage';
export interface SoundEvent { x: number; z: number; radius: number; source: SoundSource }

interface Ring { mesh: THREE.Mesh; t: number; delay: number; dur: number; radius: number; opacity: number }

export class StealthAndLightEngine {
  visibility = 0.1;
  lightAmount = 0;
  readonly ringGroup = new THREE.Group();
  private rings: Ring[] = [];
  private pending: SoundEvent[] = [];
  private slots: Array<{ light: THREE.PointLight; src: LightSource | null }>;
  private ringGeo = new THREE.RingGeometry(0.965, 1, 64);

  constructor(private world: World) {
    this.slots = world.lightPool.map((light) => ({ light, src: null }));
    world.root.add(this.ringGroup);
  }

  /** Émet un bruit : onde visuelle + file d'attente pour les ennemis. */
  emitSound(x: number, z: number, radius: number, source: SoundSource, ring = true): void {
    this.pending.push({ x, z, radius, source });
    if (!ring || this.rings.length > 40) return;
    const bark = source === 'bark';
    const n = source === 'step' ? 1 : 3;
    for (let i = 0; i < n; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: bark ? 0xff9090 : 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(this.ringGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, 0.09, z);
      mesh.visible = false;
      mesh.renderOrder = 3;
      this.ringGroup.add(mesh);
      this.rings.push({ mesh, t: 0, delay: i * 0.2, dur: 0.55 + radius * 0.06, radius, opacity: source === 'step' ? 0.28 : 0.6 });
    }
  }

  drain(): SoundEvent[] {
    const e = this.pending;
    this.pending = [];
    return e;
  }

  /** Un ennemi à (ex, ez) entend-il l'événement ? Les murs étouffent (distance ×1.8). */
  heardBy(ex: number, ez: number, ev: SoundEvent): boolean {
    const d = Math.hypot(ev.x - ex, ev.z - ez);
    if (d > ev.radius) return false;
    const eff = segmentBlocked(ev.x, ev.z, ex, ez, this.world.walls) ? d * 1.8 : d;
    return eff <= ev.radius;
  }

  // ------------------------------------------------------------ lumières
  updateLights(dt: number, time: number, alertActive: boolean, focus: Vec2): void {
    const w = this.world;
    for (const l of w.lights) {
      let target = 1;
      if (l.kind === 'lamp' || l.kind === 'ceiling' || l.kind === 'sconce') {
        const room = w.rooms.find((r) => r.def.id === l.room);
        target = alertActive || !room || room.on ? 1 : 0;
      } else if (l.kind === 'tree') {
        const plug = w.plugs.find((p) => p.def.tree === l.treeId);
        target = !plug || plug.plugged ? 1 : 0.1;
      }
      l.level += (target - l.level) * Math.min(1, dt * (target > l.level ? 6 : 10));
      const flick = 1 + (Math.sin(time * 7.3 + l.seed) * 0.5 + Math.sin(time * 13.7 + l.seed * 2.1) * 0.5) * l.flickerAmp;
      l.current = l.level * flick;
      l.pool.setAlpha(l.poolAlpha * l.current);
      l.pool.mesh.visible = l.current > 0.01;
      if (l.shadeMat) l.shadeMat.emissiveIntensity = 0.05 + 1.9 * l.level;
      if (l.bulbMats) {
        l.bulbMats.forEach((m, i) => { m.emissiveIntensity = 0.05 + 2.4 * l.level * (0.8 + 0.2 * Math.sin(time * 3 + i * 1.7)); });
      }
    }

    // Attribution des PointLights réelles aux sources les plus proches (nombre constant)
    const cand = w.lights.filter((l) => l.current > 0.03);
    const assigned = new Set(this.slots.map((s) => s.src).filter(Boolean) as LightSource[]);
    const score = (l: LightSource) => Math.hypot(l.x - focus.x, l.z - focus.z) - (assigned.has(l) ? 3 : 0);
    cand.sort((a, b) => score(a) - score(b));
    const top = cand.slice(0, this.slots.length);
    const topSet = new Set(top);
    for (const s of this.slots) if (s.src && !topSet.has(s.src)) s.src = null;
    for (const l of top) {
      if (!this.slots.some((s) => s.src === l)) {
        const free = this.slots.find((s) => !s.src);
        if (free) free.src = l;
      }
    }
    for (const s of this.slots) {
      if (s.src) {
        const l = s.src;
        s.light.position.set(l.x, l.y, l.z);
        s.light.color.setHex(l.color);
        s.light.intensity = l.intensity * l.current;
        s.light.distance = l.radius * 1.5;
      } else s.light.intensity = 0;
    }

    // ondes sonores visuelles
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      if (r.delay > 0) { r.delay -= dt; continue; }
      r.t += dt;
      const u = r.t / r.dur;
      if (u >= 1) {
        this.ringGroup.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        this.rings.splice(i, 1);
        continue;
      }
      r.mesh.visible = true;
      const e = 1 - Math.pow(1 - u, 2.2);
      r.mesh.scale.setScalar(Math.max(0.05, r.radius * e));
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - u) * r.opacity;
    }
  }

  // -------------------------------------------------------- visibilityScore
  /** Calcule l'exposition lumineuse du rôdeur avec occlusion par raycast. */
  computeVisibility(dt: number, player: Player, enemies: Enemy[]): number {
    const w = this.world;
    let unlit = 1;
    for (const l of w.lights) {
      if (l.current < 0.03) continue;
      const d = Math.hypot(l.x - player.x, l.z - player.z);
      if (d >= l.radius) continue;
      if (segmentBlocked(l.x, l.z, player.x, player.z, w.visionBoxes, undefined, l.owner)) continue;
      const f = 1 - d / l.radius;
      unlit *= 1 - Math.min(1, l.current * Math.pow(f, 1.1) * 1.2);
    }
    // faisceau des lampes torches
    for (const e of enemies) {
      const t = e.torchInfo();
      if (!t) continue;
      const dx = player.x - t.x;
      const dz = player.z - t.z;
      const d = Math.hypot(dx, dz);
      if (d > t.range || d < 0.01) continue;
      let da = Math.atan2(dx, dz) - t.heading;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      if (Math.abs(da) > t.half) continue;
      if (segmentBlocked(t.x, t.z, player.x, player.z, w.visionBoxes, w.cloudCircles)) continue;
      unlit *= 0.05;
    }
    this.lightAmount = 1 - unlit;
    let v = 0.1 + 0.9 * this.lightAmount;
    if (player.sprinting) v = Math.min(1, v * 1.15 + 0.04);
    if (player.hidden) v = player.moving ? 0.12 : 0;
    else if (player.crouching) v = Math.max(0.06, v * 0.75);
    const rate = v < this.visibility ? 16 : 9;
    this.visibility += (v - this.visibility) * Math.min(1, dt * rate);
    if (player.hidden && !player.moving) this.visibility = Math.min(this.visibility, 0.02);
    player.visibility = this.visibility;
    return this.visibility;
  }

  dispose(): void {
    this.rings.forEach((r) => (r.mesh.material as THREE.Material).dispose());
    this.rings = [];
    this.ringGeo.dispose();
    this.world.root.remove(this.ringGroup);
  }
}
