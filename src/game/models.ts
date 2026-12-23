// ============================================================================
//  Modèles 3D procéduraux des personnages et objets de jeu.
// ============================================================================
import * as THREE from 'three';
import { makePlaidTexture } from './textures';
import type { GadgetKind } from './types';

const std = (color: number, rough = 0.85, metal = 0, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });

function add<T extends THREE.Object3D>(p: THREE.Object3D, o: T, x = 0, y = 0, z = 0): T {
  o.position.set(x, y, z);
  p.add(o);
  return o;
}
const sphere = (r: number, m: THREE.Material, seg = 14) => new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg - 4)), m);
const cylinder = (rt: number, rb: number, h: number, m: THREE.Material, seg = 12) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
const box = (w: number, h: number, d: number, m: THREE.Material) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const cone = (r: number, h: number, m: THREE.Material, seg = 10) => new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), m);

// ----------------------------------------------------------------------------
//  LA HOTTE NOIRE
// ----------------------------------------------------------------------------
export interface RimUniforms {
  uRimColor: { value: THREE.Color };
  uRimStrength: { value: number };
}

export interface HotteNoireRig {
  group: THREE.Group;
  body: THREE.Group;
  legL: THREE.Group; legR: THREE.Group;
  armL: THREE.Group; armR: THREE.Group;
  sack: THREE.Group;
  sackGifts: THREE.Mesh[];
  tongue: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  rim: RimUniforms;
}

/** Matériau « réactif à la pénombre » : liseré de Fresnel piloté par la visibilité. */
function rimify(m: THREE.MeshStandardMaterial, rim: RimUniforms): void {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = rim.uRimColor;
    shader.uniforms.uRimStrength = rim.uRimStrength;
    shader.fragmentShader =
      'uniform vec3 uRimColor;\nuniform float uRimStrength;\n' +
      shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `float fres = pow(1.0 - saturate(abs(dot(normalize(vNormal), normalize(vViewPosition)))), 2.2);
         gl_FragColor.rgb += uRimColor * fres * uRimStrength;
         #include <dithering_fragment>`,
      );
  };
  m.customProgramCacheKey = () => 'hotte-noire-rim';
}

