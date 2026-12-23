// ============================================================================
//  Les 3 maisons — matrices 2D (1 cellule = 1 mètre) + placement des objets.
//  Légende : '#' mur · 'W' mur à fenêtre · '_' extérieur
//            'c' tapis · 't' carrelage · 'p' parquet · 'g' parquet grinçant
// ============================================================================
import type { EnemyDef, FurnitureDef, LevelDef, RoomDef } from './types';

/** Peintre de matrice : pose des pièces (murs auto-générés), sols, portes, fenêtres. */
class Painter {
  private cells: string[][];
  private rooms: Array<{ x0: number; z0: number; x1: number; z1: number; f: string }> = [];
  private ops: Array<() => void> = [];
  constructor(w: number, h: number) {
    this.cells = Array.from({ length: h }, () => Array.from({ length: w }, () => '_'));
  }
  room(x0: number, z0: number, x1: number, z1: number, f: string): this {
    this.rooms.push({ x0, z0, x1, z1, f });
    return this;
  }
  /** Repeint un rectangle de sol (tapis, portes ouvertes…). */
  paint(x0: number, z0: number, x1: number, z1: number, f: string): this {
    this.ops.push(() => {
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.cells[z][x] = f;
    });
    return this;
  }
  windows(list: Array<[number, number]>): this {
    this.ops.push(() => {
      for (const [x, z] of list) if (this.cells[z][x] === '#') this.cells[z][x] = 'W';
    });
    return this;
  }
  finish(): string[] {
    for (const r of this.rooms) {
      for (let z = r.z0 - 1; z <= r.z1 + 1; z++)
        for (let x = r.x0 - 1; x <= r.x1 + 1; x++)
          if (this.cells[z][x] === '_') this.cells[z][x] = '#';
    }
    for (const r of this.rooms) {
      for (let z = r.z0; z <= r.z1; z++) for (let x = r.x0; x <= r.x1; x++) this.cells[z][x] = r.f;
    }
    this.ops.forEach((op) => op());
    return this.cells.map((row) => row.join(''));
  }
}

const GIFT = { red: 0xb3202a, green: 0x1f7a3a, gold: 0xd4a935, blue: 0x2a4fa8, purple: 0x7a3aa8, white: 0xe6e6f2, orange: 0xd8731f };

/** Complète un niveau : lampadaires et coussins des chiens deviennent des meubles (collision + A*). */
function finalize(def: LevelDef): LevelDef {
  def.lights.forEach((l, i) => {
    if (l.kind === 'lamp') def.furniture.push({ id: `lamp-${i}`, type: 'lamp', x: l.x, z: l.z, w: 0.45, d: 0.45 });
  });
  def.enemies.forEach((e, i) => {
    if (e.kind === 'dog') def.furniture.push({ id: `dogbed-${i}`, type: 'dogbed', x: e.x, z: e.z, w: 1.3, d: 1.0 });
  });
  return def;
}

const room = (id: string, name: string, x0: number, z0: number, x1: number, z1: number): RoomDef => ({ id, name, x0, z0, x1, z1 });

