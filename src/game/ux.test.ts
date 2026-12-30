import { describe, expect, it } from "vitest";
import {
  GADGET_HELP,
  GADGET_NAMES,
  gadgetAriaLabel,
  gadgetTip,
  guideStep,
  rankOutlook,
  stealthFeedback,
  suspicionFeedback,
} from "./ux";

describe("guide contextuel de La Hotte Noire", () => {
  it("progresse de la discretion au sabotage puis a la cheminee", () => {
    const first = guideStep(0, 3, false);
    expect(first.step).toBe(1);
    expect(first.total).toBe(3);
    expect(first.title).toContain("rester discret");
    expect(first.body).toContain("accroupissez-vous");
    expect(first.body).toContain("éteignez");

    const second = guideStep(0, 3, true);
    expect(second.step).toBe(2);
    expect(second.title).toContain("saboter");
    expect(second.body).toContain("0/3");
    expect(second.body).toContain("Maintenez E");

    expect(guideStep(1, 3, false).step).toBe(2);
    expect(guideStep(1, 3, false).body).toContain("1/3");
    expect(guideStep(2, 3, true).body).toContain("2/3");

    const last = guideStep(3, 3, false);
    expect(last.step).toBe(3);
    expect(last.title).toContain("cheminée");
    expect(last.body).toContain("cheminée");
    expect(last.body).toContain("E");
    expect(guideStep(4, 3, false)).toMatchObject({ step: 3, total: 3 });
  });
});

describe("objectifs lisibles et rang vise", () => {
  it("explique le rang possible selon les deux bonus", () => {
    const s = rankOutlook(true, true);
    expect(s.rank).toBe("S");
    expect(s.label).toContain("Rang S");
    expect(s.body).toContain("Terminez");

    const a1 = rankOutlook(false, true);
    expect(a1.rank).toBe("A");
    expect(a1.label).toContain("Rang A");
    expect(a1.body).toContain("lait et les biscuits");

    const a2 = rankOutlook(true, false);
    expect(a2.rank).toBe("A");
    expect(a2.label).toContain("Rang A");
    expect(a2.body).toContain("Fantôme Absolu");

    const b = rankOutlook(false, false);
    expect(b.rank).toBe("B");
    expect(b.label).toContain("Rang B");
    expect(b.body).toContain("lait et les biscuits");
  });
});

describe("feedback de discretion", () => {
  it("nomme les etats, donne un conseil et distingue cache et accroupi", () => {
    const hidden = stealthFeedback(0.8, 0, true, true);
    expect(hidden.label).toBe("Caché");
    expect(hidden.color).toBe("#9b5cff");
    expect(hidden.advice).toContain("Caché");

    const spotted = stealthFeedback(0.1, 0.8, false, false);
    expect(spotted.label).toBe("REPÉRÉ !");
    expect(spotted.color).toBe("#ff3a3a");
    expect(spotted.advice).toContain("gardien");

    const exposed = stealthFeedback(0.7, 0, false, false);
    expect(exposed.label).toBe("Exposé");
    expect(exposed.advice).toContain("éteignez");
    expect(stealthFeedback(0.7, 0, false, true).advice).toContain("accroupi");

    const visible = stealthFeedback(0.3, 0, false, false);
    expect(visible.label).toBe("Visible");
    expect(visible.advice).toContain("accroupissez-vous");
    expect(stealthFeedback(0.3, 0, false, true).advice).toContain("éloignez-vous");

    const dim = stealthFeedback(0.1, 0, false, false);
    expect(dim.label).toBe("Pénombre");
    expect(dim.advice).toContain("accroupissez-vous");

    const invisible = stealthFeedback(0, 0, false, false);
    expect(invisible.label).toBe("Invisible");
    expect(invisible.advice).toContain("personne ne vous voit");
    expect(stealthFeedback(0.025, 0, false, false).label).toBe("Invisible");
    expect(stealthFeedback(0.026, 0, false, false).label).toBe("Pénombre");
    expect(stealthFeedback(0.2, 0, false, false).label).toBe("Pénombre");
    expect(stealthFeedback(0.21, 0, false, false).label).toBe("Visible");
    expect(stealthFeedback(0.55, 0, false, false).label).toBe("Visible");
    expect(stealthFeedback(0.56, 0, false, false).label).toBe("Exposé");
  });

  it("resume la suspicion des gardiens", () => {
    expect(suspicionFeedback(0, 0).state).toBe("Aucune suspicion");
    expect(suspicionFeedback(0.1, 0).state).toBe("Suspicion légère");
    expect(suspicionFeedback(0.42, 0).state).toBe("Suspicion forte");
    expect(suspicionFeedback(0.8, 0).state).toBe("Suspicion critique");
    expect(suspicionFeedback(0.1, 0.8).state).toBe("Repéré !");
    expect(suspicionFeedback(0.1, 0.8).color).toBe("#ff3a3a");
  });
});

describe("ergonomie des gadgets", () => {
  it("decrit chaque gadget et son etat", () => {
    expect(GADGET_HELP.coal).toContain("Charbon");
    expect(GADGET_HELP.coal).toContain("bruit");
    expect(GADGET_HELP.soot).toContain("Bombe de suie");
    expect(GADGET_HELP.soot).toContain("8 s");
    expect(GADGET_HELP.nonos).toContain("Nonos");
    expect(GADGET_HELP.nonos).toContain("20 s");
    expect(GADGET_NAMES.coal).toBe("Charbon");

    expect(gadgetTip("coal", 4)).toContain("Charbon ×4");
    expect(gadgetTip("coal", 4)).toContain("bruit");
    expect(gadgetTip("nonos", 0)).toContain("épuisé");
    expect(gadgetTip("nonos", 0)).toContain("20 s");
    expect(gadgetAriaLabel("soot", 1)).toContain("Bombe de suie x1");
    expect(gadgetAriaLabel("soot", 1)).toContain("1 restant");
    expect(gadgetAriaLabel("soot", 1)).not.toContain("restants");
    expect(gadgetAriaLabel("coal", 2)).toContain("Charbon x2");
    expect(gadgetAriaLabel("coal", 2)).toContain("2 restants");
    expect(gadgetAriaLabel("coal", 0)).toContain("0 restant");
  });
});
