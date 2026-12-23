// ============================================================================
//  Input — clavier (ZQSD / WASD / flèches), souris, molette.
//  Les codes physiques (event.code) fonctionnent sur AZERTY comme sur QWERTY.
// ============================================================================
import * as THREE from 'three';

const GAME_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyZ', 'KeyQ', 'KeyE', 'KeyC', 'Digit1', 'Digit2', 'Digit3',
  'ControlLeft', 'ControlRight', 'Tab',
]);

export class Input {
  keys = new Set<string>();
  pressed = new Set<string>();
  mouse = new THREE.Vector2(0, 0); // NDC
  mouseDown = false;
  mouseReleased = false;
  mousePressed = false;
  wheel = 0;
  crouchToggle = false;
  private canvas: HTMLElement;
  private handlers: Array<[EventTarget, string, EventListener, AddEventListenerOptions | boolean | undefined]> = [];

  constructor(canvas: HTMLElement) {
    this.canvas = canvas;
    const on = (t: EventTarget, type: string, fn: (e: never) => void, opt?: AddEventListenerOptions | boolean) => {
      t.addEventListener(type, fn as EventListener, opt);
      this.handlers.push([t, type, fn as EventListener, opt]);
    };
    on(window, 'keydown', (e: KeyboardEvent) => {
      if (GAME_KEYS.has(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    on(window, 'keyup', (e: KeyboardEvent) => { this.keys.delete(e.code); });
    on(window, 'blur', () => { this.keys.clear(); this.mouseDown = false; });
    on(window, 'mousemove', (e: MouseEvent) => {
      const r = this.canvas.getBoundingClientRect();
      this.mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
    });
    on(window, 'mousedown', (e: MouseEvent) => {
      if (e.button !== 0) return;
      if ((e.target as HTMLElement).closest('button, .screen')) return;
      this.mouseDown = true;
      this.mousePressed = true;
    });
    on(window, 'mouseup', (e: MouseEvent) => {
      if (e.button !== 0) return;
      if (this.mouseDown) this.mouseReleased = true;
      this.mouseDown = false;
    });
    on(canvas, 'wheel', (e: WheelEvent) => { e.preventDefault(); this.wheel += Math.sign(e.deltaY); }, { passive: false });
    on(window, 'contextmenu', (e: Event) => e.preventDefault());
  }

  down(...codes: string[]): boolean { return codes.some((c) => this.keys.has(c)); }
  hit(...codes: string[]): boolean { return codes.some((c) => this.pressed.has(c)); }

  get ctrl(): boolean { return this.keys.has('ControlLeft') || this.keys.has('ControlRight'); }
  get shift(): boolean { return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'); }

  /** À appeler en fin de frame : efface les fronts montants. */
  endFrame(): void {
    this.pressed.clear();
    this.mouseReleased = false;
    this.mousePressed = false;
    this.wheel = 0;
  }

  reset(): void {
    this.keys.clear(); this.pressed.clear();
    this.mouseDown = false; this.mouseReleased = false; this.mousePressed = false;
    this.wheel = 0; this.crouchToggle = false;
  }

  dispose(): void {
    this.handlers.forEach(([t, type, fn, opt]) => t.removeEventListener(type, fn, opt));
    this.handlers = [];
  }
}