// ============================================================================
//  ACTE 1 — Le Chalet du Bûcheron
// ============================================================================
function level1(): LevelDef {
  const grid = new Painter(26, 16)
    .room(3, 3, 13, 12, 'p')
    .room(15, 3, 22, 12, 't')
    .paint(5, 4, 12, 9, 'c')
    .paint(14, 6, 14, 9, 'p')
    .windows([[6, 2], [10, 2], [18, 2], [21, 2], [6, 13], [10, 13], [19, 13], [2, 4], [2, 11], [23, 6], [23, 9]])
    .finish();

  const furniture: FurnitureDef[] = [
    { id: 'fp-main', type: 'fireplace', x: 3.5, z: 7.5, w: 1.0, d: 2.2, face: 'e', exit: true },
    { id: 'tree1', type: 'tree', x: 10.5, z: 5.0, w: 1.8, d: 1.8 },
    { id: 'sofa1', type: 'sofa', x: 8.0, z: 10.6, w: 3.0, d: 1.1, face: 'n' },
    { type: 'coffeetable', x: 8.0, z: 8.3, w: 1.6, d: 0.9 },
    { type: 'rug', x: 8.5, z: 8.0, w: 4.6, d: 3.4, color: 0x7a1f2e },
    { type: 'armchair', x: 12.2, z: 8.8, w: 1.1, d: 1.1, face: 'w' },
    { type: 'bookshelf', x: 5.5, z: 12.6, w: 2.2, d: 0.7, face: 'n' },
    { type: 'counter', x: 18.0, z: 3.5, w: 4.0, d: 1.0, face: 's' },
    { type: 'fridge', x: 21.5, z: 3.6, w: 1.2, d: 1.2, face: 's' },
    { id: 'table1', type: 'table', x: 18.5, z: 8.0, w: 2.6, d: 1.5, face: 's' },
    { type: 'plant', x: 22.2, z: 11.7, w: 0.5, d: 0.5 },
    { type: 'chest', x: 15.9, z: 11.6, w: 1.0, d: 0.7 },
  ];

  return finalize({
    id: 1,
    name: 'Acte I — Le Chalet du Bûcheron',
    subtitle: 'Un salon chaleureux, une cuisine ouverte, un père qui veille.',
    intro: 'Éteignez les lampes (E), cachez-vous sous la table (C) et volez les 3 cadeaux du sapin.',
    grid,
    rooms: [
      room('salon', 'Salon', 3, 3, 13, 12),
      room('kitchen', 'Cuisine', 15, 3, 22, 12),
    ],
    furniture,
    lights: [
      { room: 'salon', kind: 'lamp', x: 5.2, z: 4.3 },
      { room: 'salon', kind: 'lamp', x: 12.6, z: 11.6 },
      { room: 'kitchen', kind: 'ceiling', x: 18.5, z: 5.8 },
      { room: 'kitchen', kind: 'lamp', x: 21.7, z: 9.6 },
    ],
    switches: [
      { room: 'salon', x: 13.5, z: 4.5, wall: 'e' },
      { room: 'kitchen', x: 15.5, z: 10.5, wall: 'w' },
    ],
    plugs: [{ tree: 'tree1', x: 11.8, z: 3.5, wall: 'n' }],
    gifts: [
      { x: 9.3, z: 6.5, tree: 'tree1', color: GIFT.red },
      { x: 10.6, z: 6.8, tree: 'tree1', color: GIFT.green },
      { x: 11.8, z: 6.4, tree: 'tree1', color: GIFT.gold },
    ],
    snack: { x: 18.5, z: 8.0 },
    enemies: [
      {
        kind: 'father', x: 7.0, z: 6.0, speed: 1.7,
        route: [
          [6.5, 5.8, 2.0], [11.5, 8.0, 1.5], [14.5, 7.5, 0.4], [17.0, 10.5, 2.0],
          [20.5, 6.0, 2.0], [17.0, 5.4, 1.5], [14.5, 7.5, 0.4], [7.5, 6.8, 1.2],
        ],
      },
    ],
    debris: [],
    spawn: { x: 5.2, z: 7.5 },
    gadgets: { coal: 4, soot: 2, nonos: 0 },
  });
}

