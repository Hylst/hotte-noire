// ============================================================================
//  GameEngine — boucle principale (requestAnimationFrame + deltaTime borné),
//  états MENU / PLAYING / ALERT_ESCAPE / VICTORY / GAMEOVER, caméra tactique,
//  interactions, gadgets, orchestration de tous les modules.
// ============================================================================
import * as THREE from 'three';
import { CFG, DIFFICULTIES, DIFFICULTY_ORDER } from './types';
import type { Difficulty, GameState, GadgetKind, LevelDef, Vec2 } from './types';
import { createLevels } from './levels';
import { LevelBuilder } from './LevelBuilder';
import type { World } from './World';
import { Player } from './Player';
import { StealthAndLightEngine } from './StealthAndLightEngine';
import { Guard, Dog } from './Enemy';
import type { Enemy, EnemyCtx } from './Enemy';
import { AudioSynthesizer } from './AudioSynthesizer';
import { UIManager } from './UIManager';
import type { EndReport } from './UIManager';
import { Input } from './Input';
import { castRay, distToBox } from './raycast2d';
import { createGadgetMesh } from './models';
import { makeGlowTexture } from './textures';
import { bumpRank, readSave, setTutorialDone, writeSave } from './storage';
import type { Rank, SaveData } from './storage';
import { QUALITY_ORDER, resolveQuality } from './quality';
import type { Quality, QualityPreset } from './quality';
import { GADGET_NAMES, guideStep } from './ux';

interface Interactable {
  key: string; x: number; z: number; y: number; range: number;
  label: string; hold: boolean; act: () => void;
}
interface Projectile {
  kind: GadgetKind; mesh: THREE.Object3D; t: number; T: number;
  sx: number; sz: number; tx: number; tz: number; h: number;
}

const GADGETS: GadgetKind[] = ['coal', 'soot', 'nonos'];

export class GameEngine {
  state: GameState = 'MENU';
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(40, 1, 0.1, 220);
  private input: Input;
  private audio = new AudioSynthesizer();
  private ui: UIManager;
  private levels: LevelDef[] = createLevels();
  private save!: SaveData;
  private difficulty: Difficulty = 'rodeur';
  quality: QualityPreset = resolveQuality('auto');

  private levelIndex = 0;
  private world!: World;
  private player!: Player;
  private stealth!: StealthAndLightEngine;
  private enemies: Enemy[] = [];
  private ctx!: EnemyCtx;

  private raf = 0;
  private last = 0;
  private time = 0;
  private paused = false;
  private missionTime = 0;
  private alerts = 0;
  private tutCrouched = false;
  private tutLight = false;
  private panic = 0;
  private lastTickSec = -1;
  private alertAge = 0;
  private counts: Record<GadgetKind, number> = { coal: 0, soot: 0, nonos: 0 };
  private selected = 0;
  private projectiles: Projectile[] = [];
  private aiming = false;
  private aimPoint: Vec2 = { x: 0, z: 0 };
  private holdKey = '';
  private holdProgress = 0;
  private holdNoiseT = 0;
  private camFocus = new THREE.Vector3();
  private camInit = false;
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private tmp = new THREE.Vector3();
  private resizeObs: ResizeObserver;
  private disposed = false;

  // visuels de visée
  private aimDots!: THREE.Points;
  private aimRing!: THREE.Mesh;
  private aimRadius!: THREE.Mesh;
  private arrow!: THREE.Group;
  private glowTex = makeGlowTexture();

