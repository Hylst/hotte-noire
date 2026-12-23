// ============================================================================
//  Player — le rôdeur : déplacement omnidirectionnel fluide, accroupi / cachette
//  (sous table ou lit, derrière canapé), émission de bruit, animation, matériaux
//  réactifs à la pénombre et hotte qui se remplit.
// ============================================================================
import * as THREE from 'three';
import { CFG } from './types';
import type { Box, Vec2 } from './types';
import { createHotteNoire } from './models';
import type { HotteNoireRig } from './models';
import { resolveCircleBoxes, pointInBox, angleDiff } from './raycast2d';
import { floorKindAt } from './geometry';
import type { World } from './World';
import type { Input } from './Input';
import type { StealthAndLightEngine } from './StealthAndLightEngine';
import type { AudioSynthesizer } from './AudioSynthesizer';

const VIOLET = new THREE.Color(0x9b5cff);
const AMBER = new THREE.Color(0xffc060);
const RED = new THREE.Color(0xff3a3a);

export class Player {
  x = 0;
  z = 0;
  vx = 0;
  vz = 0;
  heading = Math.PI;
  rig: HotteNoireRig;
  crouching = false;
  hidden = false;
  sprinting = false;
  moving = false;
  speed = 0;
  /** visibilityScore 0..1 calculé par le StealthAndLightEngine */
  visibility = 0.1;
  noiseRadius = 0;
  noiseShown = 0;
  sabotaging = false;
  stolen = 0;
  aimTarget: Vec2 | null = null;

  private stepTimer = 0;
  private walkPhase = 0;
  private crouchBlend = 0;
  private hideBlend = 0;
  private time = 0;
  private boxesStanding: Box[];
  private boxesCrouch: Box[];

  constructor(private world: World) {
    this.rig = createHotteNoire();
    this.rig.rim.uRimStrength.value = 0.6;
    this.boxesStanding = world.collisionBoxes;
    const crawl = new Set(world.furniture.filter((f) => f.crawlUnder).map((f) => f.id));
    this.boxesCrouch = world.collisionBoxes.filter((b) => !(b.owner && crawl.has(b.owner)));
    this.x = world.def.spawn.x;
    this.z = world.def.spawn.z;
    this.rig.group.position.set(this.x, 0, this.z);
  }

  get group(): THREE.Group { return this.rig.group; }

  setSackCount(n: number): void {
    this.stolen = n;
    this.rig.sackGifts.forEach((g, i) => { g.visible = i < n; });
    this.rig.sack.scale.setScalar(1 + n * 0.035);
  }

  /** Cachette actuelle sous les pieds du rôdeur ? */
  private findHide(): 'under' | 'behind' | null {
    for (const h of this.world.hideSpots) if (pointInBox(this.x, this.z, h.zone)) return h.kind;
    return null;
  }

