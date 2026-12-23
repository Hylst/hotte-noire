import { createLevels } from '../src/game/levels';
import { buildInstances, mergeWalls, isWallChar } from '../src/game/geometry';
import { PathfindingGrid } from '../src/game/PathfindingGrid';
import { distToBox } from '../src/game/raycast2d';

const levels = createLevels();
for (const def of levels) {
  console.log('\n=== ' + def.name + ' ===');
  const rows = def.grid;
  const W = rows[0].length;
  rows.forEach((r, i) => { if (r.length !== W) console.log('ROW LENGTH MISMATCH', i); });
  const inst = buildInstances(def.furniture);
  // overlay
  const canvas = rows.map((r) => r.split(''));
  for (const f of inst) {
    if (f.def.type === 'rug' || f.def.type === 'dogbed') continue;
    for (let z = Math.floor(f.box.minZ + 0.01); z < f.box.maxZ; z++) for (let x = Math.floor(f.box.minX + 0.01); x < f.box.maxX; x++) canvas[z][x] = f.def.type[0].toUpperCase();
  }
  for (const g of def.gifts) canvas[Math.floor(g.z)][Math.floor(g.x)] = '*';
  for (const s of def.switches) canvas[Math.floor(s.z)][Math.floor(s.x)] = 's';
  for (const e of def.enemies) canvas[Math.floor(e.z)][Math.floor(e.x)] = e.kind === 'dog' ? 'D' : e.kind === 'father' ? 'P' : 'K';
  canvas[Math.floor(def.spawn.z)][Math.floor(def.spawn.x)] = '@';
  console.log(canvas.map((r) => r.join('')).join('\n'));

  const walls = mergeWalls(rows);
  const solids = inst.filter((f) => f.solid).map((f) => f.box);
  const nav = PathfindingGrid.build(rows, walls, solids);
  // overlaps
  for (let a = 0; a < inst.length; a++) for (let b = a + 1; b < inst.length; b++) {
    const A = inst[a], B = inst[b];
    if (!A.solid || !B.solid) continue;
    if (A.box.minX < B.box.maxX && A.box.maxX > B.box.minX && A.box.minZ < B.box.maxZ && A.box.maxZ > B.box.minZ) console.log('OVERLAP', A.id, B.id);
  }
  for (const f of inst) {
    for (const w of walls) if (f.solid && f.box.minX < w.maxX - 0.01 && f.box.maxX > w.minX + 0.01 && f.box.minZ < w.maxZ - 0.01 && f.box.maxZ > w.minZ + 0.01) console.log('FURN IN WALL', f.id);
  }
  const check = (name: string, x: number, z: number, needFree = true) => {
    const ch = rows[Math.floor(z)][Math.floor(x)];
    if (isWallChar(ch) || ch === '_') { console.log('IN WALL/VOID', name, x, z); return; }
    if (needFree && !nav.isFreeAt(x, z)) console.log('blocked nav cell (will snap):', name, x, z);
    const p = nav.findPath(def.spawn.x, def.spawn.z, x, z);
    if (!p) console.log('UNREACHABLE', name, x, z);
  };
  def.gifts.forEach((g, i) => check('gift' + i, g.x, g.z, false));
  check('snack', def.snack.x, def.snack.z, false);
  def.switches.forEach((s, i) => check('switch' + i, s.x, s.z));
  def.plugs.forEach((s, i) => check('plug' + i, s.x, s.z));
  def.enemies.forEach((e, i) => {
    check('enemy' + i, e.x, e.z);
    e.route?.forEach((r, k) => check(`route${i}.${k}`, r[0], r[1]));
    e.spots?.forEach((r, k) => check(`spot${i}.${k}`, r.x, r.z));
  });
  const fp = inst.find((f) => f.def.exit)!;
  const p = nav.findPath(def.spawn.x, def.spawn.z, fp.def.x + (fp.def.face === 'e' ? 1.2 : fp.def.face === 'w' ? -1.2 : 0), fp.def.z + (fp.def.face === 'n' ? -1.2 : fp.def.face === 's' ? 1.2 : 0));
  if (!p) console.log('EXIT UNREACHABLE');
  // player clearance for switches
  def.switches.forEach((s, i) => { for (const f of inst) if (f.solid && distToBox(s.x, s.z, f.box) < 0.3) console.log('switch near furniture', i, f.id); });
  // dog distance to gifts
  def.enemies.filter((e) => e.kind === 'dog').forEach((d, di) => def.gifts.forEach((g, gi) => { const dd = Math.hypot(d.x - g.x, d.z - g.z); if (dd < 3.5) console.log(`dog${di} ring covers gift${gi} (${dd.toFixed(2)})`); }));
  // path length stat
  let maxLen = 0;
  const pe = nav.findPath(def.gifts[0].x, def.gifts[0].z, fp.def.x + 1.2, fp.def.z);
  if (pe) { let l = 0, px = def.gifts[0].x, pz = def.gifts[0].z; for (const q of pe) { l += Math.hypot(q.x - px, q.z - pz); px = q.x; pz = q.z; } maxLen = l; }
  console.log('gift0->exit path length ~', maxLen.toFixed(1));
  // timing
  const t0 = performance.now();
  for (let i = 0; i < 50; i++) nav.findPath(def.spawn.x, def.spawn.z, def.gifts[def.gifts.length - 1].x, def.gifts[def.gifts.length - 1].z);
  console.log('A* avg ms', ((performance.now() - t0) / 50).toFixed(3));
}
