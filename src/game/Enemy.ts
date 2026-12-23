// ============================================================================
//  Ennemis — machine à états à 4 états (PATROL / INVESTIGATE / SUSPICIOUS / ALERT)
//   • Guard (père de famille, enfant insomniaque) : cône raycasté 40 rayons,
//     jauge de suspicion, enquête par A*, remise en marche des lumières.
//   • Dog : anneau d'odorat pulsant, aboiement, poursuite, Nonos somnifère.
// ============================================================================
import * as THREE from 'three';
import { CFG, DIFFICULTIES } from './types';
import type { DifficultyConfig, EnemyDef, EnemyKind, EnemyState, Vec2 } from './types';
import { VisionConeMesh } from './VisionConeMesh';
import { resolveCircleBoxes, angleDiff, distToBox } from './raycast2d';
import { createFather, createChild, createDog } from './models';
import type { GuardRig, DogRig } from './models';
import { makeLetterTexture } from './textures';
import type { World, PlugRt } from './World';
import type { Player } from './Player';
import type { StealthAndLightEngine, SoundEvent } from './StealthAndLightEngine';
import type { AudioSynthesizer } from './AudioSynthesizer';

export interface EnemyCtx {
  world: World;
  player: Player;
  stealth: StealthAndLightEngine;
  audio: AudioSynthesizer;
  time: number;
  alert: boolean;
  enemies: Enemy[];
  raiseAlert(src: Enemy | null): void;
  capture(src: Enemy): void;
}

export interface TorchInfo { x: number; z: number; heading: number; range: number; half: number }

// ----------------------------------------------------------------------------
export abstract class Enemy {
  abstract readonly kind: EnemyKind;
  x: number;
  z: number;
  heading = 0;
  state: EnemyState = 'PATROL';
  suspicion = 0;
  moving = false;
  speech: { text: string; t: number } | null = null;
  readonly group = new THREE.Group();
  cone: VisionConeMesh | null = null;

  protected path: Vec2[] = [];
  protected goal: Vec2 | null = null;
  protected stuckT = 0;
  protected repaths = 0;
  protected time = 0;
  protected walkPhase = 0;

  constructor(readonly def: EnemyDef, protected world: World) {
    this.x = def.x;
    this.z = def.z;
  }

  abstract update(dt: number, ctx: EnemyCtx): void;
  abstract hear(ev: SoundEvent, ctx: EnemyCtx): void;
  torchInfo(): TorchInfo | null { return null; }

  say(text: string, t = 2.2): void { this.speech = { text, t }; }

  protected tickSpeech(dt: number): void {
    if (this.speech) { this.speech.t -= dt; if (this.speech.t <= 0) this.speech = null; }
  }

  protected turnTo(h: number, rate: number, dt: number): void {
    const d = angleDiff(h, this.heading);
    const m = rate * dt;
    this.heading += Math.max(-m, Math.min(m, d));
  }

  /** Lance A* vers (x,z). Renvoie false si aucun chemin. */
  protected goTo(x: number, z: number): boolean {
    this.goal = { x, z };
    const p = this.world.nav.findPath(this.x, this.z, x, z);
    this.path = p ?? [];
    this.stuckT = 0;
    return !!p;
  }

