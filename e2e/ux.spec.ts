import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

interface HotteState {
  state: string;
  levelIndex: number;
  paused: boolean;
}

async function engineState(page: Page): Promise<HotteState> {
  return page.evaluate(() => {
    const api = (window as unknown as { __hotteNoire?: Record<string, unknown> }).__hotteNoire;
    if (!api) throw new Error("API de debug absente");
    return {
      state: String(api.state),
      levelIndex: Number(api.levelIndex),
      paused: Boolean(api.paused),
    };
  });
}

function trackErrors(page: Page) {
  const errors: string[] = [];
  const external: string[] = [];
  const base = test.info().project.use.baseURL;
  const allowed = base ? new URL(base).origin : "http://127.0.0.1:4176";
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("request", (request) => {
    const url = request.url();
    if (!/^https?:/i.test(url)) return;
    try {
      if (new URL(url).origin !== allowed) external.push(url);
    } catch {
      external.push(url);
    }
  });
  return { errors, external };
}

async function expectAxeClean(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).analyze();
  const summary = results.violations.map(
    (violation) => `${violation.id} [${violation.impact}] ${violation.nodes.map((node) => node.target.join(" ")).join(" | ")}`,
  );
  expect(summary, `${label} : ${summary.join(" ; ")}`).toEqual([]);
}

async function freshPage(page: Page) {
  await page.goto("./?debug=1");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator("#u-menu")).toBeVisible();
}

async function startAct(page: Page) {
  await page.locator(".act-card").first().click();
  await expect.poll(async () => (await engineState(page)).state).toBe("PLAYING");
}

async function skipGuide(page: Page) {
  const guide = page.locator("#u-guide");
  if (await guide.isVisible()) await page.locator("#u-guide-skip").click();
  await expect(guide).toBeHidden();
}

test("tutoriel contextuel : etapes, Passer et persistance", async ({ page }) => {
  test.slow();
  const tracked = trackErrors(page);
  await freshPage(page);
  await startAct(page);

  const guide = page.locator("#u-guide");
  await expect(guide).toBeVisible();
  await expect(guide).toContainText("Étape 1 sur 3");
  await expect(guide).toContainText(/rester discret/i);
  await expect(guide).toContainText(/accroupissez-vous/i);
  await expectAxeClean(page, "guide etape 1 1440 x 900");

  await page.keyboard.press("KeyC");
  await expect(guide).toContainText("Étape 2 sur 3");
  await expect(guide).toContainText(/saboter/i);
  await expect(guide).toContainText("0/3");

  await page.getByRole("button", { name: "Passer le tutoriel" }).click();
  await expect(guide).toBeHidden();
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const raw = localStorage.getItem("hotte-noire-v2");
        return raw ? Boolean(JSON.parse(raw).tutorialDone) : false;
      }),
    )
    .toBe(true);

  await page.reload();
  await startAct(page);
  await expect(page.locator("#u-guide")).toBeHidden();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("hotte-noire-v2") || "{}"));
  expect(saved.tutorialDone).toBe(true);
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
});

test("tutoriel : migration d'une ancienne sauvegarde et fin d'acte", async ({ page }) => {
  test.slow();
  const tracked = trackErrors(page);
  await page.goto("./?debug=1");
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem(
      "hotte-noire-v2",
      JSON.stringify({
        version: 2,
        difficulty: "apprenti",
        muted: true,
        music: 0.4,
        sfx: 0.6,
        quality: "high",
        ranks: ["A", null, null],
      }),
    );
  });
  await page.reload();
  await expect(page.locator("#u-menu")).toBeVisible();
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const raw = localStorage.getItem("hotte-noire-v2");
        return raw ? JSON.parse(raw).tutorialDone : null;
      }),
    )
    .toBe(true);
  await startAct(page);
  await expect(page.locator("#u-guide")).toBeHidden();
  const migrated = await page.evaluate(() => JSON.parse(localStorage.getItem("hotte-noire-v2") || "{}"));
  expect(migrated).toMatchObject({
    version: 2,
    difficulty: "apprenti",
    muted: true,
    music: 0.4,
    sfx: 0.6,
    quality: "high",
    tutorialDone: true,
    ranks: ["A", null, null],
  });

  await freshPage(page);
  await startAct(page);
  await expect(page.locator("#u-guide")).toBeVisible();
  await page.evaluate(() => {
    const api = (window as unknown as { __hotteNoire: { finish: (kind: string) => void } }).__hotteNoire;
    api.finish("victory");
  });
  await expect(page.locator("#u-end")).toBeVisible();
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const raw = localStorage.getItem("hotte-noire-v2");
        return raw ? Boolean(JSON.parse(raw).tutorialDone) : false;
      }),
    )
    .toBe(true);
  await page.keyboard.press("KeyR");
  await expect(page.locator("#u-end")).toBeHidden();
  await expect.poll(async () => (await engineState(page)).state).toBe("PLAYING");
  await expect(page.locator("#u-guide")).toBeHidden();
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
});