  constructor(container: HTMLElement) {
    this.container = container;
    this.save = writeSave(readSave(this.levels.length), this.levels.length);
    this.difficulty = this.save.difficulty;
    container.innerHTML = '';
    container.style.overflow = 'hidden';
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.setClearColor(0x090d16);
    const cv = this.renderer.domElement;
    cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;';
    container.appendChild(cv);
    const uiRoot = document.createElement('div');
    uiRoot.id = 'hotte-noire-ui';
    container.appendChild(uiRoot);

    // ambiance : obscurité bleutée
    this.scene.background = new THREE.Color(0x090d16);
    this.scene.fog = new THREE.FogExp2(0x090d16, 0.012);
    this.scene.add(new THREE.AmbientLight(0x19213a, 5.5));
    const moon = new THREE.DirectionalLight(0x6674a0, 1.0);
    moon.position.set(-8, 20, 6);
    this.scene.add(moon);

    this.input = new Input(cv);
    this.ui = new UIManager(uiRoot, {
      onStart: (i) => { this.audio.init(); this.startLevel(i); },
      onResume: () => this.setPaused(false),
      onPause: () => this.setPaused(true),
      onRestart: () => { this.audio.init(); this.startLevel(this.levelIndex); },
      onNext: () => this.startLevel(Math.min(this.levels.length - 1, this.levelIndex + 1)),
      onMenu: () => this.toMenu(),
      onMute: () => this.toggleMute(),
      onDifficulty: (id) => this.setDifficulty(id),
      onSelectGadget: (i) => this.selectGadget(i),
      onStick: (x, y) => this.input.setStick(x, y),
      onButton: (code, down) => { if (down) this.input.virtualDown(code); else this.input.virtualUp(code); },
      onSettings: (patch) => this.applySettings(patch),
      onSkipTutorial: () => this.skipTutorial(),
    }, this.levels.map((l) => l.name));
    this.audio.setVolumes(this.save.music, this.save.sfx, this.save.muted);
    this.ui.setMuteIcon(this.save.muted);
    this.ui.setSettings({ music: this.save.music, sfx: this.save.sfx, quality: this.save.quality });
    this.ui.setDifficultySelected(this.difficulty);

    this.buildAimVisuals();
    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(container);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.resize();
    this.applyQuality(this.save.quality);

    if (new URLSearchParams(window.location.search).has('debug')) {
      (window as unknown as { __hotteNoire?: GameEngine }).__hotteNoire = this; // point d'entrée de debug / tests
    }
    this.container.dataset.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'true' : 'false';
    this.loadLevel(0);
    this.toMenu();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  // ---------------------------------------------------------------- cycle de vie
  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.resizeObs.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.input.dispose();
    this.ui.dispose();
    this.audio.dispose();
    this.unloadLevel();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.container.innerHTML = '';
    const debugWindow = window as unknown as { __hotteNoire?: GameEngine };
    if (debugWindow.__hotteNoire === this) delete debugWindow.__hotteNoire;
  }

  private onVisibility = () => { if (document.hidden && (this.state === 'PLAYING' || this.state === 'ALERT_ESCAPE')) this.setPaused(true); };