export function createHotteNoire(): HotteNoireRig {
  const rim: RimUniforms = { uRimColor: { value: new THREE.Color(0x9b5cff) }, uRimStrength: { value: 0.6 } };
  const materials: THREE.MeshStandardMaterial[] = [];
  const mk = (color: number, rough = 0.9, metal = 0, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
    const m = std(color, rough, metal, { transparent: true, ...extra });
    rimify(m, rim);
    materials.push(m);
    return m;
  };
  const dark = mk(0x1a141c, 0.95);
  const fur = mk(0x251b1e, 1.0);
  const bone = mk(0xd9cdb4, 0.6);
  const eyeM = mk(0xffcc00, 0.4, 0, { emissive: 0xffcc00, emissiveIntensity: 2.6 });
  const tongueM = mk(0xc42a3a, 0.5);
  const rust = mk(0x8a4a22, 0.5, 0.75);
  const leather = mk(0x4a2e1a, 0.8);
  const sackM = mk(0x16120f, 1.0);

  const group = new THREE.Group();
  const body = add(group, new THREE.Group());

  add(body, cylinder(0.2, 0.28, 0.76, dark, 10), 0, 1.06, 0);
  add(body, cylinder(0.29, 0.34, 0.26, fur, 10), 0, 0.72, 0);
  add(body, sphere(0.12, dark, 10), -0.27, 1.38, 0);
  add(body, sphere(0.12, dark, 10), 0.27, 1.38, 0);

  const mkArm = (sx: number) => {
    const g = add(body, new THREE.Group(), sx * 0.29, 1.38, 0);
    add(g, cylinder(0.07, 0.05, 0.72, dark, 8), 0, -0.36, 0);
    for (let i = -1; i <= 1; i++) {
      const c = add(g, cone(0.018, 0.12, bone, 5), i * 0.03, -0.78, 0.02);
      c.rotation.x = Math.PI;
    }
    return g;
  };
  const armL = mkArm(-1);
  const armR = mkArm(1);

  const mkLeg = (sx: number) => {
    const g = add(body, new THREE.Group(), sx * 0.13, 0.7, 0);
    add(g, cylinder(0.09, 0.065, 0.62, fur, 8), 0, -0.31, 0);
    add(g, cylinder(0.06, 0.08, 0.12, dark, 8), 0, -0.66, 0.03);
    return g;
  };
  const legL = mkLeg(-1);
  const legR = mkLeg(1);

  // tête
  const head = add(body, new THREE.Group(), 0, 1.64, 0.03);
  const skull = add(head, sphere(0.19, dark, 14), 0, 0, 0);
  skull.scale.set(0.95, 1.05, 1.05);
  add(head, box(0.15, 0.1, 0.16, dark), 0, -0.05, 0.18);
  add(head, sphere(0.05, eyeM, 8), -0.08, 0.04, 0.16);
  add(head, sphere(0.05, eyeM, 8), 0.08, 0.04, 0.16);
  const brow = add(head, box(0.28, 0.025, 0.05, mk(0x0d090e)), 0, 0.1, 0.16);
  brow.rotation.z = 0.0;
  const tongue = add(head, new THREE.Group(), 0, -0.1, 0.24);
  add(tongue, box(0.05, 0.2, 0.02, tongueM), 0, -0.1, 0);
  [-1, 1].forEach((s) => {
    const ear = add(head, cone(0.04, 0.13, dark, 5), s * 0.19, 0.0, -0.02);
    ear.rotation.z = -s * 1.3;
    // cornes recourbées : tube le long d'une spline
    const pts = [
      new THREE.Vector3(s * 0.1, 0.12, 0.0),
      new THREE.Vector3(s * 0.26, 0.2, -0.02),
      new THREE.Vector3(s * 0.38, 0.38, 0.02),
      new THREE.Vector3(s * 0.3, 0.6, 0.12),
      new THREE.Vector3(s * 0.16, 0.7, 0.2),
    ];
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, 0.036, 6), bone);
    head.add(tube);
    const tip = add(head, cone(0.036, 0.1, bone, 6), s * 0.16, 0.71, 0.21);
    tip.rotation.z = s * 0.5; tip.rotation.x = 0.9;
  });

  // ceinture + grelots rouillés
  add(body, cylinder(0.295, 0.295, 0.07, leather, 14), 0, 0.86, 0);
  for (let i = 0; i < 6; i++) {
    const a = -1.1 + (i / 5) * 2.2;
    add(body, sphere(0.034, rust, 8), Math.sin(a) * 0.3, 0.8, Math.cos(a) * 0.3);
  }

  // hotte noire sur le dos
  const sack = add(body, new THREE.Group(), 0, 1.12, -0.36);
  const sk = add(sack, sphere(0.36, sackM, 14), 0, 0, 0);
  sk.scale.set(0.92, 1.2, 0.78);
  add(sack, new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.025, 6, 16), leather), 0, 0.42, 0).rotation.x = Math.PI / 2;
  const sackGifts: THREE.Mesh[] = [];
  const giftCols = [0xb3202a, 0x1f7a3a, 0xd4a935, 0x2a4fa8, 0x7a3aa8, 0xe6e6f2, 0xd8731f];
  giftCols.forEach((c, i) => {
    const g = add(sack, box(0.15, 0.13, 0.15, mk(c, 0.7)), ((i % 3) - 1) * 0.12, 0.5 + Math.floor(i / 3) * 0.04, ((i % 2) - 0.5) * 0.14);
    g.rotation.y = i * 0.7;
    g.visible = false;
    sackGifts.push(g);
  });
  // bretelles
  [-1, 1].forEach((s) => add(body, box(0.05, 0.5, 0.03, leather), s * 0.13, 1.2, 0.2).rotation.x = -0.1);

  return { group, body, legL, legR, armL, armR, sack, sackGifts, tongue, materials, rim };
}

// ----------------------------------------------------------------------------
//  HABITANTS
// ----------------------------------------------------------------------------
export interface GuardRig {
  group: THREE.Group;
  body: THREE.Group;
  legL: THREE.Group; legR: THREE.Group;
  armL: THREE.Group; armR: THREE.Group;
  head: THREE.Group;
}