test("feedback de discretion : posture, cachette, conseil et suspicion", async ({ page }) => {
  test.slow();
  const tracked = trackErrors(page);
  await freshPage(page);
  await startAct(page);
  await skipGuide(page);

  await expect(page.locator("#u-vis")).toBeVisible();
  await expect(page.locator("#u-vis-advice")).toBeVisible();
  await expect(page.locator("#u-vis-advice")).not.toBeEmpty();
  await expect(page.locator("#u-posture")).toContainText("Debout");
  await expect(page.locator("#u-posture")).toHaveAttribute("data-state", "stand");
  await expect(page.locator(".noise")).toContainText("Bruit");
  await expect(page.locator("#u-susp-state")).toHaveText("Aucune suspicion");
  await expect(page.locator("#u-susp-pct")).toHaveText("0%");

  await page.keyboard.press("KeyC");
  await expect(page.locator("#u-posture")).toContainText("Accroupi");
  await expect(page.locator("#u-posture")).toHaveAttribute("data-state", "crouch");

  await page.evaluate(() => {
    const api = (window as unknown as { __hotteNoire: { world: { hideSpots: Array<{ zone: { minX: number; maxX: number; minZ: number; maxZ: number } }> }; player: { x: number; z: number } } }).__hotteNoire;
    const zone = api.world.hideSpots[0].zone;
    api.player.x = (zone.minX + zone.maxX) / 2;
    api.player.z = (zone.minZ + zone.maxZ) / 2;
  });
  await expect
    .poll(async () =>
      page.evaluate(() => Boolean((window as unknown as { __hotteNoire?: { player?: { hidden?: boolean } } }).__hotteNoire?.player?.hidden)),
    )
    .toBe(true);
  await expect(page.locator("#u-vis")).toHaveText("Caché");
  await expect(page.locator("#u-vis-advice")).toContainText("Caché");
  await expect(page.locator("#u-posture")).toContainText("Caché");
  await expect(page.locator("#u-posture")).toHaveAttribute("data-state", "hidden");

  await page.evaluate(() => {
    const api = (window as unknown as { __hotteNoire: { enemies: Array<{ suspicion: number; state?: string; sees?: boolean }>; player: { x: number; z: number } } }).__hotteNoire;
    api.player.x = 5.2;
    api.player.z = 7.5;
    if (api.enemies[0]) {
      api.enemies[0].suspicion = 0.42;
    }
  });
  await page.keyboard.press("KeyC");
  await expect(page.locator("#u-posture")).toContainText("Debout");
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const state = document.querySelector("#u-susp-state")?.textContent ?? "";
        const pct = parseInt(document.querySelector("#u-susp-pct")?.textContent ?? "0", 10);
        return { state, pct };
      }),
    )
    .toMatchObject({ state: "Suspicion forte" });
  const suspicion = await page.evaluate(() => ({
    pct: parseInt(document.querySelector("#u-susp-pct")?.textContent ?? "0", 10),
    fill: document.querySelector<HTMLElement>("#u-susp-fill")?.style.width ?? "",
  }));
  expect(suspicion.pct).toBeGreaterThanOrEqual(25);
  expect(parseFloat(suspicion.fill)).toBeGreaterThan(20);
  await expectAxeClean(page, "feedback de discretion 1440 x 900");
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
});

