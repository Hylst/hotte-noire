import { describe, expect, it } from "vitest";
import { normalizeRanks, rankValue, STORAGE_KEY } from "./storage";

describe("sauvegarde des rangs de La Hotte Noire", () => {
  it("utilise la cle locale du jeu", () => {
    expect(STORAGE_KEY).toBe("hotte-noire-best-v1");
  });

  it("retombe sur des rangs vides pour toute valeur abimee", () => {
    expect(normalizeRanks(null, 3)).toEqual([null, null, null]);
    expect(normalizeRanks(undefined, 3)).toEqual([null, null, null]);
    expect(normalizeRanks("null", 3)).toEqual([null, null, null]);
    expect(normalizeRanks({ 0: "S" }, 3)).toEqual([null, null, null]);
    expect(normalizeRanks("{broken", 3)).toEqual([null, null, null]);
  });

  it("conserve uniquement les rangs valides et complete les actes manquants", () => {
    expect(normalizeRanks(["S", "X", "B"], 3)).toEqual(["S", null, "B"]);
    expect(normalizeRanks(["A"], 3)).toEqual(["A", null, null]);
    expect(normalizeRanks(["S", "A", "B", "S"], 3)).toEqual(["S", "A", "B"]);
    expect(normalizeRanks([42, true, null], 3)).toEqual([null, null, null]);
    expect(normalizeRanks(["S"], 0)).toEqual([]);
  });

  it("ordonne les rangs S > A > B > aucun", () => {
    expect(rankValue("S")).toBeGreaterThan(rankValue("A"));
    expect(rankValue("A")).toBeGreaterThan(rankValue("B"));
    expect(rankValue("B")).toBeGreaterThan(rankValue(null));
    expect(rankValue(null)).toBe(0);
  });
});