export function createFather(): GuardRig {
  const group = new THREE.Group();
  const body = add(group, new THREE.Group());
  const plaid = new THREE.MeshStandardMaterial({ map: makePlaidTexture(), roughness: 0.95 });
  const skin = std(0xe0b08a, 0.8);
  add(body, cylinder(0.2, 0.32, 0.98, plaid, 14), 0, 0.86, 0);
  add(body, cylinder(0.215, 0.215, 0.06, std(0x1a1215, 0.9), 14), 0, 1.0, 0);
  add(body, box(0.07, 0.5, 0.02, std(0xf0e6d0, 0.9)), 0, 1.1, 0.2).rotation.x = -0.1;
  add(body, sphere(0.1, plaid, 10), -0.24, 1.32, 0);
  add(body, sphere(0.1, plaid, 10), 0.24, 1.32, 0);
  const head = add(body, new THREE.Group(), 0, 1.54, 0);
  add(head, sphere(0.17, skin, 14));
  add(head, sphere(0.032, std(0xd0968a, 0.8), 8), 0, -0.01, 0.17);
  add(head, box(0.13, 0.03, 0.04, std(0x5a4030, 0.9)), 0, -0.07, 0.15);
  add(head, sphere(0.018, std(0x111111), 6), -0.06, 0.04, 0.16);
  add(head, sphere(0.018, std(0x111111), 6), 0.06, 0.04, 0.16);
  const cap = add(head, new THREE.Group(), 0, 0.1, 0);
  cap.rotation.x = -0.55;
  add(cap, cone(0.18, 0.52, std(0x2a4a8a, 0.9), 12), 0, 0.26, 0);
  add(cap, sphere(0.055, std(0xf4f0e8, 0.95), 8), 0, 0.53, 0);
  add(cap, new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 6, 16), std(0xf4f0e8, 0.95)), 0, 0.02, 0).rotation.x = Math.PI / 2;

  const armL = add(body, new THREE.Group(), -0.28, 1.3, 0);
  add(armL, cylinder(0.065, 0.055, 0.6, plaid, 8), 0, -0.3, 0);
  const armR = add(body, new THREE.Group(), 0.28, 1.3, 0);
  add(armR, cylinder(0.065, 0.055, 0.5, plaid, 8), 0, -0.25, 0);
  armR.rotation.x = -1.3;
  // lampe torche
  const torch = add(armR, new THREE.Group(), 0, -0.55, 0);
  add(torch, cylinder(0.04, 0.04, 0.26, std(0x3a3f48, 0.4, 0.7), 8));
  const lens = add(torch, cylinder(0.06, 0.045, 0.08, std(0xffffff, 0.2, 0, { emissive: 0xfff6d8, emissiveIntensity: 3 }), 10), 0, -0.15, 0);
  lens.name = 'lens';

  const mkLeg = (sx: number) => {
    const g = add(body, new THREE.Group(), sx * 0.1, 0.42, 0);
    add(g, cylinder(0.07, 0.065, 0.4, std(0x3a4a7a, 0.9), 8), 0, -0.2, 0);
    add(g, box(0.11, 0.07, 0.2, std(0x5a3a22, 0.9)), 0, -0.42, 0.04);
    return g;
  };
  return { group, body, legL: mkLeg(-1), legR: mkLeg(1), armL, armR, head };
}

