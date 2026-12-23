import { describe, expect, it } from "vitest";
import { createLevels } from "./levels";
import { buildInstances, furnitureBox, hideZoneOf, mergeWalls } from "./geometry";
import { castRay, distToBox, pointInBox, rayCircle, resolveCircleBoxes, segmentBlocked } from "./raycast2d";
import { PathfindingGrid } from "./PathfindingGrid";
import type { Box } from "./types";

describe("geometrie 2D", () => {
  it("fusionne les murs contigus en rectangles", () => {
    const walls = mergeWalls(["###.", "###.", "....", ".##."]);
    expect(walls).toHaveLength(2);
    const top = walls.find((w) => w.minZ === 0);
    expect(top).toMatchObject({ minX: 0, maxX: 3, minZ: 0, maxZ: 2 });
  });

  it("calcule les zones de cachette sous une table et derriere un canape", () => {
    const tableBox = furnitureBox({ type: "table", x: 5, z: 5, w: 2, d: 1 }, "table");
    expect(tableBox).toMatchObject({ minX: 4, maxX: 6, minZ: 4.5, maxZ: 5.5 });
    const under = hideZoneOf({ type: "table", x: 5, z: 5, w: 2, d: 1 }, tableBox);
    expect(under).not.toBeNull();
    expect(pointInBox(5, 5, under!)).toBe(true);
    const sofaBox = furnitureBox({ type: "sofa", x: 5, z: 5, w: 3, d: 1, face: "n" }, "sofa");
    const behind = hideZoneOf({ type: "sofa", x: 5, z: 5, w: 3, d: 1, face: "n" }, sofaBox);
    expect(behind).not.toBeNull();
    expect(behind!.minZ).toBeGreaterThanOrEqual(sofaBox.maxZ);
    expect(hideZoneOf({ type: "fridge", x: 2, z: 2, w: 1, d: 1 }, furnitureBox({ type: "fridge", x: 2, z: 2, w: 1, d: 1 }, "f"))).toBeNull();
  });

  it("construit des instances solides et masque correctement", () => {
    const instances = buildInstances([
      { id: "table", type: "table", x: 2, z: 2, w: 1, d: 1 },
      { type: "rug", x: 4, z: 4, w: 2, d: 2 },
    ]);
    expect(instances[0].solid).toBe(true);
    expect(instances[0].crawlUnder).toBe(true);
    expect(instances[1].solid).toBe(false);
    expect(instances[1].blocksVision).toBe(false);
  });
});

describe("raycasting 2D", () => {
  const wall: Box = { minX: 2, maxX: 3, minZ: -1, maxZ: 1 };

  it("detecte un rayon et un segment bloques", () => {
    expect(castRay(0, 0, 1, 0, 10, [wall])).toBeCloseTo(2);
    expect(segmentBlocked(0, 0, 5, 0, [wall])).toBe(true);
    expect(segmentBlocked(0, 2, 5, 2, [wall])).toBe(false);
    expect(distToBox(0, 0, wall)).toBeCloseTo(2);
    expect(pointInBox(2.5, 0, wall)).toBe(true);
  });

  it("detecte les cercles et repousse un cercle hors d'une boite", () => {
    expect(rayCircle(0, 0, 1, 0, { x: 4, z: 0, r: 1 })).toBeCloseTo(3);
    expect(rayCircle(4, 0, 1, 0, { x: 4, z: 0, r: 1 })).toBe(0);
    const p = { x: 1.8, z: 0 };
    resolveCircleBoxes(p, 0.3, [wall]);
    expect(p.x).toBeCloseTo(1.7);
  });
});

describe("niveaux et navigation", () => {
  it("propose trois actes valides et atteignables", () => {
    const levels = createLevels();
    expect(levels).toHaveLength(3);
    for (const level of levels) {
      const width = level.grid[0].length;
      expect(level.grid.every((row) => row.length === width)).toBe(true);
      const instances = buildInstances(level.furniture);
      const walls = mergeWalls(level.grid);
      const solids = instances.filter((f) => f.solid).map((f) => f.box);
      const nav = PathfindingGrid.build(level.grid, walls, solids);
      expect(nav.findPath(level.spawn.x, level.spawn.z, level.spawn.x, level.spawn.z)).not.toBeNull();
      for (const gift of level.gifts) {
        expect(nav.findPath(level.spawn.x, level.spawn.z, gift.x, gift.z), `${level.name} cadeau`).not.toBeNull();
      }
      expect(nav.findPath(level.spawn.x, level.spawn.z, level.snack.x, level.snack.z), `${level.name} collation`).not.toBeNull();
      for (const sw of level.switches) {
        expect(nav.findPath(level.spawn.x, level.spawn.z, sw.x, sw.z), `${level.name} interrupteur`).not.toBeNull();
      }
      for (const plug of level.plugs) {
        expect(nav.findPath(level.spawn.x, level.spawn.z, plug.x, plug.z), `${level.name} prise`).not.toBeNull();
      }
      const exit = instances.find((f) => f.def.exit);
      expect(exit, `${level.name} cheminée`).toBeDefined();
      expect(nav.findPath(level.spawn.x, level.spawn.z, exit!.def.x, exit!.def.z), `${level.name} sortie`).not.toBeNull();
      expect(level.enemies.length).toBeGreaterThan(0);
      expect(level.gadgets.coal).toBeGreaterThan(0);
    }
  });
});
