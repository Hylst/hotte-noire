// ============================================================================
//  UIManager — HUD, marqueurs 3D projetés en 2D (Vector3.project(camera)),
//  écrans de menu / pause / bilan. DOM pur (aucune dépendance React).
// ============================================================================
import * as THREE from 'three';
import { DIFFICULTIES, DIFFICULTY_ORDER } from './types';
import type { Difficulty, GadgetKind } from './types';
import type { Rank } from './storage';
import { QUALITY_ORDER } from './quality';
import type { Quality } from './quality';
import {
  GADGET_NAMES,
  gadgetAriaLabel,
  gadgetTip,
  rankOutlook,
  stealthFeedback,
  suspicionFeedback,
  type GuideStep,
} from './ux';

export interface UICallbacks {
  onStart(level: number): void;
  onResume(): void;
  onPause(): void;
  onRestart(): void;
  onNext(): void;
  onMenu(): void;
  onMute(): boolean;
  onDifficulty(id: Difficulty): void;
  onSelectGadget(i: number): void;
  onStick(x: number, y: number): void;
  onButton(code: string, down: boolean): void;
  onSettings(patch: { music?: number; sfx?: number; quality?: Quality }): void;
  onSkipTutorial(): void;
}

export interface EndReport {
  victory: boolean;
  title: string;
  reason: string;
  rank: Rank | null;
  lines: Array<{ label: string; value: string; ok?: boolean }>;
  hasNext: boolean;
}

const RANK_TITLES: Record<Rank, string> = {
  S: 'Esprit de Noël Corrompu',
  A: 'Ombre Redoutée',
  B: 'Maraudeur de Minuit',
};

const SVG_COAL = '<svg viewBox="0 0 32 32" width="30" height="30"><polygon points="6,22 9,11 17,6 26,12 27,22 18,27" fill="#15151b" stroke="#6a6a78" stroke-width="1.5"/><polygon points="13,14 18,12 20,17 15,19" fill="#ff5a1a"/><circle cx="22" cy="20" r="1.6" fill="#ff8a30"/></svg>';
const SVG_SOOT = '<svg viewBox="0 0 32 32" width="30" height="30"><circle cx="11" cy="18" r="7" fill="#2a2830"/><circle cx="19" cy="14" r="8" fill="#33313b"/><circle cx="23" cy="20" r="6" fill="#25232b"/><circle cx="15" cy="22" r="6" fill="#1c1a21"/><circle cx="19" cy="14" r="8" fill="none" stroke="#8a7ab0" stroke-width="1"/></svg>';
const SVG_NONOS = '<svg viewBox="0 0 32 32" width="30" height="30"><g fill="#efe6c8" stroke="#8a7a50" stroke-width="1"><rect x="9" y="13" width="14" height="6" rx="3" transform="rotate(-35 16 16)"/><circle cx="7" cy="11" r="3.4"/><circle cx="11" cy="7" r="3.4"/><circle cx="25" cy="21" r="3.4"/><circle cx="21" cy="25" r="3.4"/></g><path d="M19 6 h6 l-5 5 h5" fill="none" stroke="#9ab8ff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const SVG_SOUND = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/><path d="M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
const SVG_MUTED = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';

const GADGET_INFO: Array<{ kind: GadgetKind; ico: string; name: string }> = [
  { kind: 'coal', ico: SVG_COAL, name: GADGET_NAMES.coal },
  { kind: 'soot', ico: SVG_SOOT, name: GADGET_NAMES.soot },
  { kind: 'nonos', ico: SVG_NONOS, name: GADGET_NAMES.nonos },
];