export function createChild(): GuardRig {
  const group = new THREE.Group();
  const body = add(group, new THREE.Group());
  body.scale.setScalar(0.74);
  const pj = std(0x3a62b8, 0.9);
  add(body, new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.5, 6, 12), pj), 0, 0.85, 0);
  const star = std(0xffe08a, 0.6, 0, { emissive: 0x6a5a20, emissiveIntensity: 0.6 });
  for (let i = 0; i < 5; i++) add(body, sphere(0.025, star, 5), Math.sin(i * 1.7) * 0.15, 0.7 + (i % 3) * 0.14, 0.19);
  const head = add(body, new THREE.Group(), 0, 1.5, 0);
  add(head, sphere(0.2, std(0xf0c4a0, 0.8), 14));
  const hair = add(head, sphere(0.21, std(0x6a4020, 0.95), 12), 0, 0.04, -0.03);
  hair.scale.set(1, 0.8, 1);
  add(head, sphere(0.022, std(0x111111), 6), -0.07, 0.0, 0.19);
  add(head, sphere(0.022, std(0x111111), 6), 0.07, 0.0, 0.19);
  const armL = add(body, new THREE.Group(), -0.24, 1.15, 0);
  add(armL, cylinder(0.06, 0.05, 0.5, pj, 8), 0, -0.25, 0);
  const armR = add(body, new THREE.Group(), 0.24, 1.15, 0);
  add(armR, cylinder(0.06, 0.05, 0.45, pj, 8), 0, -0.22, 0);
  armR.rotation.x = -0.9;
  // ours en peluche
  const bear = add(armR, new THREE.Group(), 0, -0.5, 0.05);
  const fur = std(0xa9733f, 1);
  add(bear, sphere(0.1, fur, 8), 0, 0, 0);
  add(bear, sphere(0.07, fur, 8), 0, 0.12, 0.02);
  add(bear, sphere(0.03, fur, 6), -0.05, 0.18, 0.02);
  add(bear, sphere(0.03, fur, 6), 0.05, 0.18, 0.02);
  const mkLeg = (sx: number) => {
    const g = add(body, new THREE.Group(), sx * 0.1, 0.5, 0);
    add(g, cylinder(0.07, 0.065, 0.45, pj, 8), 0, -0.22, 0);
    add(g, box(0.1, 0.06, 0.16, std(0xf0f0f0, 0.9)), 0, -0.46, 0.03);
    return g;
  };
  return { group, body, legL: mkLeg(-1), legR: mkLeg(1), armL, armR, head };
}

export interface DogRig {
  group: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  legs: THREE.Mesh[];
  tail: THREE.Mesh;
  eyes: THREE.Mesh[];
}

export function createDog(): DogRig {
  const group = new THREE.Group();
  const body = add(group, new THREE.Group());
  const fawn = std(0xb98a56, 0.95);
  const white = std(0xece4d6, 0.95);
  const dk = std(0x2a1d16, 0.9);
  add(body, sphere(0.5, fawn, 14), 0, 0.3, 0).scale.set(0.55, 0.5, 0.9);
  add(body, sphere(0.22, white, 10), 0, 0.25, 0.38).scale.set(1, 1, 0.8);
  const head = add(body, new THREE.Group(), 0, 0.42, 0.55);
  add(head, sphere(0.24, fawn, 14)).scale.set(1.1, 0.95, 1);
  add(head, box(0.22, 0.13, 0.14, dk), 0, -0.07, 0.2);
  add(head, sphere(0.045, std(0x050505, 0.4), 8), 0, -0.01, 0.28);
  add(head, sphere(0.08, white, 8), -0.11, -0.12, 0.17);
  add(head, sphere(0.08, white, 8), 0.11, -0.12, 0.17);
  add(head, box(0.3, 0.03, 0.06, dk), 0, 0.1, 0.18);
  const eyes: THREE.Mesh[] = [];
  [-1, 1].forEach((s) => {
    const e = add(head, sphere(0.035, std(0x050505, 0.3), 8), s * 0.09, 0.05, 0.2);
    eyes.push(e);
    const ear = add(head, sphere(0.09, dk, 8), s * 0.19, 0.12, -0.04);
    ear.scale.set(0.5, 1, 0.9);
    ear.rotation.z = -s * 0.4;
  });
  add(body, new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 6, 14), std(0xb3202a, 0.6)), 0, 0.4, 0.42).rotation.y = Math.PI / 2;
  const legs: THREE.Mesh[] = [];
  [[-0.2, 0.32], [0.2, 0.32], [-0.2, -0.3], [0.2, -0.3]].forEach(([x, z]) => {
    const l = add(body, cylinder(0.07, 0.07, 0.3, fawn, 8), x, 0.15, z);
    legs.push(l);
  });
  const tail = add(body, cone(0.04, 0.2, fawn, 6), 0, 0.42, -0.5);
  tail.rotation.x = -1.0;
  return { group, body, head, legs, tail, eyes };
}