  /** Suit le chemin A* ; renvoie true quand l'arrivée est atteinte. */
  protected followPath(dt: number, speed: number, turnRate: number): boolean {
    if (this.path.length === 0) { this.moving = false; return true; }
    const tgt = this.path[0];
    const dx = tgt.x - this.x;
    const dz = tgt.z - this.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.14) {
      this.path.shift();
      if (this.path.length === 0) { this.moving = false; return true; }
      return false;
    }
    const step = Math.min(dist, speed * dt);
    const p = { x: this.x + (dx / dist) * step, z: this.z + (dz / dist) * step };
    resolveCircleBoxes(p, 0.3, this.world.collisionBoxes);
    const moved = Math.hypot(p.x - this.x, p.z - this.z);
    this.x = p.x;
    this.z = p.z;
    this.moving = true;
    this.turnTo(Math.atan2(dx, dz), turnRate, dt);
    this.walkPhase += step * 3.4;
    // anti-blocage : si on n'avance plus, on recalcule, puis on se recale sur une cellule libre
    if (moved < step * 0.3) this.stuckT += dt; else this.stuckT = Math.max(0, this.stuckT - dt);
    if (this.stuckT > 0.55) this.unstick();
    return false;
  }

  private unstick(): void {
    this.stuckT = 0;
    this.repaths++;
    if (this.repaths % 3 === 0) {
      const s = this.world.nav.snap(this.x, this.z);
      this.x = s.x; this.z = s.z;
    }
    if (this.goal) {
      const p = this.world.nav.findPath(this.x, this.z, this.goal.x, this.goal.z);
      this.path = p ?? [];
    }
  }

  protected syncMesh(): void {
    this.group.position.set(this.x, 0, this.z);
    this.group.rotation.y = this.heading;
  }

  dispose(): void {
    this.cone?.dispose();
  }
}

// ----------------------------------------------------------------------------
interface FixTask { kind: 'switch' | 'plug'; key: string; x: number; z: number; roomId?: string; plug?: PlugRt }

const CONE_PATROL = new THREE.Color(0xfff096);
const CONE_INVEST = new THREE.Color(0xffa500);
const CONE_ALERT = new THREE.Color(0xff1e1e);

export class Guard extends Enemy {
  readonly kind: 'father' | 'child';
  private rig: GuardRig;
  private fov: number;
  readonly range: number;
  private turnRate: number;
  private speed: number;
  private alertSpeed: number;
  private suspRate: number;
  private decay: number;
  private torch?: THREE.SpotLight;
  private torchTarget?: THREE.Object3D;
  private coneColor = new THREE.Color().copy(CONE_PATROL);
  private coneAlpha = 0.22;

  // ronde
  private route: Array<[number, number, number]> = [];
  private routeIdx = 0;
  private phase: 'walk' | 'wait' = 'walk';
  private needPath = true;
  private waitT = 0;
  private lookBase = 0;

  // enquête
  private invPhase: 'go' | 'look' | 'fix' = 'go';
  private invT = 0;
  private invBase = 0;
  task: FixTask | null = null;
  taskKey: string | null = null;
  private lastSeen: Vec2 | null = null;
  private lostT = 0;
  sees = false;
  private repathT = 0;
  private scanT = 0;
  private alertTarget: Vec2 | null = null;

  // enfant
  private spots: NonNullable<EnemyDef['spots']> = [];
  private curSpot = 0;
  private burstOn = true;
  private burstT = 1;

  constructor(def: EnemyDef, world: World, difficulty: DifficultyConfig = DIFFICULTIES.rodeur) {
    super(def, world);
    this.kind = def.kind === 'child' ? 'child' : 'father';
    const child = this.kind === 'child';
    this.rig = child ? createChild() : createFather();
    this.fov = child ? (88 * Math.PI) / 180 : (66 * Math.PI) / 180;
    this.range = (child ? 5 : 8) * difficulty.visionMul;
    this.turnRate = child ? 9 : 4;
    this.speed = def.speed ?? (child ? 3.2 : 2.0);
    this.alertSpeed = child ? 4.7 : 4.0;
    this.suspRate = (child ? 3.4 : 0.95) * difficulty.suspMul;
    this.decay = child ? 0.22 : 0.32;
    this.group.add(this.rig.group);
    world.root.add(this.group);
    this.cone = new VisionConeMesh({ rays: CFG.VISION_RAYS, fov: this.fov, range: this.range, color: 0xfff096, alpha: 0.22 });
    world.root.add(this.cone.mesh);
    if (!child) {
      this.route = def.route ?? [[def.x, def.z, 1]];
      this.torch = new THREE.SpotLight(0xfff2d0, 70, 11, 0.42, 0.55, 1.4);
      this.torchTarget = new THREE.Object3D();
      world.root.add(this.torch);
      world.root.add(this.torchTarget);
      this.torch.target = this.torchTarget;
      if (this.route.length > 1) this.heading = Math.atan2(this.route[1][0] - this.x, this.route[1][1] - this.z);
    } else {
      this.spots = def.spots ?? [{ x: def.x, z: def.z, kind: 'hide' }];
      this.waitT = 2;
      this.phase = 'wait';
      this.heading = Math.PI;
      this.lookBase = this.heading;
    }
    this.syncMesh();
  }

