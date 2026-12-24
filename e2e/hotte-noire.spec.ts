import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

interface HotteState {
  state: string;
  levelIndex: number;
  paused: boolean;
  x: number;
  z: number;
}

async function engineState(page: Page): Promise<HotteState> {
  return page.evaluate(() => {
    const api = (window as unknown as { __hotteNoire?: Record<string, unknown> }).__hotteNoire;
    if (!api) throw new Error("API de debug absente");
    const player = api.player as { x: number; z: number };
    return {
      state: String(api.state),
      levelIndex: Number(api.levelIndex),
      paused: Boolean(api.paused),
      x: player.x,
      z: player.z,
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

test("accueil, polices locales, credits et accessibilite", async ({ page }) => {
  test.slow();
  const tracked = trackErrors(page);
  await page.goto("./");
  await expect(page).toHaveTitle(/La Hotte Noire/);
  await expect(page.locator(".logo")).toContainText("LA HOTTE");
  await expect(page.locator(".credits").first()).toContainText("Geoffroy Streit (Hylst)");
  await expect(page.locator(".credits").first()).toContainText("Graphismes 3D générés par IA");
  await expect(page.locator(".act-card")).toHaveCount(3);
  await expectAxeClean(page, "accueil 1440 x 900");
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
});

test("reglages : volumes separes, qualite graphique et persistance", async ({ page }) => {
  test.slow();
  const tracked = trackErrors(page);
  await page.goto("./?debug=1");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator("#u-menu")).toBeVisible();
  await page.locator("#u-settings-menu").click();
  await expect(page.locator("#u-settings")).toBeVisible();
  await expectAxeClean(page, "reglages 1440 x 900");
  const setRange = async (selector: string, value: number) => {
    await page.locator(selector).evaluate((el, v) => {
      const input = el as HTMLInputElement;
      input.value = String(v);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }, value);
  };
  await setRange("#u-music-volume", 30);
  await setRange("#u-sfx-volume", 50);
  await page.locator('.qbtn[data-quality="low"]').click();
  await expect(page.locator('.qbtn[data-quality="low"]')).toHaveAttribute("aria-pressed", "true");
  const low = await page.evaluate(() => {
    const api = (window as unknown as { __hotteNoire: Record<string, any> }).__hotteNoire;
    const save = JSON.parse(localStorage.getItem("hotte-noire-v2") || "{}");
    return {
      music: Number(api.audio.musicVolume),
      sfx: Number(api.audio.sfxVolume),
      shadows: Boolean(api.renderer.shadowMap.enabled),
      fog: Number(api.scene.fog?.density ?? 0),
      quality: save.quality,
      saveMusic: Number(save.music),
      saveSfx: Number(save.sfx),
    };
  });
  expect(low.music).toBeCloseTo(0.3, 5);
  expect(low.sfx).toBeCloseTo(0.5, 5);
  expect(low.shadows).toBe(false);
  expect(low.fog).toBeCloseTo(0.008, 5);
  expect(low.quality).toBe("low");
  expect(low.saveMusic).toBeCloseTo(0.3, 5);
  expect(low.saveSfx).toBeCloseTo(0.5, 5);
  await page.locator('.qbtn[data-quality="high"]').click();
  await expect
    .poll(async () => page.evaluate(() => Boolean((window as unknown as { __hotteNoire: { renderer: { shadowMap: { enabled: boolean } } } }).__hotteNoire.renderer.shadowMap.enabled)))
    .toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.locator("#u-settings")).toBeHidden();

  await page.reload();
  await page.locator("#u-settings-menu").click();
  await expect(page.locator("#u-music-volume")).toHaveValue("30");
  await expect(page.locator("#u-sfx-volume")).toHaveValue("50");
  await expect(page.locator('.qbtn[data-quality="high"]')).toHaveAttribute("aria-pressed", "true");
  await page.locator("#u-settings-close").click();
  await expect(page.locator("#u-settings")).toBeHidden();
  await page.locator(".act-card").first().click();
  await expect.poll(async () => (await engineState(page)).state).toBe("PLAYING");
  const restored = await page.evaluate(() => {
    const api = (window as unknown as { __hotteNoire: Record<string, any> }).__hotteNoire;
    return {
      music: Number(api.audio.musicVolume),
      sfx: Number(api.audio.sfxVolume),
      shadows: Boolean(api.renderer.shadowMap.enabled),
      fog: Number(api.scene.fog?.density ?? 0),
    };
  });
  expect(restored.music).toBeCloseTo(0.3, 5);
  expect(restored.sfx).toBeCloseTo(0.5, 5);
  expect(restored.shadows).toBe(true);
  expect(restored.fog).toBeCloseTo(0.012, 5);
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
});

test("partie, pause, son et fin d'acte acceleree par l'API de debug", async ({ page }) => {
  test.slow();
  const tracked = trackErrors(page);
  await page.goto("./?debug=1");
  await page.locator(".act-card").first().click();
  await expect.poll(async () => (await engineState(page)).state).toBe("PLAYING");
  await expectAxeClean(page, "partie 1440 x 900");
  const before = await engineState(page);
  await page.keyboard.down("KeyD");
  await page.waitForTimeout(450);
  await page.keyboard.up("KeyD");
  const after = await engineState(page);
  expect(after.x).toBeGreaterThan(before.x + 0.05);

  await page.keyboard.press("KeyP");
  await expect.poll(async () => (await engineState(page)).paused).toBe(true);
  await expect(page.locator("#u-pausescreen")).toBeVisible();
  await expectAxeClean(page, "pause 1440 x 900");
  await page.getByRole("button", { name: "Reprendre" }).click();
  await expect.poll(async () => (await engineState(page)).paused).toBe(false);

  const mute = page.locator("#u-mute");
  await expect(mute).toHaveAttribute("aria-label", "Couper le son");
  await mute.click();
  await expect(mute).toHaveAttribute("aria-label", "Activer le son");
  await mute.click();
  await expect(mute).toHaveAttribute("aria-label", "Couper le son");

  // Limite assumee : la fin d'acte est acceleree ici par l'API de debug pour
  // couvrir rapidement pause, son et sauvegarde ; l'acte complet par les
  // commandes reelles de sabotage et de sortie a son propre test.
  await page.evaluate(() => {
    const api = (window as unknown as { __hotteNoire: { finish: (kind: string) => void } }).__hotteNoire;
    api.finish("victory");
  });
  await expect(page.locator("#u-end")).toBeVisible();
  await expect(page.locator("#u-end-title")).toContainText("Nuit Sainte Corrompue");
  await expectAxeClean(page, "bilan 1440 x 900");
  const stored = await page.evaluate(() => localStorage.getItem("hotte-noire-v2"));
  expect(stored).toBeTruthy();
  const saved = JSON.parse(stored!) as { version: number; difficulty: string; muted: boolean; ranks: Array<string | null> };
  expect(saved.version).toBe(2);
  expect(saved.ranks).toHaveLength(3);
  expect(["S", "A", "B"]).toContain(saved.ranks[0]);

  await page.getByRole("button", { name: "Menu principal" }).click();
  await expect(page.locator("#u-menu")).toBeVisible();
  await expect(page.locator("#u-best-0")).toContainText("Meilleur rang");
  await page.reload();
  await expect(page.locator("#u-best-0")).toContainText("Meilleur rang");

  await page.evaluate(() => {
    localStorage.setItem("hotte-noire-v2", "{broken");
    localStorage.removeItem("hotte-noire-best-v1");
  });
  await page.reload();
  await expect(page.locator("#u-menu")).toBeVisible();
  await expect(page.locator("#u-best-0")).toContainText("Jamais terminé");
  await page.evaluate(() => {
    localStorage.removeItem("hotte-noire-v2");
    localStorage.setItem("hotte-noire-best-v1", "null");
  });
  await page.reload();
  await expect(page.locator("#u-best-0")).toContainText("Jamais terminé");
  await page.evaluate(() => localStorage.setItem("hotte-noire-best-v1", JSON.stringify({ 0: "S" })));
  await page.reload();
  await expect(page.locator("#u-menu")).toBeVisible();
  await expect(page.locator("#u-best-0")).toContainText("Jamais terminé");
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
});

test("difficulte, sourdine, migration v1 et sauvegarde abimee", async ({ page }) => {
  test.slow();
  const tracked = trackErrors(page);
  await page.goto("./?debug=1");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator('[data-diff="rodeur"]')).toHaveAttribute("aria-pressed", "true");
  for (const id of ["apprenti", "rodeur", "fantome"]) {
    const box = await page.locator(`[data-diff="${id}"]`).boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
  await page.locator('[data-diff="fantome"]').click();
  await expect(page.locator('[data-diff="fantome"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#u-mute2")).toHaveAttribute("aria-label", "Couper le son");
  await page.locator("#u-mute2").click();
  await expect(page.locator("#u-mute2")).toHaveAttribute("aria-label", "Activer le son");
  await expect
    .poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem("hotte-noire-v2") || "{}").difficulty))
    .toBe("fantome");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("hotte-noire-v2") || "{}"));
  expect(saved.version).toBe(2);
  expect(saved.muted).toBe(true);
  await page.reload();
  await expect(page.locator('[data-diff="fantome"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#u-mute2")).toHaveAttribute("aria-label", "Activer le son");
  await page.locator(".act-card").first().click();
  await expect.poll(async () => (await engineState(page)).state).toBe("PLAYING");
  const applied = await page.evaluate(() => {
    const api = (window as unknown as { __hotteNoire?: { difficulty?: string; enemies?: Array<{ range?: number }> } }).__hotteNoire;
    return { difficulty: api?.difficulty, range: api?.enemies?.[0]?.range ?? 0 };
  });
  expect(applied.difficulty).toBe("fantome");
  expect(applied.range).toBeGreaterThan(9.1);
  await page.evaluate(() => {
    localStorage.removeItem("hotte-noire-v2");
    localStorage.setItem("hotte-noire-best-v1", JSON.stringify(["S", null, "B"]));
  });
  await page.reload();
  await expect(page.locator("#u-menu")).toBeVisible();
  await expect(page.locator("#u-best-0")).toContainText("Meilleur rang");
  await expect(page.locator("#u-best-2")).toContainText("B");
  await expect(page.locator('[data-diff="rodeur"]')).toHaveAttribute("aria-pressed", "true");
  const migrated = await page.evaluate(() => JSON.parse(localStorage.getItem("hotte-noire-v2") || "{}"));
  expect(migrated.ranks).toEqual(["S", null, "B"]);
  await page.evaluate(() => {
    localStorage.setItem("hotte-noire-v2", "{broken");
    localStorage.setItem("hotte-noire-best-v1", "{broken");
  });
  await page.reload();
  await expect(page.locator("#u-menu")).toBeVisible();
  await expect(page.locator("#u-best-0")).toContainText("Jamais terminé");
  await expect(page.locator('[data-diff="rodeur"]')).toHaveAttribute("aria-pressed", "true");
  await expectAxeClean(page, "accueil apres migration et corruption");
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
});

test("acte I termine par les commandes E, sans finish()", async ({ page }) => {
  test.slow();
  const tracked = trackErrors(page);
  await page.goto("./?debug=1");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator(".act-card").first().click();
  await expect.poll(async () => (await engineState(page)).state).toBe("PLAYING");
  // Preparation de test : les gardiens sont neutralises pour isoler la boucle
  // d'objectifs. Les positions sont posees par l'API de debug, mais chaque
  // sabotage et la sortie passent par la touche E reelle, sans appeler finish().
  await page.evaluate(() => {
    const api = (window as unknown as { __hotteNoire?: { enemies?: unknown[] } }).__hotteNoire;
    if (api?.enemies) api.enemies.length = 0;
  });
  const gifts = [[9.3, 6.5], [10.6, 6.8], [11.8, 6.4]];
  for (let i = 0; i < gifts.length; i++) {
    await page.evaluate(([x, z]) => {
      const api = (window as unknown as { __hotteNoire?: { player?: Record<string, number> } }).__hotteNoire;
      if (api?.player) { api.player.x = x; api.player.z = z; api.player.vx = 0; api.player.vz = 0; }
    }, gifts[i]);
    await page.waitForTimeout(250);
    await page.keyboard.down("KeyE");
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const api = (window as unknown as { __hotteNoire?: { world?: { gifts?: Array<{ stolen?: boolean }> } } }).__hotteNoire;
          return api?.world?.gifts?.filter((gift) => gift.stolen).length ?? 0;
        }), { timeout: 45_000 })
      .toBe(i + 1);
    await page.keyboard.up("KeyE");
  }
  await page.evaluate(() => {
    const api = (window as unknown as { __hotteNoire?: { player?: Record<string, number> } }).__hotteNoire;
    if (api?.player) { api.player.x = 16.9; api.player.z = 8.0; api.player.vx = 0; api.player.vz = 0; }
  });
  await page.waitForTimeout(250);
  await page.keyboard.down("KeyE");
  await expect
    .poll(async () =>
      page.evaluate(() => Boolean((window as unknown as { __hotteNoire?: { world?: { snack?: { sabotaged?: boolean } } } }).__hotteNoire?.world?.snack?.sabotaged)), { timeout: 45_000 })
    .toBe(true);
  await page.keyboard.up("KeyE");
  await page.evaluate(() => {
    const api = (window as unknown as { __hotteNoire?: { player?: Record<string, number> } }).__hotteNoire;
    if (api?.player) { api.player.x = 4.8; api.player.z = 7.5; api.player.vx = 0; api.player.vz = 0; }
  });
  await page.waitForTimeout(300);
  await page.keyboard.press("KeyE");
  await expect(page.locator("#u-end")).toBeVisible({ timeout: 15_000 });
  await expect(page.locator("#u-end-title")).toContainText("Nuit Sainte Corrompue");
  await expect(page.locator("#u-end-lines")).toContainText("3 / 3");
  await expect(page.locator("#u-rank")).toHaveText("S");
  await expectAxeClean(page, "bilan acte I");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("hotte-noire-v2") || "{}"));
  expect(saved.ranks[0]).toBe("S");
  await page.getByRole("button", { name: "Menu principal" }).click();
  await expect(page.locator("#u-best-0")).toContainText("Meilleur rang");
  await page.reload();
  await expect(page.locator("#u-best-0")).toContainText("S");
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
});