test("objectifs lisibles : objectif principal, bonus, rang vise et sortie", async ({ page }) => {
  test.slow();
  const tracked = trackErrors(page);
  await freshPage(page);
  await startAct(page);
  await skipGuide(page);

  const obj = page.locator("#u-obj");
  const outlook = page.locator("#u-rank-outlook");
  await expect(obj).toContainText("Cadeaux sabotés");
  await expect(obj).toContainText("0/3");
  await expect(obj).toContainText("Lait & biscuits sabotés");
  await expect(obj).toContainText("Fantôme absolu");
  await expect(outlook).toContainText("Rang A possible");
  await expect(outlook).toContainText("lait et les biscuits");

  await page.evaluate(() => {
    const api = (window as unknown as { __hotteNoire: { alerts: number } }).__hotteNoire;
    api.alerts = 1;
  });
  await expect(obj.locator("li.fail")).toHaveCount(1);
  await expect(obj).toContainText("échoué");
  await expect(outlook).toContainText("Rang B possible");
  await expect(outlook).toContainText("lait et les biscuits");

  await page.evaluate(() => {
    const api = (window as unknown as { __hotteNoire: { world: { snack: { sabotaged: boolean }; gifts: Array<{ stolen: boolean }> } } }).__hotteNoire;
    api.world.snack.sabotaged = true;
  });
  await expect(obj.locator("li.done")).toHaveCount(1);
  await expect(outlook).toContainText("Rang A possible");
  await expect(outlook).toContainText("Fantôme Absolu");

  await page.evaluate(() => {
    const api = (window as unknown as { __hotteNoire: { world: { gifts: Array<{ stolen: boolean }> } } }).__hotteNoire;
    for (const gift of api.world.gifts) gift.stolen = true;
  });
  await expect(obj).toContainText("3/3");
  await expect(obj).toContainText("Rejoignez la cheminée (E)");
  await expectAxeClean(page, "objectifs lisibles 1440 x 900");
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
});

test("ergonomie des gadgets : description, selection, quantite et gadget epuise", async ({ page }) => {
  test.slow();
  const tracked = trackErrors(page);
  await freshPage(page);
  await startAct(page);
  await skipGuide(page);

  const tip = page.locator("#u-gadget-tip");
  const slots = page.locator("#u-gadgets .slot");
  await expect(tip).toBeVisible();
  await expect(tip).toContainText("Charbon ×4");
  await expect(tip).toContainText("bruit");
  await expect(slots).toHaveCount(3);
  await expect(slots.nth(0)).toHaveAttribute("aria-pressed", "true");
  await expect(slots.nth(0)).toHaveAttribute("aria-label", /^1 Charbon x4, 4 restants\./);
  await expect(slots.nth(1)).toHaveAttribute("aria-disabled", "false");
  await expect(slots.nth(2)).toHaveAttribute("aria-disabled", "true");
  const sizes = await slots.evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return { w: r.width, h: r.height };
    }),
  );
  for (const size of sizes) {
    expect(size.w).toBeGreaterThanOrEqual(44);
    expect(size.h).toBeGreaterThanOrEqual(44);
  }

  await slots.nth(1).click();
  await expect(slots.nth(1)).toHaveAttribute("aria-pressed", "true");
  await expect(tip).toContainText("Bombe de suie ×2");
  await expect(tip).toContainText("8 s");

  await page.keyboard.press("Digit3");
  await expect(page.locator("#u-toast")).toContainText("Plus de Nonos somnifère");
  await expect(slots.nth(1)).toHaveAttribute("aria-pressed", "true");

  await page.keyboard.press("Digit1");
  await expect(slots.nth(0)).toHaveAttribute("aria-pressed", "true");
  await expect(tip).toContainText("Charbon ×4");
  await expectAxeClean(page, "ergonomie gadgets 1440 x 900");
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
});