  torchInfo(): TorchInfo | null {
    if (!this.torch) return null;
    return { x: this.x, z: this.z, heading: this.heading, range: this.range, half: 0.4 };
  }

  // ------------------------------------------------------------------ boucle
  update(dt: number, ctx: EnemyCtx): void {
    this.time += dt;
    this.tickSpeech(dt);
    this.updateCone(dt, ctx);

    if (ctx.alert) {
      if (this.state !== 'ALERT') { this.state = 'ALERT'; this.task = null; this.taskKey = null; this.repathT = 0; this.alertTarget = null; }
      this.chase(dt, ctx);
    } else {
      this.perceive(dt, ctx);
      switch (this.state) {
        case 'PATROL':
          if (this.kind === 'father') { this.scanForTasks(dt, ctx); }
          if (this.state === 'PATROL') { if (this.kind === 'father') this.patrolFather(dt); else this.patrolChild(dt, ctx); }
          break;
        case 'INVESTIGATE': this.investigate(dt, ctx); break;
        case 'SUSPICIOUS': this.staring(dt, ctx); break;
        default: break;
      }
    }
    this.animate(dt);
    this.syncMesh();
    this.syncTorch();
  }

  private updateCone(dt: number, ctx: EnemyCtx): void {
    const cone = this.cone!;
    const ex = this.x + Math.sin(this.heading) * 0.12;
    const ez = this.z + Math.cos(this.heading) * 0.12;
    cone.update(ex, ez, this.heading, ctx.world.visionBoxes, ctx.world.cloudCircles);
    let tc = CONE_PATROL;
    let ta = 0.22;
    if (this.state === 'INVESTIGATE') { tc = CONE_INVEST; ta = 0.35; }
    else if (this.state === 'SUSPICIOUS') { tc = new THREE.Color().copy(CONE_INVEST).lerp(CONE_ALERT, this.suspicion); ta = 0.35 + 0.15 * this.suspicion; }
    else if (this.state === 'ALERT') { tc = CONE_ALERT; ta = 0.38 + 0.12 * (0.5 + 0.5 * Math.sin(this.time * 10)); }
    const k = Math.min(1, dt * 8);
    this.coneColor.lerp(tc, k);
    this.coneAlpha += (ta - this.coneAlpha) * k;
    cone.setColor(this.coneColor);
    cone.setAlpha(this.coneAlpha);
  }

  private syncTorch(): void {
    if (!this.torch || !this.torchTarget) return;
    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    this.torch.position.set(this.x + s * 0.5 + c * 0.2, 1.15, this.z + c * 0.5 - s * 0.2);
    this.torchTarget.position.set(this.x + s * 6, 0, this.z + c * 6);
  }

  private animate(dt: number): void {
    const r = this.rig;
    const amp = this.moving ? 0.65 : 0;
    r.legL.rotation.x += (Math.sin(this.walkPhase) * amp - r.legL.rotation.x) * Math.min(1, dt * 14);
    r.legR.rotation.x += (-Math.sin(this.walkPhase) * amp - r.legR.rotation.x) * Math.min(1, dt * 14);
    if (this.kind === 'father') r.armL.rotation.x = -Math.sin(this.walkPhase) * amp * 0.7;
    r.body.position.y = this.moving ? Math.abs(Math.sin(this.walkPhase)) * 0.035 : 0;
    r.head.rotation.y = this.state === 'SUSPICIOUS' ? 0 : Math.sin(this.time * 0.9) * 0.15;
  }