test("mobile 390 x 844 : accueil sans debordement", async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  const tracked = trackErrors(page);
  await page.goto("./");
  const overflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  expect(overflow.sw).toBeLessThanOrEqual(overflow.cw + 1);
  const diffBoxes = await page.evaluate(() =>
    [...document.querySelectorAll(".diff-btn")].map((button) => {
      const rect = button.getBoundingClientRect();
      return { w: rect.width, h: rect.height };
    }),
  );
  expect(diffBoxes).toHaveLength(3);
  for (const box of diffBoxes) {
    expect(box.w).toBeGreaterThanOrEqual(44);
    expect(box.h).toBeGreaterThanOrEqual(44);
  }
  await expect(page.locator(".act-card")).toHaveCount(3);
  await expect(page.locator(".credits").first()).toBeVisible();
  const settingsButton = await page.locator("#u-settings-menu").boundingBox();
  expect(settingsButton).not.toBeNull();
  expect(settingsButton!.width).toBeGreaterThanOrEqual(44);
  expect(settingsButton!.height).toBeGreaterThanOrEqual(44);
  await page.locator("#u-settings-menu").tap();
  await expect(page.locator("#u-settings")).toBeVisible();
  const panel = await page.locator("#u-settings").boundingBox();
  expect(panel).not.toBeNull();
  expect(panel!.x).toBeGreaterThanOrEqual(0);
  expect(panel!.x + panel!.width).toBeLessThanOrEqual(391);
  await page.locator("#u-settings-close").tap();
  await expect(page.locator("#u-settings")).toBeHidden();
  await expectAxeClean(page, "accueil 390 x 844");
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
  await context.close();
});