test("relance immediate : focus, bouton principal et raccourci R", async ({ page }) => {
  test.slow();
  const tracked = trackErrors(page);
  await freshPage(page);
  await startAct(page);

  await page.evaluate(() => {
    const api = (window as unknown as { __hotteNoire: { finish: (kind: string) => void } }).__hotteNoire;
    api.finish("captured");
  });
  await expect(page.locator("#u-end")).toBeVisible();
  await expect(page.locator("#u-end-title")).toContainText("Capturé");
  await expect(page.locator("#u-end-hint")).toContainText("R pour rejouer immédiatement");
  await expect(page.locator("#u-end-retry")).toBeFocused();
  await expect(page.locator("#u-end-retry")).not.toHaveClass(/\balt\b/);

  await page.keyboard.press("KeyR");
  await expect(page.locator("#u-end")).toBeHidden();
  await expect.poll(async () => (await engineState(page)).state).toBe("PLAYING");

  await page.evaluate(() => {
    const api = (window as unknown as { __hotteNoire: { finish: (kind: string) => void } }).__hotteNoire;
    api.finish("captured");
  });
  await expect(page.locator("#u-end")).toBeVisible();
  await expect(page.locator("#u-end-retry")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#u-end")).toBeHidden();
  await expect.poll(async () => (await engineState(page)).state).toBe("PLAYING");

  await page.evaluate(() => {
    const api = (window as unknown as { __hotteNoire: { finish: (kind: string) => void } }).__hotteNoire;
    api.finish("victory");
  });
  await expect(page.locator("#u-end")).toBeVisible();
  await expect(page.locator("#u-end-next")).toBeFocused();
  await expect(page.locator("#u-end-hint")).toContainText("R pour rejouer cet acte");
  await page.keyboard.press("KeyR");
  await expect(page.locator("#u-end")).toBeHidden();
  expect(await engineState(page)).toMatchObject({ state: "PLAYING", levelIndex: 0 });
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
});

for (const viewport of [
  { name: "320x568", width: 320, height: 568 },
  { name: "390x844", width: 390, height: 844 },
  { name: "844x390", width: 844, height: 390 },
]) {
  test(`mobile ${viewport.name} : guide, ergonomie gadgets et feedback sans debordement`, async ({ browser }) => {
    test.slow();
    const context = await browser.newContext({
      baseURL: test.info().project.use.baseURL,
      viewport: { width: viewport.width, height: viewport.height },
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    const tracked = trackErrors(page);
    await page.goto("./?debug=1");
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.locator("#u-menu")).toBeVisible();
    const overflowMenu = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
    }));
    expect(overflowMenu.sw).toBeLessThanOrEqual(overflowMenu.cw + 1);
    await page.locator(".act-card").first().tap();
    await expect.poll(async () => (await engineState(page)).state).toBe("PLAYING");

    const boxInViewport = async (selector: string) => {
      const box = await page.locator(selector).first().boundingBox();
      expect(box, `${selector} introuvable`).not.toBeNull();
      expect(box!.x, `${selector} gauche`).toBeGreaterThanOrEqual(-1);
      expect(box!.x + box!.width, `${selector} droite`).toBeLessThanOrEqual(viewport.width + 1);
      expect(box!.y, `${selector} haut`).toBeGreaterThanOrEqual(-1);
      expect(box!.y + box!.height, `${selector} bas`).toBeLessThanOrEqual(viewport.height + 1);
      return box!;
    };

    const guide = page.locator("#u-guide");
    await expect(guide).toBeVisible();
    await expect(guide).toContainText("Étape 1 sur 3");
    await boxInViewport("#u-guide");
    const skipBox = await page.getByRole("button", { name: "Passer le tutoriel" }).boundingBox();
    expect(skipBox).not.toBeNull();
    expect(skipBox!.height).toBeGreaterThanOrEqual(44);
    await boxInViewport("#u-gadget-tip");
    await boxInViewport("#u-rank-outlook");

    const touch = page.locator("#u-touch");
    await expect(touch).toBeVisible();
    const layout = await page.evaluate(() => {
      const rect = (selector: string) => {
        const el = document.querySelector(selector);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
      };
      const hit = document.elementFromPoint(195, 320);
      return {
        bw: rect(".hud-bc"),
        touch: rect("#u-touch"),
        hit: hit ? hit.tagName : "",
      };
    });
    expect(layout.bw).not.toBeNull();
    expect(layout.touch).not.toBeNull();
    expect(layout.bw!.bottom).toBeLessThanOrEqual(layout.touch!.top + 2);
    if (viewport.width === 390) expect(layout.hit).toBe("CANVAS");

    const slotBoxes = await page.locator("#u-gadgets .slot").evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return { w: r.width, h: r.height };
      }),
    );
    expect(slotBoxes).toHaveLength(3);
    for (const slot of slotBoxes) {
      expect(slot.w).toBeGreaterThanOrEqual(44);
      expect(slot.h).toBeGreaterThanOrEqual(44);
    }

    await page.locator('[data-code="KeyC"]').tap();
    await expect(guide).toContainText("Étape 2 sur 3");
    await expect(page.locator("#u-posture")).toContainText("Accroupi");
    await page.locator("#u-gadgets .slot").nth(1).tap();
    await expect(page.locator("#u-gadget-tip")).toContainText("Bombe de suie ×2");

    const overflow = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
    }));
    expect(overflow.sw).toBeLessThanOrEqual(overflow.cw + 1);
    await expectAxeClean(page, `mobile ${viewport.name} HUD complet`);
    expect(tracked.errors).toEqual([]);
    expect(tracked.external).toEqual([]);
    await context.close();
  });
}
