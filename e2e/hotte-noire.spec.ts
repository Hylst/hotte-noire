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

test("partie, pause, sauvegarde des rangs et fin d'acte", async ({ page }) => {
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

  // Limite assumee : la fin d'acte est declenchee par l'API de debug, pas par
  // une infiltration complete. Le deplacement, la pause, le son et la
  // sauvegarde relue sont, eux, exerces pour de vrai.
  await page.evaluate(() => {
    const api = (window as unknown as { __hotteNoire: { finish: (kind: string) => void } }).__hotteNoire;
    api.finish("victory");
  });
  await expect(page.locator("#u-end")).toBeVisible();
  await expect(page.locator("#u-end-title")).toContainText("Nuit Sainte Corrompue");
  await expectAxeClean(page, "bilan 1440 x 900");
  const stored = await page.evaluate(() => localStorage.getItem("hotte-noire-best-v1"));
  expect(stored).toBeTruthy();
  const ranks = JSON.parse(stored!) as Array<string | null>;
  expect(ranks).toHaveLength(3);
  expect(["S", "A", "B"]).toContain(ranks[0]);

  await page.getByRole("button", { name: "Menu principal" }).click();
  await expect(page.locator("#u-menu")).toBeVisible();
  await expect(page.locator("#u-best-0")).toContainText("Meilleur rang");
  await page.reload();
  await expect(page.locator("#u-best-0")).toContainText("Meilleur rang");

  await page.evaluate(() => localStorage.setItem("hotte-noire-best-v1", "{broken"));
  await page.reload();
  await expect(page.locator("#u-menu")).toBeVisible();
  await expect(page.locator("#u-best-0")).toContainText("Jamais terminé");
  await page.evaluate(() => localStorage.setItem("hotte-noire-best-v1", "null"));
  await page.reload();
  await expect(page.locator("#u-best-0")).toContainText("Jamais terminé");
  await page.evaluate(() => localStorage.setItem("hotte-noire-best-v1", JSON.stringify({ 0: "S" })));
  await page.reload();
  await expect(page.locator("#u-menu")).toBeVisible();
  await expect(page.locator("#u-best-0")).toContainText("Jamais terminé");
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
  await expect(page.locator(".act-card")).toHaveCount(3);
  await expect(page.locator(".credits").first()).toBeVisible();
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
