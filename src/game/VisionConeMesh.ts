// ============================================================================
//  VisionConeMesh — géométrie dynamique construite par raycasting 2D.
//
//  • Mode "cône"  : N rayons (40) répartis dans le FOV depuis les yeux du garde,
//    stoppés par murs / meubles hauts / nuages de suie → le maillage affiché
//    est EXACTEMENT la zone de détection (contains() interpole la même polyligne).
//  • Mode "pool"  : 360°, mélange additif — flaque de lumière occultée par les murs.
// ============================================================================
import * as THREE from 'three';
import type { Box, Circle } from './types';
import { castRay, angleDiff } from './raycast2d';

export interface ConeOptions {
  rays: number;
  fov: number;
  range: number;
  pool?: boolean;
  color?: number;
  alpha?: number;
}

const VERT = /* glsl */ `
  varying vec2 vP;
  void main() {
    vP = position.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAlpha;
  uniform float uRange;
  uniform float uPool;
  uniform float uTime;
  varying vec2 vP;
  void main() {
    float r = clamp(length(vP) / uRange, 0.0, 1.0);
    float a;
    if (uPool > 0.5) {
      a = uAlpha * pow(1.0 - r, 1.7);
    } else {
      a = uAlpha * (1.0 - smoothstep(0.0, 1.0, r) * 0.72);
      a += uAlpha * 0.35 * smoothstep(0.93, 1.0, r) * (1.0 - smoothstep(0.995, 1.0, r));
    }
    gl_FragColor = vec4(uColor, a);
    #include <colorspace_fragment>
  }
`;

export class VisionConeMesh {
  readonly mesh: THREE.Mesh;
  readonly rays: number;
  readonly fov: number;
  readonly range: number;
  readonly dists: Float32Array;
  private positions: Float32Array;
  private geo: THREE.BufferGeometry;
  private mat: THREE.ShaderMaterial;
  private ox = 0;
  private oz = 0;
  private heading = 0;
  private readonly full: boolean;

  constructor(opts: ConeOptions) {
    this.rays = opts.rays;
    this.fov = opts.fov;
    this.range = opts.range;
    this.full = !!opts.pool;
    this.dists = new Float32Array(this.rays).fill(opts.range);
    this.positions = new Float32Array((this.rays + 1) * 3);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    const idx: number[] = [];
    for (let i = 1; i < this.rays; i++) idx.push(0, i, i + 1);
    if (this.full) idx.push(0, this.rays, 1);
    this.geo.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(opts.color ?? 0xfff096) },
        uAlpha: { value: opts.alpha ?? 0.22 },
        uRange: { value: opts.range },
        uPool: { value: this.full ? 1 : 0 },
        uTime: { value: 0 },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: this.full ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  setColor(c: THREE.Color): void { (this.mat.uniforms.uColor.value as THREE.Color).copy(c); }
  setAlpha(a: number): void { this.mat.uniforms.uAlpha.value = a; }

  /** Recalcule la polyligne : un raycast par rayon. */
  update(ox: number, oz: number, heading: number, boxes: Box[], circles?: Circle[], ignoreOwner?: string): void {
    this.ox = ox; this.oz = oz; this.heading = heading;
    this.mesh.position.set(ox, this.full ? 0.035 : 0.06, oz);
    const n = this.rays;
    const start = this.full ? 0 : heading - this.fov / 2;
    const span = this.full ? Math.PI * 2 : this.fov;
    const div = this.full ? n : n - 1;
    for (let i = 0; i < n; i++) {
      const a = start + (span * i) / div;
      const dx = Math.sin(a);
      const dz = Math.cos(a);
      const d = castRay(ox, oz, dx, dz, this.range, boxes, circles, ignoreOwner);
      this.dists[i] = d;
      const p = (i + 1) * 3;
      this.positions[p] = dx * d;
      this.positions[p + 1] = 0;
      this.positions[p + 2] = dz * d;
    }
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  /** Le point (x,z) est-il à l'intérieur du polygone affiché ? */
  contains(x: number, z: number): boolean {
    const dx = x - this.ox;
    const dz = z - this.oz;
    const dist = Math.hypot(dx, dz);
    if (dist > this.range) return false;
    if (dist < 0.05) return true;
    if (this.full) {
      let a = Math.atan2(dx, dz);
      if (a < 0) a += Math.PI * 2;
      const pos = (a / (Math.PI * 2)) * this.rays;
      const i0 = Math.floor(pos) % this.rays;
      const i1 = (i0 + 1) % this.rays;
      const f = pos - Math.floor(pos);
      return dist <= this.dists[i0] * (1 - f) + this.dists[i1] * f;
    }
    const rel = angleDiff(Math.atan2(dx, dz), this.heading);
    if (Math.abs(rel) > this.fov / 2) return false;
    const pos = ((rel + this.fov / 2) / this.fov) * (this.rays - 1);
    const i0 = Math.min(this.rays - 2, Math.floor(pos));
    const f = pos - i0;
    return dist <= this.dists[i0] * (1 - f) + this.dists[i0 + 1] * f;
  }

  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}