  // -------------------------------------------------------------- perception
  /** Détection : le rôdeur doit être DANS le polygone du cône affiché. */
  private perceive(dt: number, ctx: EnemyCtx): void {
    const p = ctx.player;
    this.sees = this.cone!.contains(p.x, p.z) && p.visibility > 0.02;
    if (this.sees) {
      const d = Math.hypot(p.x - this.x, p.z - this.z);
      const prox = 1 - 0.65 * Math.min(1, d / this.range);
      this.suspicion += this.suspRate * p.visibility * prox * dt;
      this.lastSeen = { x: p.x, z: p.z };
      this.lostT = 0;
      if (this.suspicion >= 1) {
        this.suspicion = 1;
        this.state = 'ALERT';
        this.task = null; this.taskKey = null;
        ctx.raiseAlert(this);
        return;
      }
      if (this.suspicion > 0.04 && this.state !== 'SUSPICIOUS') {
        this.state = 'SUSPICIOUS';
        this.task = null; this.taskKey = null;
        this.path = [];
        this.moving = false;
      }
    } else {
      this.suspicion = Math.max(0, this.suspicion - this.decay * dt);
      if (this.state === 'SUSPICIOUS') {
        this.lostT += dt;
        if (this.lostT > 0.7) {
          if (this.suspicion > 0.22 && this.lastSeen) this.beginInvestigate(this.lastSeen.x, this.lastSeen.z, ctx, false);
          else if (this.suspicion <= 0.01) { this.state = 'PATROL'; this.needPath = true; }
        }
      }
    }
  }

  hear(ev: SoundEvent, ctx: EnemyCtx): void {
    if (ctx.alert || this.state === 'ALERT') return;
    if (this.state === 'SUSPICIOUS' && this.sees) return;
    const fresh = this.state !== 'INVESTIGATE';
    this.task = null; this.taskKey = null;
    this.beginInvestigate(ev.x, ev.z, ctx, fresh);
  }

  private beginInvestigate(x: number, z: number, ctx: EnemyCtx, announce: boolean): void {
    this.state = 'INVESTIGATE';
    this.invPhase = 'go';
    this.goTo(x, z);
    if (this.path.length === 0) { this.invPhase = 'look'; this.invT = 3; this.invBase = this.heading; }
    if (announce) {
      const d = Math.hypot(ctx.player.x - this.x, ctx.player.z - this.z);
      if (d < 16) ctx.audio.question();
    }
  }

  // ------------------------------------------------------------------ états
  private staring(dt: number, ctx: EnemyCtx): void {
    this.moving = false;
    const t = this.lastSeen ?? ctx.player;
    this.turnTo(Math.atan2(t.x - this.x, t.z - this.z), this.turnRate * 1.5, dt);
  }

  private investigate(dt: number, ctx: EnemyCtx): void {
    const spd = this.speed * (this.kind === 'child' ? 1.15 : 1.25);
    if (this.task) {
      const tk = this.task;
      if (this.invPhase === 'go') {
        const done = this.followPath(dt, spd, this.turnRate);
        if (done || Math.hypot(tk.x - this.x, tk.z - this.z) < 1.0) { this.invPhase = 'fix'; this.invT = 0.9; this.path = []; this.moving = false; }
      } else {
        this.moving = false;
        this.invT -= dt;
        this.turnTo(Math.atan2(tk.x - this.x, tk.z - this.z), 6, dt);
        if (this.invT <= 0) this.completeTask(ctx);
      }
      return;
    }
    if (this.invPhase === 'go') {
      if (this.followPath(dt, spd, this.turnRate)) { this.invPhase = 'look'; this.invT = 3; this.invBase = this.heading; }
    } else {
      this.moving = false;
      this.invT -= dt;
      this.turnTo(this.invBase + Math.sin((3 - this.invT) * 2.1) * 1.15, this.turnRate * 0.8, dt);
      if (this.invT <= 0) { this.state = 'PATROL'; this.needPath = true; this.phase = 'walk'; this.lookBase = this.heading; if (this.kind === 'child') this.pickNextSpot(); }
    }
  }

