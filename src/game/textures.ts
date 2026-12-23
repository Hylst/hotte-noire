// ============================================================================
//  Textures 100 % procédurales (Canvas 2D) — aucun fichier externe.
// ============================================================================
import * as THREE from 'three';
import { isWallChar } from './geometry';

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shade(hex: number, f: number): string {
  const r = Math.max(0, Math.min(255, Math.round(((hex >> 16) & 255) * f)));
  const g = Math.max(0, Math.min(255, Math.round(((hex >> 8) & 255) * f)));
  const b = Math.max(0, Math.min(255, Math.round((hex & 255) * f)));
  return `rgb(${r},${g},${b})`;
}

function finish(tex: THREE.CanvasTexture, aniso = 8): THREE.CanvasTexture {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

/** Peint tout le sol de la maison sur un seul canevas (64 px par mètre). */
export function makeFloorTexture(grid: string[], ppm = 64): THREE.CanvasTexture {
  const cols = grid[0].length;
  const rows = grid.length;
  const cv = document.createElement('canvas');
  cv.width = cols * ppm;
  cv.height = rows * ppm;
  const ctx = cv.getContext('2d')!;
  const rand = rng(1337);

  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const ch = grid[j][i];
      const x = i * ppm;
      const y = j * ppm;
      if (isWallChar(ch)) { ctx.fillStyle = '#1d2030'; ctx.fillRect(x, y, ppm, ppm); continue; }
      if (ch === '_') {
        ctx.fillStyle = '#34425f';
        ctx.fillRect(x, y, ppm, ppm);
        for (let k = 0; k < 14; k++) {
          ctx.fillStyle = `rgba(255,255,255,${0.05 + rand() * 0.15})`;
          ctx.fillRect(x + rand() * ppm, y + rand() * ppm, 2, 2);
        }
        continue;
      }
      if (ch === 'c') {
        // tapis de velours rouge à motifs losanges dorés
        ctx.fillStyle = shade(0x6a1c2a, 0.92 + rand() * 0.16);
        ctx.fillRect(x, y, ppm, ppm);
        ctx.strokeStyle = 'rgba(214,170,70,0.22)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x + ppm / 2, y + 6); ctx.lineTo(x + ppm - 6, y + ppm / 2);
        ctx.lineTo(x + ppm / 2, y + ppm - 6); ctx.lineTo(x + 6, y + ppm / 2); ctx.closePath();
        ctx.stroke();
        for (let k = 0; k < 40; k++) {
          ctx.fillStyle = `rgba(0,0,0,${rand() * 0.18})`;
          ctx.fillRect(x + rand() * ppm, y + rand() * ppm, 2, 2);
        }
      } else if (ch === 't') {
        // carrelage damier 0.5 m
        const h = ppm / 2;
        for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
          const dark = (i * 2 + a + j * 2 + b) % 2 === 0;
          ctx.fillStyle = dark ? '#8d99ae' : '#c5cddb';
          ctx.fillRect(x + a * h, y + b * h, h, h);
          ctx.strokeStyle = '#4b5569';
          ctx.lineWidth = 2;
          ctx.strokeRect(x + a * h + 1, y + b * h + 1, h - 2, h - 2);
        }
      } else if (ch === 'p') {
        // parquet sombre, lattes de 0.2 m
        const plank = ppm * 0.2;
        ctx.fillStyle = '#4f321d'; ctx.fillRect(x, y, ppm, ppm);
        for (let r = 0; r * plank < ppm; r++) {
          const off = ((j * 7 + r * 3 + i) % 4) * (ppm / 4);
          ctx.fillStyle = shade(0x6b4429, 0.85 + rand() * 0.3);
          ctx.fillRect(x, y + r * plank + 1, ppm, plank - 2);
          ctx.fillStyle = 'rgba(0,0,0,0.5)';
          ctx.fillRect(x + off, y + r * plank, 2, plank);
        }
      } else if (ch === 'g') {
        // parquet GRINÇANT : lattes claires, espacées, jointures sombres bien visibles
        ctx.fillStyle = '#120c06'; ctx.fillRect(x, y, ppm, ppm);
        const plank = ppm * 0.33;
        for (let r = 0; r * plank < ppm; r++) {
          const py = y + r * plank + 3;
          ctx.fillStyle = shade(0xd2b27a, 0.9 + rand() * 0.22);
          ctx.fillRect(x + 2, py, ppm - 4, plank - 6);
          ctx.fillStyle = 'rgba(80,50,20,0.35)';
          ctx.fillRect(x + 2, py + (plank - 6) / 2, ppm - 4, 1);
          ctx.fillStyle = 'rgba(40,25,10,0.8)';
          ctx.beginPath(); ctx.arc(x + 8, py + (plank - 6) / 2, 1.6, 0, 7); ctx.fill();
          ctx.beginPath(); ctx.arc(x + ppm - 8, py + (plank - 6) / 2, 1.6, 0, 7); ctx.fill();
        }
      }
    }
  }
  return finish(new THREE.CanvasTexture(cv), 8);
}

/** Tartan rouge / noir (robe de chambre du père). */
export function makePlaidTexture(): THREE.CanvasTexture {
  const s = 128;
  const cv = document.createElement('canvas');
  cv.width = s; cv.height = s;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#8c1c24'; c.fillRect(0, 0, s, s);
  c.fillStyle = 'rgba(15,10,12,0.8)';
  for (let k = 0; k < 4; k++) { c.fillRect(k * 32 + 8, 0, 12, s); c.fillRect(0, k * 32 + 8, s, 12); }
  c.fillStyle = 'rgba(240,220,170,0.55)';
  for (let k = 0; k < 4; k++) { c.fillRect(k * 32 + 26, 0, 2, s); c.fillRect(0, k * 32 + 26, s, 2); }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 1);
  return finish(t, 4);
}

/** Halo radial blanc (sprites, particules). */
export function makeGlowTexture(): THREE.CanvasTexture {
  const s = 128;
  const cv = document.createElement('canvas');
  cv.width = s; cv.height = s;
  const c = cv.getContext('2d')!;
  const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, s, s);
  return finish(new THREE.CanvasTexture(cv), 1);
}

/** Bouffée de fumée noire (nuage de suie). */
export function makeSmokeTexture(): THREE.CanvasTexture {
  const s = 128;
  const cv = document.createElement('canvas');
  cv.width = s; cv.height = s;
  const c = cv.getContext('2d')!;
  const rand = rng(99);
  for (let k = 0; k < 18; k++) {
    const x = s / 2 + (rand() - 0.5) * 40;
    const y = s / 2 + (rand() - 0.5) * 40;
    const r = 18 + rand() * 26;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(12,10,14,0.55)');
    g.addColorStop(1, 'rgba(12,10,14,0)');
    c.fillStyle = g; c.fillRect(0, 0, s, s);
  }
  return finish(new THREE.CanvasTexture(cv), 1);
}

/** Lettre flottante (Zzz). */
export function makeLetterTexture(txt: string, color = '#cfe0ff'): THREE.CanvasTexture {
  const s = 96;
  const cv = document.createElement('canvas');
  cv.width = s; cv.height = s;
  const c = cv.getContext('2d')!;
  c.font = 'italic 700 72px Georgia, serif';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.shadowColor = 'rgba(120,160,255,0.9)'; c.shadowBlur = 10;
  c.fillStyle = color;
  c.fillText(txt, s / 2, s / 2 + 4);
  return finish(new THREE.CanvasTexture(cv), 1);
}