// ----------------------------------------------------------------------------
//  OBJETS
// ----------------------------------------------------------------------------
export function createGiftBox(color: number): THREE.Group {
  const g = new THREE.Group();
  const paper = std(color, 0.55);
  const ribbon = std(0xf0d070, 0.35, 0.6, { emissive: 0x6a5010, emissiveIntensity: 0.4 });
  add(g, box(0.4, 0.3, 0.4, paper), 0, 0.15, 0);
  add(g, box(0.42, 0.31, 0.07, ribbon), 0, 0.15, 0);
  add(g, box(0.07, 0.31, 0.42, ribbon), 0, 0.15, 0);
  add(g, sphere(0.06, ribbon, 8), -0.05, 0.34, 0).scale.set(1, 0.7, 0.7);
  add(g, sphere(0.06, ribbon, 8), 0.05, 0.34, 0).scale.set(1, 0.7, 0.7);
  return g;
}

export interface CoalRig {
  group: THREE.Group;
  glow: THREE.MeshStandardMaterial;
}
export function createCoalBlock(): CoalRig {
  const g = new THREE.Group();
  const rock = std(0x0c0c0f, 1.0);
  const glow = new THREE.MeshStandardMaterial({ color: 0x2a0d06, roughness: 0.6, emissive: 0xff4a10, emissiveIntensity: 1.2 });
  const a = add(g, new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), rock), 0, 0.2, 0);
  a.scale.set(1.1, 0.9, 1);
  add(g, new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 0), rock), 0.17, 0.12, 0.1);
  add(g, new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 0), glow), -0.05, 0.3, 0.12);
  add(g, new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 0), glow), 0.1, 0.22, -0.14);
  return { group: g, glow };
}

export interface SnackRig {
  group: THREE.Group;
  cookies: THREE.Mesh[];
  cookieMat: THREE.MeshStandardMaterial;
  milkMat: THREE.MeshStandardMaterial;
}
export function createSnack(): SnackRig {
  const g = new THREE.Group();
  add(g, cylinder(0.17, 0.14, 0.025, std(0xf4f1ea, 0.4), 16), 0, 0.0125, 0);
  const cookieMat = std(0xb9763a, 0.9);
  const cookies: THREE.Mesh[] = [];
  [[-0.05, 0.04], [0.05, 0.05], [0.0, -0.06]].forEach(([x, z]) => cookies.push(add(g, cylinder(0.055, 0.055, 0.025, cookieMat, 10), x, 0.04, z)));
  add(g, cylinder(0.05, 0.045, 0.13, std(0xdde8f4, 0.1, 0, { transparent: true, opacity: 0.55 }), 12), 0.28, 0.065, 0.05);
  const milkMat = std(0xffffff, 0.6, 0, { emissive: 0x555555, emissiveIntensity: 0.4 });
  add(g, cylinder(0.042, 0.04, 0.1, milkMat, 12), 0.28, 0.055, 0.05);
  return { group: g, cookies, cookieMat, milkMat };
}

export function createGadgetMesh(kind: GadgetKind): THREE.Object3D {
  if (kind === 'coal') return new THREE.Mesh(new THREE.IcosahedronGeometry(0.09, 0), std(0x0c0c0f, 1.0, 0, { emissive: 0x3a1004, emissiveIntensity: 0.8 }));
  if (kind === 'soot') return new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), std(0x1a1a22, 0.6, 0.2, { emissive: 0x222233, emissiveIntensity: 0.5 }));
  const g = new THREE.Group();
  const m = std(0xefe6c8, 0.7, 0, { emissive: 0x9a8a60, emissiveIntensity: 0.5 });
  const shaft = add(g, cylinder(0.025, 0.025, 0.22, m, 8));
  shaft.rotation.z = Math.PI / 2;
  [[-0.11, 0.025], [-0.11, -0.025], [0.11, 0.025], [0.11, -0.025]].forEach(([x, z]) => add(g, sphere(0.04, m, 8), x, 0, z));
  return g;
}