  private chase(dt: number, ctx: EnemyCtx): void {
    const p = ctx.player;
    // un nuage de suie aveugle : le garde ne connaît plus que la dernière position vue
    const blind = ctx.world.cloudCircles.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < c.r || Math.hypot(c.x - this.x, c.z - this.z) < c.r);
    if (!blind || !this.alertTarget) this.alertTarget = { x: p.x, z: p.z };
    this.repathT -= dt;
    if (this.repathT <= 0) { this.repathT = 0.35; this.goTo(this.alertTarget.x, this.alertTarget.z); }
    const done = this.followPath(dt, this.alertSpeed, 9);
    if (done) {
      this.moving = false;
      if (blind) this.heading += dt * 2.2; // cherche à l'aveugle
      else this.turnTo(Math.atan2(p.x - this.x, p.z - this.z), 9, dt);
    }
    if (Math.hypot(p.x - this.x, p.z - this.z) < 0.75) ctx.capture(this);
  }

  // ---------------------------------------------------------- père : la ronde
  private patrolFather(dt: number): void {
    const wp = this.route[this.routeIdx];
    if (this.phase === 'walk') {
      if (this.needPath) { this.goTo(wp[0], wp[1]); this.needPath = false; }
      if (this.followPath(dt, this.speed, this.turnRate)) { this.phase = 'wait'; this.waitT = wp[2]; this.lookBase = this.heading; }
    } else {
      this.moving = false;
      this.waitT -= dt;
      this.turnTo(this.lookBase + Math.sin(this.time * 1.5) * 0.9, 3, dt);
      if (this.waitT <= 0) { this.routeIdx = (this.routeIdx + 1) % this.route.length; this.phase = 'walk'; this.needPath = true; }
    }
  }

  // --------------------------------------- père : lumière éteinte / sapin débranché
  private seesBox(inst: { box: { minX: number; maxX: number; minZ: number; maxZ: number } }): boolean {
    const b = inst.box;
    const cx = Math.max(b.minX, Math.min(this.x, b.maxX));
    const cz = Math.max(b.minZ, Math.min(this.z, b.maxZ));
    const dx = this.x - cx, dz = this.z - cz;
    const l = Math.hypot(dx, dz) || 1;
    return this.cone!.contains(cx + (dx / l) * 0.15, cz + (dz / l) * 0.15);
  }

  private scanForTasks(dt: number, ctx: EnemyCtx): void {
    this.scanT -= dt;
    if (this.scanT > 0) return;
    this.scanT = 0.3;
    const w = ctx.world;
    const taken = (key: string) => ctx.enemies.some((e) => e !== this && (e as Guard).taskKey === key);
    for (const r of w.rooms) {
      if (r.on || r.switches.length === 0 || ctx.time - r.offSince < 1.5) continue;
      const key = `sw:${r.def.id}`;
      if (taken(key)) continue;
      const sw = r.switches.reduce((a, b) => (Math.hypot(a.x - this.x, a.z - this.z) < Math.hypot(b.x - this.x, b.z - this.z) ? a : b));
      const cx = (r.def.x0 + r.def.x1 + 1) / 2;
      const cz = (r.def.z0 + r.def.z1 + 1) / 2;
      if (w.roomAt(this.x, this.z) === r || this.cone!.contains(sw.x, sw.z) || this.cone!.contains(cx, cz)) {
        this.startTask({ kind: 'switch', key, x: sw.x, z: sw.z, roomId: r.def.id }, ctx);
        return;
      }
    }
    for (const p of w.plugs) {
      if (p.plugged || ctx.time - p.unpluggedSince < 0.8) continue;
      const key = `pl:${p.id}`;
      if (taken(key)) continue;
      const tree = w.furniture.find((f) => f.id === p.def.tree);
      if ((tree && this.seesBox(tree)) || this.cone!.contains(p.x, p.z)) {
        this.startTask({ kind: 'plug', key, x: p.x, z: p.z, plug: p }, ctx);
        return;
      }
    }
  }

  private startTask(t: FixTask, ctx: EnemyCtx): void {
    this.task = t;
    this.taskKey = t.key;
    this.state = 'INVESTIGATE';
    this.invPhase = 'go';
    this.goTo(t.x, t.z);
    this.say('?', 1.6);
    ctx.audio.question();
  }

  private completeTask(ctx: EnemyCtx): void {
    const t = this.task!;
    if (t.kind === 'switch' && t.roomId) ctx.world.setRoomLights(t.roomId, true);
    if (t.kind === 'plug' && t.plug) ctx.world.setPlug(t.plug, true);
    ctx.audio.click();
    ctx.audio.mumble();
    this.say(t.kind === 'switch' ? '*marmonne* « Encore cette lumière… »' : '*marmonne* « Ce sapin… »', 2.6);
    this.task = null;
    this.taskKey = null;
    this.state = 'PATROL';
    this.needPath = true;
    this.phase = 'walk';
  }

  // ------------------------------------------------- enfant : à-coups furtifs
  private pickNextSpot(): void {
    const cur = this.spots[this.curSpot];
    const wantKind = cur.kind === 'hide' ? 'peek' : 'hide';
    const choices = this.spots.map((s, i) => ({ s, i })).filter((o) => o.i !== this.curSpot && (o.s.kind === wantKind || Math.random() < 0.2));
    const pick = choices.length ? choices[Math.floor(Math.random() * choices.length)] : { i: (this.curSpot + 1) % this.spots.length };
    this.curSpot = pick.i;
    this.needPath = true;
    this.phase = 'walk';
    this.burstOn = true;
    this.burstT = 1;
  }

  private patrolChild(dt: number, ctx: EnemyCtx): void {
    void ctx;
    const spot = this.spots[this.curSpot];
    if (this.phase === 'wait') {
      this.moving = false;
      this.waitT -= dt;
      const peek = spot.kind === 'peek';
      this.turnTo(this.lookBase + Math.sin(this.time * (peek ? 3.4 : 1.7)) * (peek ? 1.3 : 0.7), this.turnRate, dt);
      if (this.waitT <= 0) this.pickNextSpot();
      return;
    }
    if (this.needPath) { this.goTo(spot.x, spot.z); this.needPath = false; }
    this.burstT -= dt;
    if (this.burstOn) {
      if (this.followPath(dt, this.speed, this.turnRate)) {
        this.phase = 'wait';
        this.waitT = spot.kind === 'peek' ? 3.2 : 4 + Math.random() * 3;
        this.lookBase = this.heading;
        return;
      }
      if (this.burstT <= 0) { this.burstOn = false; this.burstT = 0.5 + Math.random() * 0.6; this.moving = false; }
    } else {
      this.moving = false;
      this.turnTo(this.heading + Math.sin(this.time * 9) * 0.6, this.turnRate, dt);
      if (this.burstT <= 0) { this.burstOn = true; this.burstT = 0.8 + Math.random() * 0.7; }
    }
  }

  override dispose(): void {
    super.dispose();
    this.torch?.dispose();
  }
}

