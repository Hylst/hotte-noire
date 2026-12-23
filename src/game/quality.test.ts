import { describe, expect, it } from "vitest";
import { QUALITY_ORDER, resolveQuality } from "./quality";

describe("qualite graphique de La Hotte Noire", () => {
  it("propose Auto, Basse et Haute", () => {
    expect(QUALITY_ORDER).toEqual(["auto", "low", "high"]);
  });

  it("applique les presets Basse et Haute", () => {
    expect(resolveQuality("low")).toMatchObject({ id: "low", pixelRatioCap: 1, shadows: false, fogDensity: 0.008 });
    expect(resolveQuality("high")).toMatchObject({ id: "high", pixelRatioCap: 1.75, shadows: true, fogDensity: 0.012 });
  });

  it("choisit Basse sur appareil modeste ou en economie de donnees", () => {
    expect(resolveQuality("auto", { hardwareConcurrency: 8, deviceMemory: 8 }).id).toBe("high");
    expect(resolveQuality("auto", { hardwareConcurrency: 8, deviceMemory: 8, saveData: true }).id).toBe("low");
    expect(resolveQuality("auto", { hardwareConcurrency: 2, deviceMemory: 8 }).id).toBe("low");
    expect(resolveQuality("inconnue", { hardwareConcurrency: 4, deviceMemory: 4 }).id).toBe("high");
  });
});