test("mouvement reduit : attribut pose, aucune erreur", async ({ page }) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: "reduce" });
  const tracked = trackErrors(page);
  await page.goto("./?debug=1");
  await expect(page.locator('[data-reduced-motion="true"]')).toHaveCount(1);
  await page.locator(".act-card").first().click();
  await expect.poll(async () => (await engineState(page)).state).toBe("PLAYING");
  await expectAxeClean(page, "mouvement reduit 1440 x 900");
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
});

test("mobile 390 x 844 : joystick, boutons et lancer au doigt", async ({ browser }) => {
  test.slow();
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  const tracked = trackErrors(page);
  await page.goto("./?debug=1");
  await page.locator(".act-card").first().tap();
  await expect.poll(async () => (await engineState(page)).state).toBe("PLAYING");
  await expect(page.locator("#u-touch")).toBeVisible();

  const boxes = await page.evaluate(() =>
    [...document.querySelectorAll(".tui-btn")].map((button) => {
      const rect = button.getBoundingClientRect();
      return { w: rect.width, h: rect.height };
    }),
  );
  expect(boxes.length).toBe(6);
  for (const box of boxes) {
    expect(box.w).toBeGreaterThanOrEqual(44);
    expect(box.h).toBeGreaterThanOrEqual(44);
  }
  const hudButtons = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>(".hud-tr .btn-i")].map((button) => {
      const rect = button.getBoundingClientRect();
      return { label: button.getAttribute("aria-label") || "", w: rect.width, h: rect.height };
    }),
  );
  expect(hudButtons.length).toBe(2);
  for (const box of hudButtons) {
    expect(box.w, `${box.label} : largeur`).toBeGreaterThanOrEqual(44);
    expect(box.h, `${box.label} : hauteur`).toBeGreaterThanOrEqual(44);
  }
  const overflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  expect(overflow.sw).toBeLessThanOrEqual(overflow.cw + 1);

  const before = await engineState(page);
  const stick = await page.locator("#u-stick").boundingBox();
  expect(stick).not.toBeNull();
  const cx = stick!.x + stick!.width / 2;
  const cy = stick!.y + stick!.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 40, cy, { steps: 4 });
  await page.waitForTimeout(500);
  await page.mouse.up();
  await expect.poll(async () => (await engineState(page)).x, { timeout: 5000 }).toBeGreaterThan(before.x + 0.05);

  await page.locator('[data-code="KeyC"]').tap();
  await expect
    .poll(async () => page.evaluate(() => Boolean((window as unknown as { __hotteNoire?: { player?: { crouching?: boolean } } }).__hotteNoire?.player?.crouching)))
    .toBe(true);

  const readCoal = () => page.evaluate(() => Number((window as unknown as { __hotteNoire?: { counts?: { coal?: number } } }).__hotteNoire?.counts?.coal ?? 0));
  const coal = await readCoal();
  expect(coal).toBeGreaterThan(0);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 200, y: 320 }] });
  await page.waitForTimeout(400);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect.poll(readCoal, { timeout: 5000 }).toBeLessThan(coal);

  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
  await context.close();
});