// ----------------------------------------------------------------------------
type DogMode = 'SLEEP' | 'CHASE' | 'RETURN' | 'SEDATED';

export class Dog extends Enemy {
  readonly kind = 'dog' as const;
  mode: DogMode = 'SLEEP';
  private rig: DogRig;
  private home: Vec2;
  private sedT = 0;
  private barkT = 0;
  private loseT = 0;
  private repathT = 0;
  private awake = 0;
  private ringMat: THREE.MeshBasicMaterial;
  private fillMat: THREE.MeshBasicMaterial;
  private ring: THREE.Group;
  private zzz: THREE.Sprite[] = [];
  private smellRadiusValue: number;

  constructor(def: EnemyDef, world: World, difficulty: DifficultyConfig = DIFFICULTIES.rodeur) {
    super(def, world);
    this.home = { x: def.x, z: def.z };
    this.smellRadiusValue = CFG.DOG_SMELL_RADIUS * difficulty.smellMul;
    this.rig = createDog();
    this.group.add(this.rig.group);
    this.heading = Math.PI * 0.5;
    world.root.add(this.group);

    // anneau d'odorat pulsant (rouge)
    this.ring = new THREE.Group();
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
    this.fillMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide });
    const band = new THREE.Mesh(new THREE.RingGeometry(this.smellRadiusValue - 0.14, this.smellRadiusValue, 72), this.ringMat);
    const fill = new THREE.Mesh(new THREE.CircleGeometry(this.smellRadiusValue, 48), this.fillMat);
    band.rotation.x = fill.rotation.x = -Math.PI / 2;
    band.renderOrder = fill.renderOrder = 1;
    this.ring.add(band, fill);
    world.root.add(this.ring);

    const tex = makeLetterTexture('Z');
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }));
      s.scale.set(0.35, 0.35, 0.35);
      world.root.add(s);
      this.zzz.push(s);
    }
    this.syncMesh();
  }

  get sleeping(): boolean { return this.mode === 'SLEEP' || this.mode === 'SEDATED'; }
  get sedated(): boolean { return this.mode === 'SEDATED'; }

  hear(): void { /* le chien ne réagit qu'à l'odeur et à la course */ }

  /** Nonos somnifère : sommeil profond. */
  sedate(seconds: number): void {
    this.mode = 'SEDATED';
    this.sedT = seconds;
    this.state = 'PATROL';
    this.path = [];
    this.moving = false;
    this.suspicion = 0;
  }

  private wake(ctx: EnemyCtx, bark: boolean): void {
    this.mode = 'CHASE';
    this.state = 'ALERT';
    this.loseT = 0;
    this.repathT = 0;
    if (bark) this.doBark(ctx);
  }

  private doBark(ctx: EnemyCtx): void {
    this.barkT = 2.2;
    ctx.audio.bark();
    ctx.stealth.emitSound(this.x, this.z, CFG.NOISE_BARK, 'bark', true);
    this.say('WOUF !', 1.2);
  }

  update(dt: number, ctx: EnemyCtx): void {
    this.time += dt;
    this.tickSpeech(dt);
    const p = ctx.player;
    const d = Math.hypot(p.x - this.x, p.z - this.z);

    switch (this.mode) {
      case 'SLEEP':
        this.suspicion = Math.max(0, Math.min(0.9, (7.5 - d) / 4));
        if (ctx.alert) this.wake(ctx, false);
        else if (d < this.smellRadiusValue || (p.sprinting && d < this.smellRadiusValue * (CFG.DOG_SPRINT_WAKE / CFG.DOG_SMELL_RADIUS))) this.wake(ctx, true);
        break;
      case 'SEDATED':
        this.suspicion = 0;
        this.sedT -= dt;
        if (this.sedT <= 0) this.mode = 'SLEEP';
        break;
      case 'CHASE': {
        this.state = 'ALERT';
        this.suspicion = 0.9;
        this.repathT -= dt;
        if (this.repathT <= 0) { this.repathT = 0.3; this.goTo(p.x, p.z); }
        const done = this.followPath(dt, ctx.alert ? 4.8 : 4.4, 10);
        if (done) this.turnTo(Math.atan2(p.x - this.x, p.z - this.z), 10, dt);
        this.barkT -= dt;
        if (this.barkT <= 0) this.doBark(ctx);
        if (d < 0.75) { if (ctx.alert) ctx.capture(this); else ctx.raiseAlert(this); }
        if (!ctx.alert) {
          if (p.hidden || d > 14) this.loseT += dt; else this.loseT = 0;
          if (this.loseT > 3) { this.mode = 'RETURN'; this.goTo(this.home.x, this.home.z); }
        }
        break;
      }
      case 'RETURN': {
        this.state = 'PATROL';
        this.suspicion = 0;
        if (ctx.alert) { this.wake(ctx, false); break; }
        if (d < this.smellRadiusValue || (p.sprinting && d < this.smellRadiusValue * (CFG.DOG_SPRINT_WAKE / CFG.DOG_SMELL_RADIUS))) { this.wake(ctx, true); break; }
        if (this.followPath(dt, 3.2, 8)) { this.mode = 'SLEEP'; this.heading = Math.PI * 0.5; }
        break;
      }
    }
    if (this.mode === 'SLEEP' || this.mode === 'SEDATED') this.moving = false;

    this.animateDog(dt);
    this.syncMesh();
  }

  private animateDog(dt: number): void {
    const r = this.rig;
    const target = this.mode === 'CHASE' || this.mode === 'RETURN' ? 1 : 0;
    this.awake += (target - this.awake) * Math.min(1, dt * 6);
    const w = this.awake;
    r.legs.forEach((l, i) => { l.scale.y = 0.12 + 0.88 * w; l.position.y = 0.15 * (0.12 + 0.88 * w); l.rotation.x = this.moving ? Math.sin(this.walkPhase + i * 1.6) * 0.6 : 0; });
    r.body.position.y = (1 - w) * -0.12 + (this.moving ? Math.abs(Math.sin(this.walkPhase)) * 0.05 : 0);
    r.head.rotation.x = (1 - w) * 0.5;
    r.eyes.forEach((e) => { e.scale.y = 0.12 + 0.88 * w; });
    r.body.scale.y = 1 + Math.sin(this.time * (1.5 + w * 9)) * 0.03;
    r.tail.rotation.z = this.mode === 'CHASE' ? Math.sin(this.time * 18) * 0.6 : 0;

    // anneau d'odorat
    const asleep = this.sleeping;
    this.ring.visible = asleep;
    this.ring.position.set(this.x, 0.075, this.z);
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 3.2);
    const sed = this.mode === 'SEDATED';
    this.ringMat.color.setHex(sed ? 0x6aa0ff : 0xff2a2a);
    this.fillMat.color.setHex(sed ? 0x6aa0ff : 0xff2a2a);
    this.ringMat.opacity = sed ? 0.25 : 0.35 + 0.35 * pulse;
    this.fillMat.opacity = sed ? 0.04 : 0.05 + 0.07 * pulse;
    this.ring.scale.setScalar(1 + 0.012 * pulse);

    // Zzz flottants
    this.zzz.forEach((s, i) => {
      const ph = (this.time * (sed ? 0.3 : 0.45) + i / 3) % 1;
      s.visible = asleep;
      s.position.set(this.x + 0.25 + ph * 0.35, 0.8 + ph * 0.9, this.z + 0.1);
      const sc = (sed ? 0.42 : 0.28) + ph * 0.3;
      s.scale.set(sc, sc, sc);
      (s.material as THREE.SpriteMaterial).opacity = Math.sin(ph * Math.PI) * (sed ? 1 : 0.8);
      (s.material as THREE.SpriteMaterial).color.setHex(sed ? 0x9ab8ff : 0xffffff);
    });
  }

  isNear(x: number, z: number, r: number): boolean {
    return distToBox(x, z, { minX: this.x, maxX: this.x, minZ: this.z, maxZ: this.z }) <= r;
  }
}
