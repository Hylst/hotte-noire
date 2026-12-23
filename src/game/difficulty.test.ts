import { describe, expect, it } from "vitest";
import { DIFFICULTIES, DIFFICULTY_ORDER } from "./types";

describe("difficultes de La Hotte Noire", () => {
  it("propose trois niveaux ordonnes du plus indulgent au plus difficile", () => {
    expect(DIFFICULTY_ORDER).toEqual(["apprenti", "rodeur", "fantome"]);
    expect(DIFFICULTY_ORDER.map((id) => DIFFICULTIES[id].name)).toEqual(["Apprenti", "Rôdeur", "Fantôme"]);
    expect(DIFFICULTIES.rodeur.visionMul).toBe(1);
    expect(DIFFICULTIES.rodeur.suspMul).toBe(1);
    expect(DIFFICULTIES.rodeur.smellMul).toBe(1);
    expect(DIFFICULTIES.rodeur.panicMul).toBe(1);
    for (const key of ["visionMul", "suspMul", "smellMul"] as const) {
      expect(DIFFICULTIES.apprenti[key]).toBeLessThan(DIFFICULTIES.rodeur[key]);
      expect(DIFFICULTIES.rodeur[key]).toBeLessThan(DIFFICULTIES.fantome[key]);
    }
    expect(DIFFICULTIES.apprenti.panicMul).toBeGreaterThan(DIFFICULTIES.rodeur.panicMul);
    expect(DIFFICULTIES.rodeur.panicMul).toBeGreaterThan(DIFFICULTIES.fantome.panicMul);
    for (const id of DIFFICULTY_ORDER) {
      expect(DIFFICULTIES[id].desc.length).toBeGreaterThan(10);
    }
  });
});