export class UIManager {
  private $: <T extends HTMLElement>(sel: string) => T;
  private labels = new Map<string, { el: HTMLElement; html: string; seen: boolean }>();
  private v = new THREE.Vector3();
  private cam: THREE.Camera | null = null;
  private w = 1;
  private h = 1;
  private lastEye = '';
  private toastTimer = 0;
  private lastObj = '';
  private lastGadgets = '';
  private lastGuide = '';
  private lastSusp = '';
  private lastPosture = '';
  settingsOpen = false;
  currentSettings: { music: number; sfx: number; quality: Quality } = { music: 0.7, sfx: 0.85, quality: 'auto' };
  private onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && this.settingsOpen) {
      event.stopPropagation();
      this.toggleSettings(false);
      return;
    }
    if (this.settingsOpen) return;
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;
    if ((event.key === 'r' || event.key === 'R') && this.$('#u-end').style.display === 'flex') {
      event.preventDefault();
      this.cb.onRestart();
    }
  };

  constructor(private root: HTMLElement, private cb: UICallbacks, actNames: string[]) {
    root.innerHTML = this.template(actNames);
    this.$ = <T extends HTMLElement>(sel: string) => root.querySelector(sel) as T;

    this.$('#u-pause').onclick = (e) => { (e.currentTarget as HTMLElement).blur(); cb.onPause(); };
    this.$('#u-mute').onclick = (e) => { (e.currentTarget as HTMLElement).blur(); this.setMuteIcon(cb.onMute()); };
    this.$('#u-mute2').onclick = (e) => { (e.currentTarget as HTMLElement).blur(); this.setMuteIcon(cb.onMute()); };
    this.$('#u-settings-menu').onclick = () => this.toggleSettings();
    this.$('#u-pause-settings').onclick = () => this.toggleSettings();
    this.$('#u-settings-close').onclick = () => this.toggleSettings(false);
    const music = this.$<HTMLInputElement>('#u-music-volume');
    const sfx = this.$<HTMLInputElement>('#u-sfx-volume');
    music.oninput = () => {
      const value = Number(music.value) / 100;
      this.$('#u-music-out').textContent = `${Math.round(value * 100)} %`;
      cb.onSettings({ music: value });
    };
    sfx.oninput = () => {
      const value = Number(sfx.value) / 100;
      this.$('#u-sfx-out').textContent = `${Math.round(value * 100)} %`;
      cb.onSettings({ sfx: value });
    };
    root.querySelectorAll<HTMLElement>('.qbtn').forEach((button) => {
      button.onclick = () => cb.onSettings({ quality: button.dataset.quality as Quality });
    });
    window.addEventListener('keydown', this.onKeyDown, true);
    this.$('#u-resume').onclick = () => cb.onResume();
    this.$('#u-pause-restart').onclick = () => cb.onRestart();
    this.$('#u-pause-menu').onclick = () => cb.onMenu();
    this.$('#u-end-next').onclick = () => cb.onNext();
    this.$('#u-end-retry').onclick = () => cb.onRestart();
    this.$('#u-end-menu').onclick = () => cb.onMenu();
    this.$('#u-guide-skip').onclick = () => cb.onSkipTutorial();
    root.querySelectorAll<HTMLElement>('[data-act]').forEach((el) => {
      el.onclick = () => cb.onStart(Number(el.dataset.act));
    });
    root.querySelectorAll<HTMLElement>('[data-diff]').forEach((el) => {
      el.onclick = () => cb.onDifficulty(el.dataset.diff as Difficulty);
    });
    this.buildGadgetBar();
    this.initTouch();
  }

  /** Commandes tactiles : joystick de déplacement et boutons d'action. */
  private initTouch(): void {
    const stick = this.$('#u-stick');
    const knob = this.$('#u-knob');
    const radius = (): number => Math.max(24, stick.getBoundingClientRect().width / 2 - 22);
    const apply = (dx: number, dy: number): void => {
      const len = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, len);
      const nx = (dx / len) * k;
      const ny = (dy / len) * k;
      knob.style.transform = `translate(${nx * radius()}px, ${ny * radius()}px)`;
      this.cb.onStick(nx, ny);
    };
    const move = (e: PointerEvent): void => {
      const r = stick.getBoundingClientRect();
      apply(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
    };
    let stickId: number | null = null;
    stick.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      stickId = e.pointerId;
      stick.setPointerCapture(e.pointerId);
      move(e);
    });
    stick.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) move(e); });
    const endStick = (e: PointerEvent): void => {
      if (e.pointerId !== stickId) return;
      stickId = null;
      knob.style.transform = 'translate(0px, 0px)';
      this.cb.onStick(0, 0);
    };
    stick.addEventListener('pointerup', endStick);
    stick.addEventListener('pointercancel', endStick);

    this.root.querySelectorAll<HTMLButtonElement>('.tui-btn').forEach((btn) => {
      const code = btn.dataset.code ?? '';
      const down = (e: PointerEvent): void => {
        e.preventDefault();
        btn.classList.add('on');
        btn.setPointerCapture(e.pointerId);
        this.cb.onButton(code, true);
      };
      const up = (): void => {
        btn.classList.remove('on');
        this.cb.onButton(code, false);
      };
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('lostpointercapture', up);
    });
  }

  // ------------------------------------------------------------------ gabarit
  private template(acts: string[]): string {
    const cards = acts.map((n, i) => `
      <button class="act-card" data-act="${i}">
        <span class="act-num">${['I', 'II', 'III'][i]}</span>
        <span class="act-name">${n.replace(/^Acte [IV]+ — /, '')}</span>
        <span class="act-sub" id="u-sub-${i}"></span>
        <span class="act-best" id="u-best-${i}"></span>
      </button>`).join('');
    return `
    <div class="hud" id="u-hud" style="display:none">
      <div class="hud-tl panel">
        <div class="act-title" id="u-act"></div>
        <ul class="obj" id="u-obj"></ul>
        <div class="rank-outlook" id="u-rank-outlook"><b id="u-rank-label"></b><span id="u-rank-body"></span></div>
        <div class="guide" id="u-guide" hidden>
          <div class="guide-head">
            <span class="guide-title" id="u-guide-title"></span>
            <span class="guide-step" id="u-guide-step"></span>
          </div>
          <p class="guide-body" id="u-guide-body"></p>
          <button type="button" class="guide-skip" id="u-guide-skip">Passer le tutoriel</button>
        </div>
      </div>
      <div class="hud-tc">
        <div class="eye-wrap" id="u-eyewrap">
          <svg viewBox="0 0 90 50" class="eye">
            <defs><clipPath id="u-eyeclip"><path id="u-eyeclipp" d=""/></clipPath></defs>
            <path id="u-eyeout" d="" class="eye-out"/>
            <g clip-path="url(#u-eyeclip)">
              <circle id="u-iris" cx="45" cy="25" r="14" fill="#9b5cff"/>
              <circle cx="45" cy="25" r="5.5" fill="#05030a"/>
              <circle cx="40" cy="20" r="2.2" fill="rgba(255,255,255,.7)"/>
            </g>
          </svg>
        </div>
        <div class="vis-label" id="u-vis">Invisible</div>
        <div class="vis-advice" id="u-vis-advice"></div>
        <div class="susp-hud" id="u-susp-hud" aria-label="Suspicion des gardiens">
          <span class="susp-state" id="u-susp-state">Aucune suspicion</span>
          <div class="susp-bar"><i id="u-susp-fill"></i></div>
          <b id="u-susp-pct">0%</b>
        </div>
        <div class="posture" id="u-posture" data-state="stand">Debout</div>
        <div class="noise" title="Rayon sonore">
          <svg viewBox="0 0 40 30" class="noise-ico">
            <circle cx="6" cy="15" r="3" fill="currentColor"/>
            <path id="u-n1" d="M13 9 Q18 15 13 21" class="arc"/>
            <path id="u-n2" d="M19 5 Q27 15 19 25" class="arc"/>
            <path id="u-n3" d="M25 1 Q37 15 25 29" class="arc"/>
          </svg>
          <span class="noise-label">Bruit</span>
          <span id="u-noise">0.0 m</span>
        </div>
      </div>
      <div class="hud-tr">
        <div class="clock" id="u-time">00:00</div>
        <button class="btn-i" id="u-mute" type="button" title="Son" aria-label="Couper le son" aria-pressed="false">${SVG_SOUND}</button>
        <button class="btn-i" id="u-pause" type="button" title="Pause (P)" aria-label="Mettre en pause">❚❚</button>
      </div>
      <div class="hud-bc" id="u-gadgets-wrap">
        <div class="gadget-tip" id="u-gadget-tip"></div>
        <div class="slots" id="u-gadgets"></div>
      </div>
      <div class="hud-bl">ZQSD déplacer · <b>Maj</b> courir · <b>C</b> accroupi · <b>E</b> agir · <b>Clic maintenu</b> viser / relâcher lancer · <b>1 2 3</b> gadgets</div>
      <div class="tui" id="u-touch">
        <div class="tui-stick" id="u-stick" role="group" aria-label="Joystick de déplacement">
          <div class="tui-knob" id="u-knob"></div>
        </div>
        <div class="tui-pad">
          <button class="tui-btn tui-gadget" type="button" data-code="Digit1" aria-label="Gadget 1, charbon">1</button>
          <button class="tui-btn tui-gadget" type="button" data-code="Digit2" aria-label="Gadget 2, bombe de suie">2</button>
          <button class="tui-btn tui-gadget" type="button" data-code="Digit3" aria-label="Gadget 3, nonos somnifère">3</button>
          <button class="tui-btn" type="button" data-code="ShiftLeft" aria-label="Courir">Courir</button>
          <button class="tui-btn" type="button" data-code="KeyC" aria-label="Accroupi">Accroupi</button>
          <button class="tui-btn tui-main" type="button" data-code="KeyE" aria-label="Agir, maintenir pour saboter">Agir</button>
        </div>
      </div>
    </div>
    <div id="u-labels"></div>
    <div id="u-ring"><svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="25" class="rb"/><circle id="u-ringfg" cx="30" cy="30" r="25" class="rf" transform="rotate(-90 30 30)"/></svg></div>
    <div id="u-alert"><div class="vig"></div><div class="alert-box"><div class="alert-title">ALERTE !</div><div class="alert-count" id="u-count">10.0</div><div class="alert-sub">Sprintez jusqu'à la cheminée !</div></div></div>
    <div id="u-toast"></div>
    <div id="u-flash"></div>
    <section class="settings-panel" id="u-settings" aria-labelledby="u-settings-heading" hidden>
      <div class="settings-head">
        <span id="u-settings-heading">Réglages</span>
        <button class="btn-i" id="u-settings-close" type="button" aria-label="Fermer les réglages">✕</button>
      </div>
      <label class="setting" for="u-music-volume">
        <span class="setting-label">Musique</span>
        <input id="u-music-volume" type="range" min="0" max="100" step="5" value="70">
        <output id="u-music-out" for="u-music-volume">70 %</output>
      </label>
      <label class="setting" for="u-sfx-volume">
        <span class="setting-label">Effets</span>
        <input id="u-sfx-volume" type="range" min="0" max="100" step="5" value="85">
        <output id="u-sfx-out" for="u-sfx-volume">85 %</output>
      </label>
      <div class="setting setting-col">
        <span class="setting-label" id="u-quality-label">Qualité graphique</span>
        <div class="qbtns" role="group" aria-labelledby="u-quality-label">
          ${QUALITY_ORDER.map((id) => `<button class="qbtn" type="button" data-quality="${id}" aria-pressed="${id === 'auto' ? 'true' : 'false'}">${id === 'auto' ? 'Auto' : id === 'low' ? 'Basse' : 'Haute'}</button>`).join('')}
        </div>
      </div>
    </section>

    <section class="screen" id="u-menu">
      <button class="btn-i menu-mute" id="u-mute2" type="button" title="Son" aria-label="Couper le son" aria-pressed="false">${SVG_SOUND}</button>
      <button class="btn-i menu-settings" id="u-settings-menu" type="button" title="Réglages" aria-label="Réglages" aria-expanded="false">⚙</button>
      <div class="menu-inner">
        <div class="ornament">❄ ✦ ❄</div>
        <h1 class="logo">LA HOTTE<br />NOIRE</h1>
        <h2 class="logo-sub">L'Ombre de la Nuit Sainte</h2>
        <p class="lore">Ce soir, la hotte est noire et les cheminées sont grandes ouvertes. Glissez-vous dans l'ombre, éteignez les lueurs, et remplacez chaque cadeau par du charbon.</p>
        <div class="cards">${cards}</div>
        <div class="difficulty" role="group" aria-label="Difficulté des gardiens">
          <span class="diff-title">Difficulté des gardiens</span>
          <div class="diff-btns">
            ${DIFFICULTY_ORDER.map((id) => `<button class="diff-btn" type="button" data-diff="${id}" aria-pressed="${id === 'rodeur' ? 'true' : 'false'}" title="${DIFFICULTIES[id].desc}">${DIFFICULTIES[id].name}</button>`).join('')}
          </div>
        </div>
        <div class="controls">
          <div><b>Z Q S D</b> / flèches — se déplacer</div>
          <div><b>Maj</b> — courir (6.5 m de bruit)</div>
          <div><b>C</b> / <b>Ctrl</b> — s'accroupir, se cacher sous une table, un lit ou derrière un canapé</div>
          <div><b>E</b> — interrupteur, prise, cheminée · <b>maintenir</b> pour saboter</div>
          <div><b>Molette</b> / <b>1 2 3</b> — gadget · <b>Clic maintenu</b> + relâcher — lancer</div>
          <div><b>P</b> / <b>Échap</b> — pause · <b>R</b> au bilan — rejouer immédiatement</div>
        </div>
        <p class="credits">Jeu imaginé et dirigé par Geoffroy Streit (Hylst), avec l'aide d'une IA. Graphismes 3D générés par IA, sons synthétisés en Web Audio.</p>
      </div>
    </section>

    <section class="screen" id="u-pausescreen" style="display:none">
      <div class="menu-inner small">
        <h2 class="logo-sub big">Pause</h2>
        <div class="btn-col">
          <button class="btn" id="u-resume">Reprendre</button>
          <button class="btn alt" id="u-pause-settings">Réglages</button>
          <button class="btn alt" id="u-pause-restart">Recommencer l'acte</button>
          <button class="btn alt" id="u-pause-menu">Menu principal</button>
        </div>
      </div>
    </section>

    <section class="screen" id="u-end" style="display:none">
      <div class="menu-inner small">
        <h2 class="end-title" id="u-end-title"></h2>
        <div class="rank" id="u-rank"></div>
        <div class="rank-title" id="u-rank-title"></div>
        <p class="end-reason" id="u-end-reason"></p>
        <ul class="end-lines" id="u-end-lines"></ul>
        <div class="btn-col">
          <button class="btn" id="u-end-next" type="button">Acte suivant ➜</button>
          <button class="btn alt" id="u-end-retry" type="button">Rejouer l'acte</button>
          <button class="btn alt" id="u-end-menu" type="button">Menu principal</button>
        </div>
        <p class="end-hint" id="u-end-hint"></p>
        <p class="credits">Geoffroy Streit (Hylst), avec l'aide d'une IA. Graphismes 3D générés par IA, sons synthétisés en Web Audio.</p>
      </div>
    </section>`;
  }

  private buildGadgetBar(): void {
    const bar = this.$('#u-gadgets');
    bar.innerHTML = GADGET_INFO.map((g, i) => `
      <button type="button" class="slot" data-slot="${i}" aria-pressed="false">
        <span class="slot-key">${i + 1}</span>
        <span class="slot-ico" aria-hidden="true">${g.ico}</span>
        <span class="slot-name">${g.name}</span>
        <span class="slot-qty" id="u-qty-${i}">x0</span>
      </button>`).join('');
    bar.querySelectorAll<HTMLElement>('.slot').forEach((el) => {
      el.onclick = () => this.cb.onSelectGadget(Number(el.dataset.slot));
    });
  }

  // ------------------------------------------------------------- écrans
  showMenu(levelSubs: string[], best: Array<Rank | null>, difficulty?: Difficulty): void {
    levelSubs.forEach((s, i) => { this.$(`#u-sub-${i}`).textContent = s; });
    best.forEach((b, i) => { this.$(`#u-best-${i}`).innerHTML = b ? `Meilleur rang : <b class="r-${b}">${b}</b>` : 'Jamais terminé'; });
    if (difficulty) this.setDifficultySelected(difficulty);
    this.$('#u-menu').style.display = 'flex';
    this.$('#u-pausescreen').style.display = 'none';
    this.$('#u-end').style.display = 'none';
    this.$('#u-hud').style.display = 'none';
    this.setGuide(null);
    this.setAlert(false, 0);
    this.hideRing();
  }
  hideMenu(): void { this.$('#u-menu').style.display = 'none'; this.$('#u-hud').style.display = 'block'; this.$('#u-end').style.display = 'none'; }

  setGuide(step: GuideStep | null): void {
    const key = step ? `${step.step}|${step.title}|${step.body}` : '';
    if (key === this.lastGuide) return;
    this.lastGuide = key;
    const el = this.$('#u-guide');
    if (!step) {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    this.$('#u-guide-title').textContent = step.title;
    this.$('#u-guide-step').textContent = `Étape ${step.step} sur ${step.total}`;
    this.$('#u-guide-body').textContent = step.body;
  }

  toggleSettings(force?: boolean): void {
    const open = typeof force === 'boolean' ? force : !this.settingsOpen;
    this.settingsOpen = open;
    this.$('#u-settings').hidden = !open;
    const button = this.$('#u-settings-menu');
    button.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) this.$<HTMLInputElement>('#u-music-volume').focus({ preventScroll: true });
  }

  setSettings(settings: { music?: number; sfx?: number; quality?: Quality }): void {
    this.currentSettings = { ...this.currentSettings, ...settings };
    const music = Math.round(Math.max(0, Math.min(1, Number(this.currentSettings.music))) * 100);
    const sfx = Math.round(Math.max(0, Math.min(1, Number(this.currentSettings.sfx))) * 100);
    this.$<HTMLInputElement>('#u-music-volume').value = String(music);
    this.$('#u-music-out').textContent = `${music} %`;
    this.$<HTMLInputElement>('#u-sfx-volume').value = String(sfx);
    this.$('#u-sfx-out').textContent = `${sfx} %`;
    this.root.querySelectorAll<HTMLElement>('.qbtn').forEach((button) => {
      button.setAttribute('aria-pressed', button.dataset.quality === this.currentSettings.quality ? 'true' : 'false');
    });
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown, true);
  }
  showPause(show: boolean): void { this.$('#u-pausescreen').style.display = show ? 'flex' : 'none'; }
  setMuteIcon(muted: boolean): void {
    for (const id of ['#u-mute', '#u-mute2']) {
      const button = this.$(id);
      button.innerHTML = muted ? SVG_MUTED : SVG_SOUND;
      button.setAttribute('aria-label', muted ? 'Activer le son' : 'Couper le son');
      button.setAttribute('aria-pressed', muted ? 'true' : 'false');
    }
  }

  setDifficultySelected(id: Difficulty): void {
    this.root.querySelectorAll<HTMLElement>('[data-diff]').forEach((button) => {
      const on = button.dataset.diff === id;
      button.classList.toggle('sel', on);
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  showEnd(r: EndReport): void {
    this.$('#u-end-title').textContent = r.title;
    this.$('#u-end-title').className = 'end-title ' + (r.victory ? 'win' : 'lose');
    const rank = this.$('#u-rank');
    rank.textContent = r.rank ?? '✕';
    rank.className = 'rank ' + (r.rank ? 'r-' + r.rank : 'r-X');
    this.$('#u-rank-title').textContent = r.rank ? RANK_TITLES[r.rank] : 'Capturé';
    this.$('#u-end-reason').textContent = r.reason;
    this.$('#u-end-lines').innerHTML = r.lines.map((l) => `<li class="${l.ok === undefined ? '' : l.ok ? 'ok' : 'ko'}"><span>${l.label}</span><b>${l.value}</b></li>`).join('');
    const next = r.victory && r.hasNext;
    const nextButton = this.$('#u-end-next');
    const retryButton = this.$('#u-end-retry');
    nextButton.style.display = next ? 'block' : 'none';
    retryButton.className = next ? 'btn alt' : 'btn';
    this.$('#u-end-hint').textContent = next
      ? 'Entrée pour l’acte suivant · R pour rejouer cet acte'
      : 'Entrée pour rejouer · R pour rejouer immédiatement';
    this.$('#u-end').style.display = 'flex';
    this.setGuide(null);
    this.setAlert(false, 0);
    this.hideRing();
    const primary = next ? nextButton : retryButton;
    primary.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- HUD
  setObjectives(act: string, giftsDone: number, giftsTotal: number, snack: boolean, ghostOk: boolean): void {
    const key = `${act}|${giftsDone}|${giftsTotal}|${snack}|${ghostOk}`;
    if (key === this.lastObj) return;
    this.lastObj = key;
    this.$('#u-act').textContent = act;
    this.$('#u-obj').innerHTML = `
      <li class="${giftsDone >= giftsTotal ? 'done' : ''}"><i>${giftsDone >= giftsTotal ? '✓' : '○'}</i> Cadeaux sabotés : <b>${giftsDone}/${giftsTotal}</b></li>
      <li class="sec ${snack ? 'done' : ''}"><i>${snack ? '✓' : '○'}</i> Lait &amp; biscuits sabotés : <b>[${snack ? '✓' : ' '}]</b></li>
      <li class="sec ${ghostOk ? '' : 'fail'}"><i>${ghostOk ? '○' : '✕'}</i> Fantôme absolu : <b>${ghostOk ? 'aucune alerte' : 'échoué'}</b></li>
      ${giftsDone >= giftsTotal ? '<li class="exit"><i>➜</i> Rejoignez la cheminée (E) !</li>' : ''}`;
    const outlook = rankOutlook(snack, ghostOk);
    this.$('#u-rank-label').textContent = outlook.label;
    this.$('#u-rank-label').className = `r-${outlook.rank}`;
    this.$('#u-rank-body').textContent = ` : ${outlook.body}`;
  }

  /** Œil de furtivité : fermé violet (invisible) → entrouvert (pénombre) → grand ouvert jaune / rouge. */
  setEye(visibility: number, spotted: number, hidden = false, crouching = false): void {
    const v = visibility;
    const feedback = stealthFeedback(v, spotted, hidden, crouching);
    const o = v <= 0.025 ? 0.07 : 0.28 + 0.72 * Math.min(1, Math.max(0, (v - 0.1) / 0.85));
    const key = `${Math.round(o * 60)}|${Math.round(v * 20)}|${spotted > 0.5 ? 1 : 0}|${hidden ? 1 : 0}|${crouching ? 1 : 0}`;
    if (key === this.lastEye) return;
    this.lastEye = key;
    const d = `M6 25 Q45 ${(25 - 23 * o).toFixed(2)} 84 25 Q45 ${(25 + 23 * o).toFixed(2)} 6 25 Z`;
    this.$('#u-eyeout').setAttribute('d', d);
    this.$('#u-eyeclipp').setAttribute('d', d);
    this.$('#u-iris').setAttribute('fill', feedback.color);
    const wrap = this.$('#u-eyewrap');
    wrap.style.color = feedback.color;
    this.$('#u-vis').textContent = feedback.label;
    this.$('#u-vis').style.color = feedback.color;
    this.$('#u-vis').title = feedback.advice;
    this.$('#u-vis-advice').textContent = feedback.advice;
  }

  setSuspicion(maxSuspicion: number, spotted: number): void {
    const info = suspicionFeedback(maxSuspicion, spotted);
    const pct = Math.round(Math.max(0, Math.min(1, spotted > 0.5 ? Math.max(maxSuspicion, spotted) : maxSuspicion)) * 100);
    const key = `${info.state}|${pct}`;
    if (key === this.lastSusp) return;
    this.lastSusp = key;
    this.$('#u-susp-state').textContent = info.state;
    this.$('#u-susp-state').style.color = info.color;
    this.$('#u-susp-pct').textContent = `${pct}%`;
    this.$('#u-susp-fill').style.width = `${pct}%`;
    this.$('#u-susp-hud').dataset.level = String(info.level);
  }

  setPosture(crouching: boolean, hidden: boolean, sprinting: boolean): void {
    const state = hidden ? 'hidden' : sprinting ? 'sprint' : crouching ? 'crouch' : 'stand';
    const label = state === 'hidden' ? 'Caché' : state === 'sprint' ? 'Course bruyante' : state === 'crouch' ? 'Accroupi' : 'Debout';
    if (`${state}|${label}` === this.lastPosture) return;
    this.lastPosture = `${state}|${label}`;
    const el = this.$('#u-posture');
    el.textContent = label;
    el.dataset.state = state;
  }

  setNoise(r: number): void {
    this.$('#u-noise').textContent = `${r.toFixed(1)} m`;
    const lit = r < 0.3 ? 0 : r < 2 ? 1 : r < 7 ? 2 : 3;
    ['#u-n1', '#u-n2', '#u-n3'].forEach((s, i) => { this.$(s).style.opacity = i < lit ? '1' : '0.15'; });
    this.$('#u-noise').style.color = lit >= 3 ? '#ff6a4a' : lit === 2 ? '#ffc060' : '#cfd6ff';
  }

  setTimer(sec: number): void {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    this.$('#u-time').textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  setGadgets(counts: Record<GadgetKind, number>, selected: number): void {
    const key = `${counts.coal}|${counts.soot}|${counts.nonos}|${selected}`;
    if (key === this.lastGadgets) return;
    this.lastGadgets = key;
    GADGET_INFO.forEach((g, i) => {
      const slot = this.root.querySelector(`[data-slot="${i}"]`) as HTMLElement;
      const count = counts[g.kind];
      slot.classList.toggle('sel', i === selected);
      slot.classList.toggle('empty', count <= 0);
      slot.setAttribute('aria-pressed', i === selected ? 'true' : 'false');
      slot.setAttribute('aria-disabled', count <= 0 ? 'true' : 'false');
      slot.setAttribute('aria-label', `${i + 1} ${gadgetAriaLabel(g.kind, count)}`);
      slot.title = gadgetTip(g.kind, count);
      this.$(`#u-qty-${i}`).textContent = `x${count}`;
    });
    const kind = GADGET_INFO[selected]?.kind ?? 'coal';
    this.$('#u-gadget-tip').textContent = gadgetTip(kind, counts[kind] ?? 0);
    this.$('#u-gadget-tip').dataset.gadget = kind;
  }

  setAlert(active: boolean, remaining: number): void {
    const el = this.$('#u-alert');
    el.classList.toggle('on', active);
    if (active) {
      const c = this.$('#u-count');
      c.textContent = Math.max(0, remaining).toFixed(1);
      c.classList.toggle('low', remaining < 4);
    }
  }

  toast(msg: string, kind: 'info' | 'good' | 'bad' = 'info', ms = 2600): void {
    const t = this.$('#u-toast');
    t.textContent = msg;
    t.className = 'on ' + kind;
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => { t.className = ''; }, ms);
  }

  flash(color: string): void {
    const f = this.$('#u-flash');
    f.style.background = color;
    f.style.transition = 'none';
    f.style.opacity = '0.55';
    requestAnimationFrame(() => { f.style.transition = 'opacity 0.9s ease-out'; f.style.opacity = '0'; });
  }

  // ----------------------------------------- marqueurs monde → écran
  beginFrame(camera: THREE.Camera, w: number, h: number): void {
    this.cam = camera;
    this.w = w;
    this.h = h;
    this.labels.forEach((l) => { l.seen = false; });
  }

  private project(x: number, y: number, z: number): { sx: number; sy: number } | null {
    if (!this.cam) return null;
    this.v.set(x, y, z).project(this.cam);
    if (this.v.z > 1 || this.v.z < -1) return null;
    return { sx: (this.v.x * 0.5 + 0.5) * this.w, sy: (-this.v.y * 0.5 + 0.5) * this.h };
  }

  label(key: string, x: number, y: number, z: number, html: string, cls = ''): void {
    const p = this.project(x, y, z);
    if (!p) return;
    let l = this.labels.get(key);
    if (!l) {
      const el = document.createElement('div');
      el.className = 'wl ' + cls;
      this.$('#u-labels').appendChild(el);
      l = { el, html: '', seen: false };
      this.labels.set(key, l);
    }
    if (l.html !== html) { l.el.innerHTML = html; l.html = html; }
    l.el.style.transform = `translate(${p.sx.toFixed(1)}px, ${p.sy.toFixed(1)}px) translate(-50%, -100%)`;
    l.el.style.display = 'block';
    l.seen = true;
  }

  endFrame(): void {
    this.labels.forEach((l) => { if (!l.seen) l.el.style.display = 'none'; });
  }

  clearLabels(): void {
    this.labels.forEach((l) => l.el.remove());
    this.labels.clear();
  }

  /** Anneau de progression autour du rôdeur (sabotage). */
  setRing(x: number, y: number, z: number, progress: number): void {
    const p = this.project(x, y, z);
    const el = this.$('#u-ring');
    if (!p) { el.style.display = 'none'; return; }
    el.style.display = 'block';
    el.style.transform = `translate(${p.sx.toFixed(1)}px, ${p.sy.toFixed(1)}px) translate(-50%, -50%)`;
    const circ = 2 * Math.PI * 25;
    const fg = this.$('#u-ringfg') as unknown as SVGCircleElement;
    fg.style.strokeDasharray = `${circ}`;
    fg.style.strokeDashoffset = `${circ * (1 - progress)}`;
  }
  hideRing(): void { this.$('#u-ring').style.display = 'none'; }
}
