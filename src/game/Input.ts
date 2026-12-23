// ============================================================================
//  Input — clavier (ZQSD / WASD / flèches), souris, molette et commandes tactiles.
//  Les codes physiques (event.code) fonctionnent sur AZERTY comme sur QWERTY.
// ============================================================================
import * as THREE from 'three';

const GAME_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyZ', 'KeyQ', 'KeyE', 'KeyC', 'Digit1', 'Digit2', 'Digit3',
  'ControlLeft', 'ControlRight', 'Tab',
]);

/** Traduit un vecteur de joystick (-1..1) en codes clavier de déplacement. */
export function stickToKeys(x: number, y: number, deadZone = 0.35): string[] {
  const codes: string[] = [];
  if (y < -deadZone) codes.push('KeyW');
  if (y > deadZone) codes.push('KeyS');
  if (x < -deadZone) codes.push('KeyA');
  if (x > deadZone) codes.push('KeyD');
  return codes;
}

export class Input {
  keys = new Set<string>();
  pressed = new Set<string>();
  mouse = new THREE.Vector2(0, 0); // NDC
  mouseDown = false;
  mouseReleased = false;
  mousePressed = false;
  wheel = 0;
  crouchToggle = false;
  touchMove = { x: 0, y: 0 };
  private stickKeys = new Set<string>();
  private aimPointer: number | null = null;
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
    on(window, 'blur', () => { this.keys.clear(); this.mouseDown = false; this.setStick(0, 0); });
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

    // Doigt sur la scène : viser puis relâcher pour lancer, comme la souris.
    // touch-action: pinch-zoom laisse le pincement de page aux deux doigts.
    const aimAt = (e: PointerEvent) => {
      const r = this.canvas.getBoundingClientRect();
      this.mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
    };
    on(canvas, 'pointerdown', ((e: PointerEvent) => {
      if (e.pointerType !== 'touch' || this.aimPointer !== null) return;
      e.preventDefault();
      this.aimPointer = e.pointerId;
      aimAt(e);
      this.mouseDown = true;
      this.mousePressed = true;
      this.canvas.setPointerCapture?.(e.pointerId);
    }) as (e: never) => void);
    on(canvas, 'pointermove', ((e: PointerEvent) => {
      if (e.pointerId !== this.aimPointer) return;
      aimAt(e);
    }) as (e: never) => void);
    const release = (e: PointerEvent) => {
      if (e.pointerId !== this.aimPointer) return;
      this.aimPointer = null;
      this.mouseReleased = true;
      this.mouseDown = false;
    };
    on(canvas, 'pointerup', release as (e: never) => void);
    on(canvas, 'pointercancel', release as (e: never) => void);
  }

  down(...codes: string[]): boolean { return codes.some((c) => this.keys.has(c)); }
  hit(...codes: string[]): boolean { return codes.some((c) => this.pressed.has(c)); }

  get ctrl(): boolean { return this.keys.has('ControlLeft') || this.keys.has('ControlRight'); }
  get shift(): boolean { return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'); }

  /** Joystick tactile : mappe le vecteur sur les codes de déplacement. */
  setStick(x: number, y: number): void {
    this.touchMove.x = x;
    this.touchMove.y = y;
    const want = new Set(stickToKeys(x, y));
    for (const code of this.stickKeys) if (!want.has(code)) this.keys.delete(code);
    for (const code of want) {
      if (!this.stickKeys.has(code)) {
        this.keys.add(code);
        this.pressed.add(code);
      }
    }
    this.stickKeys = want;
  }

  /** Bouton tactile maintenu : se comporte comme une touche enfoncée. */
  virtualDown(code: string): void {
    if (!this.keys.has(code)) this.pressed.add(code);
    this.keys.add(code);
  }

  virtualUp(code: string): void {
    this.keys.delete(code);
  }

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
    this.touchMove.x = 0; this.touchMove.y = 0; this.stickKeys.clear(); this.aimPointer = null;
  }

  dispose(): void {
    this.handlers.forEach(([t, type, fn, opt]) => t.removeEventListener(type, fn, opt));
    this.handlers = [];
  }
}
