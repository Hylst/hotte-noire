import { describe, expect, it } from "vitest";
import {
  bumpRank,
  LEGACY_STORAGE_KEY,
  normalizeRanks,
  normalizeSave,
  rankValue,
  readSave,
  setTutorialDone,
  STORAGE_KEY,
  writeSave,
} from "./storage";

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => (values.has(key) ? values.get(key)! : null),
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

describe("rangs et sauvegarde de La Hotte Noire", () => {
  it("utilise une cle v2 et conserve l'ancienne cle comme legacy", () => {
    expect(STORAGE_KEY).toBe("hotte-noire-v2");
    expect(LEGACY_STORAGE_KEY).toBe("hotte-noire-best-v1");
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

  it("normalise une sauvegarde v2 en tolerance les champs invalides", () => {
    expect(normalizeSave(null, 3)).toEqual({
      version: 2,
      difficulty: "rodeur",
      muted: false,
      music: 0.7,
      sfx: 0.85,
      quality: "auto",
      tutorialDone: false,
      ranks: [null, null, null],
    });
    expect(normalizeSave({ difficulty: "inconnue", muted: "oui", ranks: ["S", "X", "B"] }, 3)).toEqual({
      version: 2,
      difficulty: "rodeur",
      muted: false,
      music: 0.7,
      sfx: 0.85,
      quality: "auto",
      tutorialDone: true,
      ranks: ["S", null, "B"],
    });
    expect(normalizeSave({ difficulty: "fantome", muted: true, ranks: ["A"] }, 3)).toEqual({
      version: 2,
      difficulty: "fantome",
      muted: true,
      music: 0.7,
      sfx: 0.85,
      quality: "auto",
      tutorialDone: true,
      ranks: ["A", null, null],
    });
    expect(normalizeSave({ music: 2, sfx: -1, quality: "ultra", ranks: [] }, 1)).toEqual({
      version: 2,
      difficulty: "rodeur",
      muted: false,
      music: 1,
      sfx: 0,
      quality: "auto",
      tutorialDone: false,
      ranks: [null],
    });
    expect(normalizeSave(["S", "A", "B"], 3).ranks).toEqual([null, null, null]);
  });

  it("lit la sauvegarde v2 et priorite sur la legacy", () => {
    const storage = memoryStorage({
      [STORAGE_KEY]: JSON.stringify({ difficulty: "fantome", muted: true, ranks: ["A", null, "S"] }),
      [LEGACY_STORAGE_KEY]: JSON.stringify(["B", "B", "B"]),
    });
    expect(readSave(3, storage)).toEqual({
      version: 2,
      difficulty: "fantome",
      muted: true,
      music: 0.7,
      sfx: 0.85,
      quality: "auto",
      tutorialDone: true,
      ranks: ["A", null, "S"],
    });
  });

  it("migre les rangs de l'ancienne cle quand la v2 est absente ou abimee", () => {
    const legacy = memoryStorage({ [LEGACY_STORAGE_KEY]: JSON.stringify(["S", null, "B"]) });
    expect(readSave(3, legacy)).toEqual({
      version: 2,
      difficulty: "rodeur",
      muted: false,
      music: 0.7,
      sfx: 0.85,
      quality: "auto",
      tutorialDone: true,
      ranks: ["S", null, "B"],
    });
    const brokenV2 = memoryStorage({
      [STORAGE_KEY]: "{broken",
      [LEGACY_STORAGE_KEY]: JSON.stringify(["A", "B", null]),
    });
    expect(readSave(3, brokenV2)).toEqual({
      version: 2,
      difficulty: "rodeur",
      muted: false,
      music: 0.7,
      sfx: 0.85,
      quality: "auto",
      tutorialDone: true,
      ranks: ["A", "B", null],
    });
    const brokenBoth = memoryStorage({ [STORAGE_KEY]: "null", [LEGACY_STORAGE_KEY]: "{broken" });
    expect(readSave(3, brokenBoth).ranks).toEqual([null, null, null]);
  });

  it("ecrit la sauvegarde normalisee dans la cle v2", () => {
    const storage = memoryStorage();
    const saved = writeSave(
      { version: 2, difficulty: "apprenti", muted: true, music: 0.4, sfx: 0.6, quality: "high", tutorialDone: true, ranks: ["S", "X", "A"] as unknown as Array<"S" | "A" | "B" | null> },
      3,
      storage,
    );
    expect(saved.ranks).toEqual(["S", null, "A"]);
    expect(saved.tutorialDone).toBe(true);
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!)).toEqual(saved);
    expect(storage.getItem(LEGACY_STORAGE_KEY)).toBeNull();
  });

  it("n'ameliore un rang que s'il est meilleur, sans muter la sauvegarde", () => {
    const base = normalizeSave({ difficulty: "fantome", ranks: ["A", null, "B"] }, 3);
    const improved = bumpRank(base, 0, "S", 3);
    expect(improved.ranks).toEqual(["S", null, "B"]);
    expect(base.ranks).toEqual(["A", null, "B"]);
    expect(bumpRank(base, 0, "B", 3).ranks).toEqual(["A", null, "B"]);
    expect(bumpRank(base, 1, "B", 3).ranks).toEqual(["A", "B", "B"]);
    expect(bumpRank(base, 2, "S", 3).ranks).toEqual(["A", null, "S"]);
  });

  it("suit le guide de la premiere nuit et migre les sauvegardes existantes", () => {
    expect(normalizeSave(null, 3).tutorialDone).toBe(false);
    expect(normalizeSave({ tutorialDone: true, ranks: [] }, 3).tutorialDone).toBe(true);
    expect(normalizeSave({ tutorialDone: false, ranks: [] }, 3).tutorialDone).toBe(false);
    expect(normalizeSave({ tutorialDone: "oui", ranks: [] }, 3).tutorialDone).toBe(false);
    expect(normalizeSave({ ranks: [null, null, null] }, 3).tutorialDone).toBe(false);
    expect(normalizeSave({ ranks: [null, "B", null] }, 3).tutorialDone).toBe(true);

    const legacy = readSave(3, memoryStorage({ [LEGACY_STORAGE_KEY]: JSON.stringify([null, null, "B"]) }));
    expect(legacy.tutorialDone).toBe(true);
    const freshLegacy = readSave(3, memoryStorage({ [LEGACY_STORAGE_KEY]: JSON.stringify([null, null, null]) }));
    expect(freshLegacy.tutorialDone).toBe(false);

    const storage = memoryStorage();
    const base = normalizeSave({ difficulty: "apprenti", ranks: [null, null, null] }, 3);
    expect(base.tutorialDone).toBe(false);
    const done = writeSave(setTutorialDone(base, 3, true), 3, storage);
    expect(done.tutorialDone).toBe(true);
    expect(readSave(3, storage)).toMatchObject({
      tutorialDone: true,
      difficulty: "apprenti",
      ranks: [null, null, null],
    });
    expect(setTutorialDone(done, 3, false).tutorialDone).toBe(false);
  });
});