// ============================================================================
//  ACTE 2 — La Demeure Bourgeoise
// ============================================================================
function level2(): LevelDef {
  const grid = new Painter(34, 25)
    .room(3, 3, 12, 10, 'p')
    .room(14, 3, 22, 10, 't')
    .room(24, 3, 30, 10, 'p')
    .room(3, 12, 30, 13, 'g')
    .room(3, 15, 12, 21, 'c')
    .room(14, 15, 22, 21, 'p')
    .paint(5, 5, 11, 9, 'c')
    .paint(25, 4, 29, 9, 'c')
    .paint(13, 6, 13, 7, 'p')
    .paint(23, 5, 23, 6, 'p')
    .paint(7, 11, 8, 11, 'g').paint(17, 11, 18, 11, 'g').paint(27, 11, 28, 11, 'g')
    .paint(7, 14, 8, 14, 'g').paint(17, 14, 18, 14, 'g')
    .paint(13, 18, 13, 19, 'p')
    .windows([
      [5, 2], [9, 2], [17, 2], [20, 2], [26, 2], [29, 2],
      [2, 4], [2, 9], [2, 17], [2, 20], [31, 4], [31, 9],
      [6, 22], [10, 22], [17, 22], [20, 22], [23, 17], [23, 20],
    ])
    .finish();

  const furniture: FurnitureDef[] = [
    // Salon
    { id: 'fp-main', type: 'fireplace', x: 3.5, z: 7.0, w: 1.0, d: 2.2, face: 'e', exit: true },
    { id: 'sofa2', type: 'sofa', x: 8.5, z: 4.7, w: 3.0, d: 1.1, face: 's' },
    { type: 'armchair', x: 11.4, z: 7.8, w: 1.1, d: 1.1, face: 'w' },
    { type: 'coffeetable', x: 8.5, z: 7.4, w: 1.6, d: 0.9 },
    { type: 'rug', x: 8.5, z: 7.4, w: 4.2, d: 3.0, color: 0x6a1d2c },
    { type: 'bookshelf', x: 5.5, z: 3.65, w: 2.2, d: 0.7, face: 's' },
    { type: 'plant', x: 12.3, z: 10.3, w: 0.5, d: 0.5 },
    // Cuisine
    { type: 'counter', x: 17.5, z: 3.5, w: 4.0, d: 1.0, face: 's' },
    { type: 'fridge', x: 21.4, z: 3.6, w: 1.2, d: 1.2, face: 's' },
    { id: 'table2', type: 'table', x: 18.5, z: 7.3, w: 3.0, d: 1.6, face: 's' },
    { type: 'plant', x: 21.7, z: 9.9, w: 0.5, d: 0.5 },
    // Bibliothèque (sapin + chien)
    { id: 'fp-2', type: 'fireplace', x: 30.5, z: 7.0, w: 1.0, d: 2.2, face: 'w' },
    { id: 'tree1', type: 'tree', x: 26.2, z: 4.9, w: 1.8, d: 1.8 },
    { type: 'bookshelf', x: 29.4, z: 3.65, w: 1.8, d: 0.7, face: 's' },
    { type: 'armchair', x: 24.9, z: 9.2, w: 1.1, d: 1.1, face: 'e' },
    // Chambre d'enfant
    { id: 'bed-kid', type: 'bed', x: 4.1, z: 17.6, w: 2.1, d: 1.1, face: 'e' },
    { type: 'wardrobe', x: 11.0, z: 15.5, w: 2.0, d: 0.8, face: 's' },
    { type: 'rug', x: 8.0, z: 18.7, w: 4.0, d: 3.0, color: 0x2a4a7a },
    { type: 'chest', x: 9.5, z: 20.5, w: 1.2, d: 0.7 },
    // Chambre des parents
    { id: 'bed-par', type: 'bed', x: 18.5, z: 20.6, w: 2.0, d: 2.1, face: 'n' },
    { type: 'wardrobe', x: 21.6, z: 15.5, w: 1.8, d: 0.8, face: 's' },
    { type: 'dresser', x: 15.2, z: 20.9, w: 1.4, d: 0.7, face: 'n' },
    { type: 'armchair', x: 21.7, z: 19.3, w: 1.1, d: 1.1, face: 'w' },
    { type: 'rug', x: 18.5, z: 18.0, w: 3.5, d: 2.5, color: 0x4a2a5a },
  ];

  const enemies: EnemyDef[] = [
    {
      kind: 'father', x: 6.0, z: 6.5, speed: 2.0,
      route: [
        [6.0, 6.5, 2.0], [7.5, 10.2, 0.8], [7.5, 12.8, 0.4], [17.5, 12.8, 0.4],
        [17.5, 17.0, 2.5], [15.5, 18.5, 1.5], [17.5, 12.8, 0.3], [17.8, 9.8, 1.0],
        [20.8, 5.2, 2.0], [23.5, 5.5, 0.4], [27.0, 8.0, 2.5], [23.5, 5.8, 0.3],
        [16.0, 5.8, 1.0], [13.5, 6.5, 0.4], [10.0, 6.0, 1.5],
      ],
    },
    {
      kind: 'child', x: 9.5, z: 12.8, speed: 3.2,
      spots: [
        { x: 9.5, z: 12.8, kind: 'hide' }, { x: 24.8, z: 7.0, kind: 'peek' },
        { x: 20.0, z: 13.2, kind: 'hide' }, { x: 24.8, z: 4.9, kind: 'peek' },
        { x: 28.5, z: 12.8, kind: 'hide' },
      ],
    },
    { kind: 'dog', x: 28.6, z: 8.2 },
  ];

  return finalize({
    id: 2,
    name: 'Acte II — La Demeure Bourgeoise',
    subtitle: 'Cinq pièces, des couloirs qui craquent, un chien devant la cheminée.',
    intro: 'Le parquet grince : accroupissez-vous (C). Le Nonos endormira le chien près du sapin.',
    grid,
    rooms: [
      room('salon', 'Salon', 3, 3, 12, 10),
      room('kitchen', 'Cuisine', 14, 3, 22, 10),
      room('library', 'Bibliothèque', 24, 3, 30, 10),
      room('corridor', 'Couloir', 3, 12, 30, 13),
      room('kids', "Chambre d'enfant", 3, 15, 12, 21),
      room('parents', 'Chambre des parents', 14, 15, 22, 21),
    ],
    furniture,
    lights: [
      { room: 'salon', kind: 'lamp', x: 4.3, z: 9.7 },
      { room: 'salon', kind: 'lamp', x: 12.2, z: 3.7 },
      { room: 'kitchen', kind: 'ceiling', x: 18.5, z: 5.0 },
      { room: 'kitchen', kind: 'lamp', x: 21.5, z: 7.0 },
      { room: 'library', kind: 'lamp', x: 29.6, z: 9.9 },
      { room: 'library', kind: 'lamp', x: 24.5, z: 3.7 },
      { room: 'corridor', kind: 'sconce', x: 11.5, z: 12.5, wall: 'n' },
      { room: 'corridor', kind: 'sconce', x: 22.5, z: 12.5, wall: 'n' },
      { room: 'kids', kind: 'lamp', x: 4.4, z: 20.4 },
      { room: 'parents', kind: 'lamp', x: 16.2, z: 18.2 },
    ],
    switches: [
      { room: 'salon', x: 12.5, z: 9.5, wall: 'e' },
      { room: 'kitchen', x: 14.5, z: 9.5, wall: 'w' },
      { room: 'library', x: 26.5, z: 10.5, wall: 's' },
      { room: 'corridor', x: 3.5, z: 13.5, wall: 'w' },
      { room: 'kids', x: 12.5, z: 16.5, wall: 'e' },
      { room: 'parents', x: 14.5, z: 16.5, wall: 'w' },
    ],
    plugs: [{ tree: 'tree1', x: 27.7, z: 3.5, wall: 'n' }],
    gifts: [
      { x: 25.2, z: 6.6, tree: 'tree1', color: GIFT.red },
      { x: 26.3, z: 6.9, tree: 'tree1', color: GIFT.green },
      { x: 27.6, z: 6.4, tree: 'tree1', color: GIFT.gold },
      { x: 27.9, z: 4.2, tree: 'tree1', color: GIFT.blue },
      { x: 24.6, z: 4.4, tree: 'tree1', color: GIFT.purple },
    ],
    snack: { x: 18.5, z: 7.3 },
    enemies,
    debris: [[10.5, 12.6], [24.0, 13.4]],
    spawn: { x: 5.4, z: 7.0 },
    gadgets: { coal: 4, soot: 2, nonos: 1 },
  });
}