  private resize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private buildAimVisuals(): void {
    const N = 34;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    this.aimDots = new THREE.Points(g, new THREE.PointsMaterial({ map: this.glowTex, size: 0.2, color: 0xffffff, transparent: true, depthWrite: false, depthTest: false }));
    this.aimDots.frustumCulled = false;
    this.aimDots.renderOrder = 10;
    this.aimDots.visible = false;
    this.scene.add(this.aimDots);
    this.aimRing = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.46, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, depthTest: false, side: THREE.DoubleSide }));
    this.aimRing.rotation.x = -Math.PI / 2;
    this.aimRing.renderOrder = 10;
    this.aimRing.visible = false;
    this.scene.add(this.aimRing);
    this.aimRadius = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 72), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
    this.aimRadius.rotation.x = -Math.PI / 2;
    this.aimRadius.renderOrder = 9;
    this.aimRadius.visible = false;
    this.scene.add(this.aimRadius);

    // flèche d'extraction dorée / violette
    this.arrow = new THREE.Group();
    const gold = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.62, 4), new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.85, depthTest: false }));
    gold.rotation.x = Math.PI / 2;
    const violet = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.8, 4), new THREE.MeshBasicMaterial({ color: 0x9b5cff, transparent: true, opacity: 0.45, depthTest: false }));
    violet.rotation.x = Math.PI / 2;
    this.arrow.add(violet, gold);
    this.arrow.renderOrder = 11;
    this.arrow.visible = false;
    this.scene.add(this.arrow);
  }

  // ---------------------------------------------------------------- niveaux
  private unloadLevel(): void {
    if (!this.world) return;
    this.enemies.forEach((e) => e.dispose());
    this.enemies = [];
    this.stealth?.dispose();
    this.scene.remove(this.world.root);
    this.scene.remove(this.player.group);
    this.world.dispose();
    this.projectiles.forEach((p) => this.scene.remove(p.mesh));
    this.projectiles = [];
  }

  private loadLevel(i: number): void {
    this.unloadLevel();
    this.levelIndex = i;
    const def = this.levels[i];
    this.world = LevelBuilder.build(def);
    this.scene.add(this.world.root);
    this.player = new Player(this.world);
    this.scene.add(this.player.group);
    this.stealth = new StealthAndLightEngine(this.world);
    const difficultyCfg = DIFFICULTIES[this.difficulty];
    for (const ed of def.enemies) {
      this.enemies.push(ed.kind === 'dog' ? new Dog(ed, this.world, difficultyCfg) : new Guard(ed, this.world, difficultyCfg));
    }
    this.ctx = {
      world: this.world, player: this.player, stealth: this.stealth, audio: this.audio,
      time: 0, alert: false, enemies: this.enemies,
      raiseAlert: (src) => this.raiseAlert(src),
      capture: (src) => this.capture(src),
    };
    this.counts = { ...def.gadgets };
    const firstGadget = GADGETS.findIndex((kind) => this.counts[kind] > 0);
    this.selected = firstGadget >= 0 ? firstGadget : 0;
    this.missionTime = 0;
    this.alerts = 0;
    this.tutCrouched = false;
    this.tutLight = false;
    this.panic = 0;
    this.holdKey = '';
    this.holdProgress = 0;
    this.aiming = false;
    this.paused = false;
    this.camInit = false;
    this.input.reset();
    this.ui.clearLabels();
    this.ui.setGuide(null);
    this.ui.hideRing();
    this.ui.setAlert(false, 0);
    this.aimDots.visible = this.aimRing.visible = this.aimRadius.visible = this.arrow.visible = false;
  }

  private skipTutorial(): void {
    if (this.save.tutorialDone) return;
    this.save = writeSave(setTutorialDone(this.save, this.levels.length, true), this.levels.length);
    this.ui.setGuide(null);
    this.audio.click();
  }

  private selectGadget(i: number): void {
    const kind = GADGETS[i];
    if (!kind) return;
    if (this.counts[kind] <= 0) {
      this.ui.toast(`Plus de ${GADGET_NAMES[kind]} !`, 'bad', 1500);
      return;
    }
    this.selected = i;
  }

  private cycleGadget(dir: 1 | -1): void {
    for (let step = 1; step <= GADGETS.length; step++) {
      const index = (this.selected + dir * step + GADGETS.length * 2) % GADGETS.length;
      if (this.counts[GADGETS[index]] > 0) {
        this.selected = index;
        return;
      }
    }
  }

  private bestRanks(): Array<Rank | null> {
    return this.save.ranks;
  }

  private setDifficulty(id: Difficulty): void {
    if (!DIFFICULTY_ORDER.includes(id)) return;
    this.difficulty = id;
    this.save = writeSave({ ...this.save, difficulty: id }, this.levels.length);
    this.ui.setDifficultySelected(id);
    this.audio.click();
  }

  private toggleMute(): boolean {
    this.audio.init();
    const muted = this.audio.toggleMute();
    this.save = writeSave({ ...this.save, muted }, this.levels.length);
    return muted;
  }

  private applySettings(patch: { music?: number; sfx?: number; quality?: Quality }): void {
    const next: Partial<SaveData> = {};
    if (typeof patch.music === 'number' && Number.isFinite(patch.music)) next.music = Math.min(1, Math.max(0, patch.music));
    if (typeof patch.sfx === 'number' && Number.isFinite(patch.sfx)) next.sfx = Math.min(1, Math.max(0, patch.sfx));
    if (patch.quality && QUALITY_ORDER.includes(patch.quality)) next.quality = patch.quality;
    this.save = writeSave({ ...this.save, ...next }, this.levels.length);
    this.audio.setVolumes(this.save.music, this.save.sfx, this.save.muted);
    this.ui.setSettings({ music: this.save.music, sfx: this.save.sfx, quality: this.save.quality });
    if (next.quality) this.applyQuality(this.save.quality);
  }

  private applyQuality(choice: Quality): void {
    const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
    const preset = resolveQuality(choice, {
      hardwareConcurrency: nav.hardwareConcurrency,
      deviceMemory: nav.deviceMemory,
      saveData: nav.connection?.saveData,
    });
    this.quality = preset;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap));
    this.renderer.shadowMap.enabled = preset.shadows;
    if (this.scene.fog instanceof THREE.FogExp2) this.scene.fog.density = preset.fogDensity;
    if (this.container) this.resize();
  }

  private toMenu(): void {
    if (this.levelIndex !== 0 || this.state !== 'MENU') this.loadLevel(0);
    this.state = 'MENU';
    this.player.group.visible = false;
    this.player.x = this.player.z = -200;
    this.ui.showMenu(this.levels.map((l) => l.subtitle), this.bestRanks(), this.difficulty);
    this.audio.resume();
    this.audio.setTension(0, false, 0);
  }

  private startLevel(i: number): void {
    this.loadLevel(i);
    this.state = 'PLAYING';
    this.player.group.visible = true;
    this.ui.hideMenu();
    this.ui.showPause(false);
    this.ui.setMuteIcon(this.audio.muted);
    this.ui.toast(`${this.levels[i].name} — ${this.levels[i].intro}`, 'info', 7000);
    this.audio.resume();
  }

  private setPaused(p: boolean): void {
    if (this.state !== 'PLAYING' && this.state !== 'ALERT_ESCAPE') return;
    if (this.paused === p) return;
    this.paused = p;
    this.ui.showPause(p);
    if (p) { this.audio.suspend(); this.aiming = false; this.input.mouseDown = false; } else this.audio.resume();
  }

  // ------------------------------------------------------------- alerte & fin
  private raiseAlert(src: Enemy | null): void {
    if (this.state !== 'PLAYING') return;
    this.state = 'ALERT_ESCAPE';
    this.alerts++;
    this.panic = CFG.PANIC_TIME * DIFFICULTIES[this.difficulty].panicMul;
    this.alertAge = 0;
    this.lastTickSec = -1;
    this.aiming = false;
    this.audio.sting();
    this.ui.flash('#ff1e1e');
    this.ui.toast(src ? 'ALERTE ROUGE ! Les lumières s\'allument — sprintez vers la cheminée !' : 'ALERTE !', 'bad', 3500);
    this.player.setSackCount(this.player.stolen);
  }

  private capture(_src: Enemy): void {
    if (this.state !== 'ALERT_ESCAPE' || this.alertAge < 1.3) return; // délai de grâce pour fuir
    this.finish('captured');
  }

  private giftsDone(): number { return this.world.gifts.filter((g) => g.stolen).length; }

  private finish(kind: 'victory' | 'captured' | 'timeout' | 'incomplete'): void {
    this.ui.setGuide(null);
    const total = this.world.gifts.length;
    const done = this.giftsDone();
    const snack = this.world.snack.sabotaged;
    const ghost = this.alerts === 0;
    const mm = Math.floor(this.missionTime / 60);
    const ss = Math.floor(this.missionTime % 60);
    const lines: EndReport['lines'] = [
      { label: 'Cadeaux remplacés par du charbon', value: `${done} / ${total}`, ok: done >= total },
      { label: 'Saboteur Gourmet (lait & biscuits)', value: snack ? 'accompli' : 'raté', ok: snack },
      { label: 'Fantôme Absolu (aucune alerte)', value: ghost ? 'accompli' : `${this.alerts} alerte(s)`, ok: ghost },
      { label: 'Difficulté des gardiens', value: DIFFICULTIES[this.difficulty].name },
      { label: 'Durée de la mission', value: `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}` },
    ];
    this.aiming = false;
    this.aimDots.visible = this.aimRing.visible = this.aimRadius.visible = this.arrow.visible = false;
    this.ui.hideRing();
    this.ui.clearLabels();
    this.audio.setTension(0, false, 0);
    if (kind === 'victory') {
      this.state = 'VICTORY';
      this.player.group.visible = false;
      const rank: Rank = snack && ghost ? 'S' : snack || ghost ? 'A' : 'B';
      this.save = writeSave(
        bumpRank(setTutorialDone(this.save, this.levels.length, true), this.levelIndex, rank, this.levels.length),
        this.levels.length,
      );
      this.audio.chime(true);
      this.audio.laugh();
      this.ui.showEnd({ victory: true, title: 'Nuit Sainte Corrompue', reason: 'La Hotte Noire remonte par la cheminée, la hotte pleine de charbon.', rank, lines, hasNext: this.levelIndex < this.levels.length - 1 });
    } else {
      this.state = 'GAMEOVER';
      this.audio.chime(false);
      const reasons = {
        captured: 'Les habitants ont attrapé le rôdeur de la Nuit Sainte.',
        timeout: 'Le compte à rebours est écoulé : la maison entière est réveillée.',
        incomplete: 'Vous avez fui sans avoir remplacé tous les cadeaux. La nuit est perdue.',
        victory: '',
      };
      this.ui.showEnd({ victory: false, title: kind === 'incomplete' ? 'Mission inachevée' : 'Capturé !', reason: reasons[kind], rank: null, lines, hasNext: false });
    }
  }

  // ---------------------------------------------------------------- boucle
  private loop = (now: number): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, Math.max(0.0001, (now - this.last) / 1000)); // deltaTime borné
    this.last = now;
    try {
      this.step(dt);
    } catch (err) {
      console.error(err);
    }
    this.renderer.render(this.scene, this.camera);
    this.input.endFrame();
  };

  private step(dt: number): void {
    if ((this.state === 'PLAYING' || this.state === 'ALERT_ESCAPE') && (this.input.hit('KeyP', 'Escape'))) this.setPaused(!this.paused);
    if (this.paused) return;
    this.time += dt;
    this.ctx.time = this.time;

    switch (this.state) {
      case 'MENU': this.stepMenu(dt); break;
      case 'PLAYING':
      case 'ALERT_ESCAPE': this.stepPlaying(dt); break;
      default: this.stepEnded(dt); break;
    }
    this.audio.update();
  }

  private stepMenu(dt: number): void {
    this.ctx.alert = false;
    this.enemies.forEach((e) => e.update(dt, this.ctx));
    this.stealth.drain();
    this.world.update(dt, this.time);
    const c = new THREE.Vector3(this.world.cols / 2 + Math.sin(this.time * 0.1) * this.world.cols * 0.22, 0, this.world.rows / 2);
    this.stealth.updateLights(dt, this.time, false, { x: c.x, z: c.z });
    this.placeCamera(c, 21, 58, dt, true);
  }

  private stepEnded(dt: number): void {
    this.world.update(dt, this.time);
    this.stealth.updateLights(dt, this.time, this.state === 'GAMEOVER', this.player);
    this.stealth.drain();
    this.placeCamera(this.tmp.set(this.player.x, 0, this.player.z), CFG.CAMERA_DIST, CFG.CAMERA_PITCH_DEG, dt, false);
  }

  private stepPlaying(dt: number): void {
    const { player, world, stealth, enemies, input, audio } = this;
    const alertActive = this.state === 'ALERT_ESCAPE';
    this.missionTime += dt;

    // ----- commandes
    if (input.hit('KeyC')) input.crouchToggle = !input.crouchToggle;
    if (input.hit('Digit1', 'Numpad1')) this.selectGadget(0);
    if (input.hit('Digit2', 'Numpad2')) this.selectGadget(1);
    if (input.hit('Digit3', 'Numpad3')) this.selectGadget(2);
    if (input.wheel !== 0) this.cycleGadget(input.wheel > 0 ? 1 : -1);

    // ----- visée / lancer parabolique
    this.updateAim();

    // ----- joueur
    player.update(dt, input, stealth, audio, this.aiming);
    if (player.crouching) this.tutCrouched = true;

    // ----- exposition lumineuse (raycast d'occlusion) puis ennemis
    stealth.computeVisibility(dt, player, enemies);
    this.ctx.alert = alertActive;
    for (const e of enemies) e.update(dt, this.ctx);
    if (this.state === 'GAMEOVER' || this.state === 'VICTORY') return;

    // ----- propagation sonore vers les ennemis
    for (const ev of stealth.drain()) {
      for (const e of enemies) {
        if (e.kind === 'dog') continue;
        if (stealth.heardBy(e.x, e.z, ev)) e.hear(ev, this.ctx);
      }
    }

    this.updateProjectiles(dt);
    this.updateInteractions(dt);

    world.update(dt, this.time);
    stealth.updateLights(dt, this.time, alertActive, player);

    // ----- compte à rebours de panique
    if (alertActive) {
      this.alertAge += dt;
      this.panic -= dt;
      const sec = Math.ceil(this.panic);
      if (sec !== this.lastTickSec && sec > 0) { this.lastTickSec = sec; audio.tick(sec <= 3); }
      if (this.panic <= 0) { this.finish('timeout'); return; }
    }

    // ----- caméra
    const la = new THREE.Vector2(input.mouse.x * CFG.CAMERA_LOOKAHEAD, -input.mouse.y * CFG.CAMERA_LOOKAHEAD);
    if (la.length() > CFG.CAMERA_LOOKAHEAD) la.setLength(CFG.CAMERA_LOOKAHEAD);
    this.placeCamera(this.tmp.set(player.x + la.x, 0, player.z + la.y), CFG.CAMERA_DIST, CFG.CAMERA_PITCH_DEG, dt, false);

    // ----- audio adaptatif
    let maxSusp = 0;
    for (const e of enemies) maxSusp = Math.max(maxSusp, e.suspicion);
    let fireProx = 0;
    for (const f of world.fires) fireProx = Math.max(fireProx, 1 - Math.hypot(f.x - player.x, f.z - player.z) / 9);
    audio.setTension(maxSusp, alertActive, Math.max(0, fireProx));

    this.updateHud(maxSusp);
  }

  // ------------------------------------------------------------------ caméra
  private placeCamera(focus: THREE.Vector3, dist: number, pitchDeg: number, dt: number, instant: boolean): void {
    if (!this.camInit || instant) { this.camFocus.copy(focus); this.camInit = true; }
    else this.camFocus.lerp(focus, 1 - Math.exp(-5.5 * dt));
    const pitch = (pitchDeg * Math.PI) / 180;
    const aspect = this.camera.aspect;
    const d = dist * Math.pow(Math.max(1, 1.6 / aspect), 0.6);
    this.camera.position.set(this.camFocus.x, this.camFocus.y + Math.sin(pitch) * d, this.camFocus.z + Math.cos(pitch) * d);
    this.camera.lookAt(this.camFocus.x, 0, this.camFocus.z);
  }

  private groundAt(ndc: THREE.Vector2): Vec2 | null {
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.groundPlane, this.tmp);
    return hit ? { x: hit.x, z: hit.z } : null;
  }

  // ------------------------------------------------------------ gadgets
  private updateAim(): void {
    const { input, player, world } = this;
    const kind = GADGETS[this.selected];
    const g = this.groundAt(input.mouse);
    if (g) {
      let dx = g.x - player.x;
      let dz = g.z - player.z;
      const d = Math.hypot(dx, dz) || 1;
      const dist = Math.min(d, CFG.THROW_RANGE);
      dx /= d; dz /= d;
      // le projectile s'arrête sur le premier mur / meuble haut
      const hit = castRay(player.x, player.z, dx, dz, dist, world.visionBoxes);
      const tdist = hit < dist ? Math.max(0.3, hit - 0.2) : dist;
      this.aimPoint = { x: player.x + dx * tdist, z: player.z + dz * tdist };
    }
    player.aimTarget = this.aimPoint;
    if (input.mousePressed && this.state !== 'VICTORY') {
      if (this.counts[kind] > 0) this.aiming = true;
      else this.ui.toast(`Plus de ${GADGET_NAMES[kind]} !`, 'bad', 1500);
    }
    if (this.aiming && input.mouseReleased) {
      this.aiming = false;
      if (this.counts[kind] > 0) this.throwGadget(kind);
    }
    if (this.aiming && !input.mouseDown) this.aiming = false;

    const show = this.aiming;
    this.aimDots.visible = this.aimRing.visible = show;
    this.aimRadius.visible = show && kind !== 'nonos';
    if (show) {
      const col = kind === 'coal' ? 0xffa050 : kind === 'soot' ? 0xb08aff : 0x7ab8ff;
      (this.aimDots.material as THREE.PointsMaterial).color.setHex(col);
      (this.aimRing.material as THREE.MeshBasicMaterial).color.setHex(col);
      (this.aimRadius.material as THREE.MeshBasicMaterial).color.setHex(col);
      const pos = this.aimDots.geometry.attributes.position as THREE.BufferAttribute;
      const sx = player.x, sz = player.z, tx = this.aimPoint.x, tz = this.aimPoint.z;
      const dist = Math.hypot(tx - sx, tz - sz);
      const h = 0.9 + dist * 0.14;
      for (let i = 0; i < pos.count; i++) {
        const u = i / (pos.count - 1);
        pos.setXYZ(i, sx + (tx - sx) * u, 1.3 * (1 - u) + 4 * h * u * (1 - u), sz + (tz - sz) * u);
      }
      pos.needsUpdate = true;
      this.aimRing.position.set(tx, 0.1, tz);
      this.aimRadius.position.set(tx, 0.08, tz);
      this.aimRadius.scale.setScalar(kind === 'soot' ? CFG.SOOT_RADIUS : CFG.NOISE_COAL);
    }
  }

  private throwGadget(kind: GadgetKind): void {
    const p = this.player;
    this.counts[kind]--;
    if (this.counts[kind] <= 0) {
      const next = GADGETS.findIndex((k) => this.counts[k] > 0);
      if (next >= 0) this.selected = next;
    }
    const mesh = createGadgetMesh(kind);
    mesh.position.set(p.x, 1.3, p.z);
    this.scene.add(mesh);
    const dist = Math.hypot(this.aimPoint.x - p.x, this.aimPoint.z - p.z);
    this.projectiles.push({ kind, mesh, t: 0, T: 0.35 + dist * 0.045, sx: p.x, sz: p.z, tx: this.aimPoint.x, tz: this.aimPoint.z, h: 0.9 + dist * 0.14 });
    this.audio.whoosh();
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.t += dt;
      const u = Math.min(1, pr.t / pr.T);
      pr.mesh.position.set(pr.sx + (pr.tx - pr.sx) * u, 1.3 * (1 - u) + 4 * pr.h * u * (1 - u) + 0.1, pr.sz + (pr.tz - pr.sz) * u);
      pr.mesh.rotation.x += dt * 9;
      pr.mesh.rotation.z += dt * 6;
      if (u >= 1) {
        this.scene.remove(pr.mesh);
        this.projectiles.splice(i, 1);
        this.landGadget(pr);
      }
    }
  }

  private landGadget(pr: Projectile): void {
    const { stealth, audio, ui } = this;
    if (pr.kind === 'coal') {
      audio.impact();
      stealth.emitSound(pr.tx, pr.tz, CFG.NOISE_COAL, 'impact', true);
    } else if (pr.kind === 'soot') {
      audio.puff();
      this.world.addSootCloud(pr.tx, pr.tz, CFG.SOOT_RADIUS, CFG.SOOT_DURATION);
      ui.toast('Nuage de suie : les cônes de vision sont coupés (8 s)', 'info', 2200);
    } else {
      const dog = this.enemies.find((e): e is Dog => e instanceof Dog && Math.hypot(e.x - pr.tx, e.z - pr.tz) < 2.6);
      if (dog) {
        dog.sedate(CFG.NONOS_SLEEP);
        audio.sleep();
        ui.toast('Le chien s\'endort profondément… (20 s)', 'good', 2600);
      } else {
        audio.impact();
        stealth.emitSound(pr.tx, pr.tz, 3, 'impact', false);
        ui.toast('Le Nonos a manqué sa cible…', 'bad', 1800);
      }
    }
  }

  // ------------------------------------------------------------ interactions
  private buildInteractables(): Interactable[] {
    const { world, player, ui, audio, stealth } = this;
    const list: Interactable[] = [];
    world.rooms.forEach((room) => room.switches.forEach((sw, k) => {
      list.push({
        key: `sw:${room.def.id}:${k}`, x: sw.x, z: sw.z, y: 1.6, range: 1.35, hold: false,
        label: room.on ? 'Éteindre' : 'Allumer',
        act: () => {
          world.setRoomLights(room.def.id, !room.on);
          if (!room.on) this.tutLight = true;
          audio.click();
          stealth.emitSound(sw.x, sw.z, 2.5, 'switch', false);
        },
      });
    }));
    world.plugs.forEach((pl) => list.push({
      key: pl.id, x: pl.x, z: pl.z, y: 1.0, range: 1.35, hold: false,
      label: pl.plugged ? 'Débrancher le sapin' : 'Rebrancher',
      act: () => {
        world.setPlug(pl, !pl.plugged);
        if (!pl.plugged) this.tutLight = true;
        audio.click();
      },
    }));
    world.gifts.forEach((g) => {
      if (g.stolen) return;
      list.push({
        key: `gift:${g.id}`, x: g.x, z: g.z, y: 0.9, range: 1.25, hold: true,
        label: 'Saboter le cadeau (maintenir)',
        act: () => {
          world.stealGift(g);
          const n = this.giftsDone();
          player.setSackCount(n);
          audio.laugh();
          ui.flash('#6a2aff');
          ui.toast(n >= world.gifts.length ? 'Tous les cadeaux sont du charbon ! Rejoignez la cheminée.' : `Cadeau remplacé par du charbon (${n}/${world.gifts.length})`, 'good', 3000);
        },
      });
    });
    if (!world.snack.sabotaged) {
      list.push({
        key: 'snack', x: world.snack.x, z: world.snack.z, y: 1.3, range: 1.9, hold: true,
        label: 'Saboter lait & biscuits (maintenir)',
        act: () => { world.sabotageSnack(); audio.laugh(); ui.toast('Lait tourné, biscuits au charbon : Saboteur Gourmet !', 'good', 3000); },
      });
    }
    const fire = world.exitFire;
    const allDone = this.giftsDone() >= world.gifts.length;
    list.push({
      key: 'exit', x: fire.inst.def.x, z: fire.inst.def.z, y: 2.3, range: 99, hold: false,
      label: allDone ? 'Remonter par la cheminée' : this.state === 'ALERT_ESCAPE' ? 'Fuir par la cheminée' : `Cheminée — il reste ${world.gifts.length - this.giftsDone()} cadeau(x)`,
      act: () => {
        if (allDone) this.finish('victory');
        else if (this.state === 'ALERT_ESCAPE') this.finish('incomplete');
        else ui.toast(`Il reste ${world.gifts.length - this.giftsDone()} cadeau(x) à saboter avant de partir.`, 'bad', 2200);
      },
    });
    return list;
  }

  private updateInteractions(dt: number): void {
    const { player, world, input, ui, audio, stealth } = this;
    let best: Interactable | null = null;
    let bd = Infinity;
    for (const it of this.buildInteractables()) {
      let d: number;
      if (it.key === 'exit') {
        d = distToBox(player.x, player.z, world.exitFire.inst.box);
        if (d > 1.4) continue;
      } else {
        d = Math.hypot(it.x - player.x, it.z - player.z);
        if (d > it.range) continue;
      }
      if (d < bd) { bd = d; best = it; }
    }

    let holding = false;
    if (best) {
      ui.label('prompt', best.x, best.y, best.z, `<span class="prompt"><kbd>E</kbd> ${best.label}</span>`);
      if (best.hold) {
        if (input.down('KeyE') && !player.sprinting) {
          holding = true;
          if (this.holdKey !== best.key) { this.holdKey = best.key; this.holdProgress = 0; }
          this.holdProgress += dt / CFG.SABOTAGE_HOLD;
          this.holdNoiseT -= dt;
          if (this.holdNoiseT <= 0) {
            this.holdNoiseT = 0.55;
            audio.rustle();
            stealth.emitSound(player.x, player.z, 2.4, 'sabotage', false);
          }
          if (this.holdProgress >= 1) { this.holdProgress = 0; this.holdKey = ''; best.act(); }
        }
      } else if (input.hit('KeyE')) {
        best.act();
      }
    }
    player.sabotaging = holding;
    if (!holding) this.holdProgress = Math.max(0, this.holdProgress - dt * 3);
    if (this.holdProgress > 0.01) ui.setRing(player.x, 1.0, player.z, Math.min(1, this.holdProgress)); else ui.hideRing();

    // indication [C] Se cacher
    if (!player.crouching) {
      for (const h of world.hideSpots) {
        if (distToBox(player.x, player.z, h.zone) < 1.2) {
          ui.label('hide', player.x, 2.5, player.z, `<span class="prompt soft"><kbd>C</kbd> Se cacher</span>`);
          break;
        }
      }
    } else if (player.hidden) {
      ui.label('hide', player.x, 1.6, player.z, `<span class="prompt soft hid">Caché</span>`);
    }

    // flèche d'extraction
    const allDone = this.giftsDone() >= world.gifts.length;
    const fire = world.exitFire;
    const dx = fire.x - player.x;
    const dz = fire.z - player.z;
    const dd = Math.hypot(dx, dz);
    this.arrow.visible = allDone && dd > 3.5 && this.state !== 'VICTORY';
    if (this.arrow.visible) {
      this.arrow.position.set(player.x + (dx / dd) * 2.1, 0.2 + Math.sin(this.time * 4) * 0.06, player.z + (dz / dd) * 2.1);
      this.arrow.rotation.y = Math.atan2(dx, dz);
    }
  }

  // --------------------------------------------------------------------- HUD
  private updateHud(maxSusp: number): void {
    const { ui, player, world, enemies } = this;
    ui.beginFrame(this.camera, this.renderer.domElement.clientWidth, this.renderer.domElement.clientHeight);

    // marqueurs au-dessus des ennemis (?, !, jauge de détection, bulles)
    enemies.forEach((e, i) => {
      let html = '';
      if (e.speech) html += `<div class="bubble">${e.speech.text}</div>`;
      if (e.state === 'ALERT') html += '<div class="mk mk-a">!</div>';
      else if (e.state === 'SUSPICIOUS') {
        const pct = Math.round(e.suspicion * 100);
        html += `<div class="susp"><i style="width:${pct}%"></i><b>${pct}%</b></div>`;
      } else if (e.state === 'INVESTIGATE') html += '<div class="mk mk-q">?</div>';
      else if (e instanceof Dog && e.sedated) html += '<div class="mk mk-z">Zzz</div>';
      if (html) ui.label(`e${i}`, e.x, e.kind === 'dog' ? 1.3 : e.kind === 'child' ? 1.95 : 2.35, e.z, html);
    });

    let spotted = 0;
    enemies.forEach((e) => { if (e instanceof Guard && e.sees) spotted = Math.max(spotted, e.suspicion); });
    ui.setObjectives(this.levels[this.levelIndex].name.replace(/ — .*/, ''), this.giftsDone(), world.gifts.length, world.snack.sabotaged, this.alerts === 0);
    ui.setEye(player.visibility, spotted, player.hidden, player.crouching);
    ui.setSuspicion(maxSusp, spotted);
    ui.setPosture(player.crouching, player.hidden, player.sprinting);
    ui.setNoise(player.noiseShown);
    ui.setTimer(this.missionTime);
    ui.setGadgets(this.counts, this.selected);
    ui.setAlert(this.state === 'ALERT_ESCAPE', this.panic);
    if (!this.save.tutorialDone) {
      ui.setGuide(guideStep(this.giftsDone(), world.gifts.length, this.tutCrouched || this.tutLight));
    } else {
      ui.setGuide(null);
    }
    ui.endFrame();
  }
}