  update(dt: number, input: Input, stealth: StealthAndLightEngine, audio: AudioSynthesizer, aiming: boolean): void {
    this.time += dt;
    const world = this.world;

    // ----- entrée directionnelle (ZQSD / WASD / flèches)
    let mx = 0, mz = 0;
    if (input.down('KeyW', 'KeyZ', 'ArrowUp')) mz -= 1;
    if (input.down('KeyS', 'ArrowDown')) mz += 1;
    if (input.down('KeyA', 'KeyQ', 'ArrowLeft')) mx -= 1;
    if (input.down('KeyD', 'ArrowRight')) mx += 1;
    const wantMove = mx !== 0 || mz !== 0;
    if (wantMove) { const l = Math.hypot(mx, mz); mx /= l; mz /= l; }

    // ----- posture
    const wantsSprint = input.shift && wantMove;
    if (wantsSprint && input.crouchToggle && !this.findHide()) input.crouchToggle = false;
    let crouch = input.crouchToggle || input.ctrl;
    // impossible de se relever sous une table ou un lit
    const hideNow = this.findHide();
    if (!crouch && hideNow === 'under') { crouch = true; input.crouchToggle = true; }
    this.crouching = crouch;
    this.sprinting = wantsSprint && !crouch;
    this.hidden = crouch && hideNow !== null;

    const base = crouch ? CFG.CROUCH_SPEED : this.sprinting ? CFG.SPRINT_SPEED : CFG.WALK_SPEED;
    const speed = this.sabotaging ? 0 : base;
    const tx = mx * speed;
    const tz = mz * speed;
    const k = Math.min(1, dt * 14);
    this.vx += (tx - this.vx) * k;
    this.vz += (tz - this.vz) * k;
    this.speed = Math.hypot(this.vx, this.vz);
    this.moving = this.speed > 0.35;

    // ----- déplacement + collisions glissantes
    const pos = { x: this.x + this.vx * dt, z: this.z + this.vz * dt };
    resolveCircleBoxes(pos, CFG.PLAYER_RADIUS, crouch ? this.boxesCrouch : this.boxesStanding);
    this.x = pos.x;
    this.z = pos.z;

    // ----- orientation
    if (aiming && this.aimTarget) {
      const want = Math.atan2(this.aimTarget.x - this.x, this.aimTarget.z - this.z);
      this.heading += angleDiff(want, this.heading) * Math.min(1, dt * 14);
    } else if (this.moving) {
      const want = Math.atan2(this.vx, this.vz);
      this.heading += angleDiff(want, this.heading) * Math.min(1, dt * 12);
    }

    // ----- bruit : pas, parquet grinçant, débris
    let radius = 0;
    if (this.moving) {
      radius = this.sprinting ? CFG.NOISE_SPRINT : crouch ? 0.6 : CFG.NOISE_WALK;
      const floor = floorKindAt(world.def.grid, this.x, this.z);
      const creak = floor === 'creaky' && !crouch;
      if (creak) radius = Math.max(radius, CFG.NOISE_CREAK);
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        this.stepTimer = this.sprinting ? 0.28 : crouch ? 0.7 : 0.48;
        if (creak) {
          audio.creak();
          stealth.emitSound(this.x, this.z, CFG.NOISE_CREAK, 'creak', true);
        } else if (!crouch) {
          stealth.emitSound(this.x, this.z, radius, this.sprinting ? 'sprint' : 'step', radius > 1.2);
        }
      }
      for (const d of world.debris) {
        d.cooldown -= dt;
        if (d.cooldown <= 0 && Math.hypot(d.x - this.x, d.z - this.z) < 0.55) {
          d.cooldown = 2.5;
          audio.rustle();
          const r = crouch ? CFG.NOISE_DEBRIS * 0.5 : CFG.NOISE_DEBRIS;
          radius = Math.max(radius, r);
          stealth.emitSound(d.x, d.z, r, 'debris', true);
        }
      }
    } else {
      this.stepTimer = 0;
      for (const d of world.debris) d.cooldown -= dt;
    }
    this.noiseRadius = radius;
    this.noiseShown += (radius - this.noiseShown) * Math.min(1, dt * 8);

    this.animate(dt);
  }

  private animate(dt: number): void {
    const rig = this.rig;
    this.crouchBlend += ((this.crouching ? 1 : 0) - this.crouchBlend) * Math.min(1, dt * 12);
    this.hideBlend += ((this.hidden ? 1 : 0) - this.hideBlend) * Math.min(1, dt * 8);
    this.walkPhase += this.speed * dt * 3.2;
    const amp = Math.min(1, this.speed / 3) * 0.75;
    rig.legL.rotation.x = Math.sin(this.walkPhase) * amp;
    rig.legR.rotation.x = -Math.sin(this.walkPhase) * amp;
    rig.armL.rotation.x = -Math.sin(this.walkPhase) * amp * 0.8;
    rig.armR.rotation.x = Math.sin(this.walkPhase) * amp * 0.8;
    rig.body.scale.y = 1 - this.crouchBlend * (0.34 + 0.2 * this.hideBlend);
    rig.body.position.y = Math.abs(Math.sin(this.walkPhase)) * 0.03 * Math.min(1, this.speed / 3);
    rig.body.rotation.x = this.sprinting ? 0.22 : 0;
    rig.tongue.rotation.x = Math.sin(this.time * 6) * 0.25 + (this.sprinting ? 0.4 : 0);

    // matériaux réactifs : opacité + liseré violet (caché) / ambre-rouge (exposé)
    const op = 1 - this.hideBlend * 0.62;
    rig.materials.forEach((m) => { m.opacity = op; });
    const v = this.visibility;
    rig.rim.uRimColor.value.copy(VIOLET).lerp(AMBER, Math.min(1, v * 1.4)).lerp(RED, Math.max(0, v - 0.85) * 4);
    rig.rim.uRimStrength.value = 0.45 + v * 0.7 + this.hideBlend * 1.3;

    rig.group.position.set(this.x, 0, this.z);
    rig.group.rotation.y = this.heading;
  }
}