// ============================================================================
//  ACTE 3 — Le Manoir du Gouverneur
// ============================================================================
function level3(): LevelDef {
  const grid = new Painter(40, 24)
    .room(3, 3, 13, 10, 'p')
    .room(3, 12, 13, 20, 'p')
    .room(15, 3, 24, 20, 'g')
    .room(26, 3, 36, 10, 'p')
    .room(26, 12, 36, 20, 'p')
    .paint(5, 4, 12, 9, 'c')
    .paint(4, 14, 11, 19, 'c')
    .paint(18, 3, 21, 20, 'c')
    .paint(26, 3, 30, 10, 't')
    .paint(28, 14, 35, 19, 'c')
    .paint(14, 6, 14, 7, 'p').paint(14, 15, 14, 16, 'p').paint(7, 11, 8, 11, 'p')
    .paint(25, 6, 25, 7, 'p').paint(25, 15, 25, 16, 'p').paint(31, 11, 32, 11, 'p')
    .windows([
      [5, 2], [9, 2], [17, 2], [22, 2], [28, 2], [32, 2], [35, 2],
      [5, 21], [9, 21], [16, 21], [23, 21], [29, 21], [33, 21],
      [2, 5], [2, 9], [2, 14], [2, 18], [37, 5], [37, 9], [37, 14], [37, 18],
    ])
    .finish();

  const furniture: FurnitureDef[] = [
    // Grand hall
    { id: 'fp-main', type: 'fireplace', x: 20.0, z: 20.5, w: 2.6, d: 1.0, face: 'n', exit: true },
    { type: 'plant', x: 15.7, z: 3.7, w: 0.5, d: 0.5 },
    { type: 'plant', x: 23.8, z: 3.7, w: 0.5, d: 0.5 },
    { type: 'plant', x: 15.7, z: 19.6, w: 0.5, d: 0.5 },
    { type: 'plant', x: 23.8, z: 19.6, w: 0.5, d: 0.5 },
    { type: 'chest', x: 16.0, z: 12.0, w: 0.8, d: 1.2 },
    { type: 'chest', x: 23.9, z: 12.5, w: 0.8, d: 1.2 },
    // Salon ouest (sapin A + chien)
    { id: 'fp-w', type: 'fireplace', x: 3.5, z: 7.5, w: 1.0, d: 2.2, face: 'e' },
    { id: 'treeA', type: 'tree', x: 8.5, z: 5.0, w: 1.8, d: 1.8 },
    { id: 'sofaW', type: 'sofa', x: 11.0, z: 9.6, w: 3.0, d: 1.1, face: 'n' },
    { type: 'armchair', x: 12.4, z: 7.2, w: 1.1, d: 1.1, face: 'w' },
    { type: 'rug', x: 9.0, z: 7.5, w: 4.2, d: 3.0, color: 0x6a1d2c },
    // Chambre verte (ouest, sud)
    { id: 'bed-w', type: 'bed', x: 4.4, z: 18.9, w: 2.1, d: 1.1, face: 'e' },
    { type: 'wardrobe', x: 11.5, z: 12.5, w: 2.0, d: 0.8, face: 's' },
    { id: 'desk-w', type: 'table', x: 7.5, z: 16.0, w: 2.0, d: 1.1, face: 's' },
    { type: 'bookshelf', x: 3.55, z: 14.5, w: 0.7, d: 2.2, face: 'e' },
    // Salle à manger est (sapin B + chien + cuisine)
    { id: 'fp-e', type: 'fireplace', x: 36.5, z: 7.5, w: 1.0, d: 2.2, face: 'w' },
    { id: 'treeB', type: 'tree', x: 31.5, z: 5.0, w: 1.8, d: 1.8 },
    { id: 'table-s', type: 'table', x: 28.5, z: 8.9, w: 3.0, d: 1.6, face: 's' },
    { type: 'counter', x: 28.0, z: 3.5, w: 3.0, d: 1.0, face: 's' },
    { type: 'fridge', x: 35.4, z: 3.6, w: 1.2, d: 1.2, face: 's' },
    { type: 'rug', x: 33.0, z: 7.5, w: 4.0, d: 3.0, color: 0x1f4a34 },
    // Bibliothèque est
    { type: 'bookshelf', x: 29.0, z: 20.6, w: 2.6, d: 0.7, face: 'n' },
    { type: 'bookshelf', x: 33.5, z: 20.6, w: 2.6, d: 0.7, face: 'n' },
    { id: 'sofaL', type: 'sofa', x: 31.5, z: 15.0, w: 3.0, d: 1.1, face: 's' },
    { id: 'table-l', type: 'table', x: 35.0, z: 17.5, w: 1.6, d: 1.6, face: 's' },
    { type: 'armchair', x: 27.4, z: 13.6, w: 1.1, d: 1.1, face: 'e' },
    { type: 'plant', x: 36.2, z: 19.8, w: 0.5, d: 0.5 },
  ];

  const enemies: EnemyDef[] = [
    {
      kind: 'father', x: 9.5, z: 7.6, speed: 2.2,
      route: [
        [9.5, 7.6, 2.0], [8.0, 10.0, 0.6], [8.0, 13.2, 0.5], [8.5, 17.5, 2.0],
        [11.0, 15.8, 1.0], [14.5, 15.5, 0.3], [17.5, 15.5, 1.0], [17.2, 8.0, 1.5],
        [14.5, 6.5, 0.3], [11.5, 6.0, 1.5],
      ],
    },
    {
      kind: 'father', x: 28.0, z: 6.5, speed: 2.2,
      route: [
        [28.0, 6.5, 2.0], [25.5, 6.5, 0.3], [22.5, 6.5, 1.5], [22.5, 12.0, 1.5],
        [22.5, 17.5, 2.0], [25.5, 15.5, 0.3], [28.5, 16.0, 2.0], [33.5, 17.5, 2.0],
        [31.5, 12.8, 0.4], [31.5, 10.5, 0.4], [32.5, 9.0, 1.5],
      ],
    },
    {
      kind: 'child', x: 16.2, z: 13.5, speed: 3.3,
      spots: [
        { x: 16.2, z: 13.5, kind: 'hide' }, { x: 10.8, z: 7.2, kind: 'peek' },
        { x: 23.2, z: 9.5, kind: 'hide' }, { x: 29.2, z: 6.4, kind: 'peek' },
        { x: 16.5, z: 18.5, kind: 'hide' },
      ],
    },
    { kind: 'dog', x: 5.6, z: 7.8 },
    { kind: 'dog', x: 34.2, z: 8.2 },
  ];

  return finalize({
    id: 3,
    name: 'Acte III — Le Manoir du Gouverneur',
    subtitle: 'Deux ailes, deux sapins, deux gardes, deux chiens. Du papier cadeau partout.',
    intro: 'Le tapis du hall est silencieux. Évitez le papier froissé (9 m de bruit) et gardez vos 2 Nonos.',
    grid,
    rooms: [
      room('westSalon', 'Salon ouest', 3, 3, 13, 10),
      room('westStudy', 'Chambre verte', 3, 12, 13, 20),
      room('hall', 'Grand hall', 15, 3, 24, 20),
      room('dining', 'Salle à manger', 26, 3, 36, 10),
      room('library', 'Bibliothèque', 26, 12, 36, 20),
    ],
    furniture,
    lights: [
      { room: 'westSalon', kind: 'lamp', x: 4.3, z: 4.4 },
      { room: 'westSalon', kind: 'lamp', x: 12.8, z: 4.6 },
      { room: 'westStudy', kind: 'lamp', x: 12.5, z: 19.6 },
      { room: 'westStudy', kind: 'lamp', x: 9.8, z: 19.8 },
      { room: 'hall', kind: 'ceiling', x: 19.5, z: 6.0 },
      { room: 'hall', kind: 'ceiling', x: 19.5, z: 11.5 },
      { room: 'hall', kind: 'ceiling', x: 19.5, z: 16.5 },
      { room: 'dining', kind: 'ceiling', x: 31.5, z: 9.0 },
      { room: 'dining', kind: 'lamp', x: 26.7, z: 10.2 },
      { room: 'library', kind: 'lamp', x: 35.4, z: 13.2 },
      { room: 'library', kind: 'lamp', x: 26.7, z: 19.6 },
    ],
    switches: [
      { room: 'westSalon', x: 13.5, z: 4.5, wall: 'e' },
      { room: 'westStudy', x: 13.5, z: 18.0, wall: 'e' },
      { room: 'hall', x: 15.5, z: 10.0, wall: 'w' },
      { room: 'dining', x: 26.5, z: 5.0, wall: 'w' },
      { room: 'library', x: 26.5, z: 17.8, wall: 'w' },
    ],
    plugs: [
      { tree: 'treeA', x: 10.6, z: 3.5, wall: 'n' },
      { tree: 'treeB', x: 33.5, z: 3.5, wall: 'n' },
    ],
    gifts: [
      { x: 7.2, z: 6.7, tree: 'treeA', color: GIFT.red },
      { x: 8.6, z: 6.9, tree: 'treeA', color: GIFT.green },
      { x: 10.3, z: 6.4, tree: 'treeA', color: GIFT.gold },
      { x: 10.4, z: 4.3, tree: 'treeA', color: GIFT.white },
      { x: 30.2, z: 6.6, tree: 'treeB', color: GIFT.blue },
      { x: 31.6, z: 6.9, tree: 'treeB', color: GIFT.purple },
      { x: 32.9, z: 6.4, tree: 'treeB', color: GIFT.orange },
    ],
    snack: { x: 28.5, z: 8.9 },
    enemies,
    debris: [
      [16.8, 8.0], [17.4, 8.8], [22.5, 13.0], [21.8, 14.0], [16.5, 16.0], [22.8, 8.0],
      [6.5, 5.5], [10.6, 6.0], [6.2, 9.4], [7.5, 13.2], [5.5, 17.0],
      [34.0, 5.5], [33.2, 10.2], [30.0, 17.5], [33.0, 18.5], [28.5, 16.6],
    ],
    spawn: { x: 20.0, z: 18.3 },
    gadgets: { coal: 4, soot: 2, nonos: 2 },
  });
}

export function createLevels(): LevelDef[] {
  return [level1(), level2(), level3()];
}
