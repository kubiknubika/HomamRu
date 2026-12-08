import { existsSync } from "node:fs";
import { expect, test } from "@playwright/test";

const settingsImageCount = ["music", "effects", "updates"].filter((name) =>
  existsSync(`packages/client/public/assets/ui/hud-setting-${name}.png`),
).length;

const sizes = [
  { width: 960, height: 540 },
  { width: 480, height: 320 },
  { width: 320, height: 320 },
];

async function openSettings(page) {
  await page.goto("", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Меню", exact: true }).click();
  const opener = page.getByRole("button", { name: "Настройки игры", exact: true });
  await opener.focus();
  await page.keyboard.press("Enter");
  return { opener, dialog: page.getByRole("dialog", { name: "Настройки игры" }) };
}

async function assertNoOverflow(dialog) {
  expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(
    true,
  );
}

async function assertHeadingVisible(dialog, toolbar, selector) {
  const heading = await dialog.locator(selector).boundingBox();
  const bar = await toolbar.boundingBox();
  const bounds = await dialog.boundingBox();
  expect(heading).not.toBeNull();
  expect(bar).not.toBeNull();
  expect(bounds).not.toBeNull();
  expect(heading.y).toBeGreaterThanOrEqual(bar.y + bar.height - 2);
  expect(heading.y + heading.height).toBeLessThanOrEqual(bounds.y + bounds.height + 2);
}

for (const viewport of sizes) {
  test.describe(`${viewport.width} × ${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true });

    test("настройки: переходы, сохранение и клавиатурный фокус", async ({ page }) => {
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const { opener, dialog } = await openSettings(page);
      const done = dialog.getByRole("button", { name: "Готово", exact: true });
      const nav = dialog.getByRole("navigation", { name: "Разделы настроек" });
      await expect(done).toBeFocused();
      await assertNoOverflow(dialog);
      for (const [name, id] of [
        ["Звук", "#settings-sound"],
        ["Ресурсы", "#settings-resources"],
        ["Обновления", "#settings-updates"],
      ]) {
        const button = nav.getByRole("button", { name, exact: true });
        const box = await button.boundingBox();
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
        await button.click();
        await assertHeadingVisible(dialog, dialog.locator(".settings-toolbar"), id);
      }
      await nav.getByRole("button", { name: "Звук", exact: true }).click();
      await dialog.getByLabel("Музыка:", { exact: false }).fill("27");
      await dialog.getByLabel("Эффекты:", { exact: false }).fill("39");
      await dialog.getByLabel("Выключить музыку").check();
      await dialog.getByLabel("Выключить эффекты").check();
      await dialog.getByLabel("FiveM — пиксельные").check();
      await dialog.getByLabel("Все новые, включая пробные", { exact: false }).check();
      await done.focus();
      await page.keyboard.press("Shift+Tab");
      await expect(dialog.locator('input[name="update-channel"]:checked')).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(done).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(opener).toBeFocused();
      await page.reload({ waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Настройки игры", exact: true }).click();
      await expect(dialog.getByLabel("Музыка:", { exact: false })).toHaveValue("27");
      await expect(dialog.getByLabel("Эффекты:", { exact: false })).toHaveValue("39");
      await expect(dialog.getByLabel("Выключить музыку")).toBeChecked();
      await expect(dialog.getByLabel("Выключить эффекты")).toBeChecked();
      await expect(dialog.getByLabel("FiveM — пиксельные")).toBeChecked();
      await expect(dialog.getByLabel("Все новые, включая пробные", { exact: false })).toBeChecked();
      await expect(dialog.locator("img.hud-art")).toHaveCount(settingsImageCount);
      await expect
        .poll(() =>
          dialog
            .locator("img.hud-art")
            .evaluateAll((images) =>
              images.every(
                (image) =>
                  image.complete &&
                  image.naturalWidth > 0 &&
                  new URL(image.src).pathname.startsWith("/demo/assets/"),
              ),
            ),
        )
        .toBe(true);
      expect(errors).toEqual([]);
    });

    test("обозначения: навигация, поиск и возврат к игре", async ({ page }) => {
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto("", { waitUntil: "networkidle" });
      const opener = page.getByRole("button", { name: "Обозначения", exact: true });
      await opener.focus();
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog", { name: "Обозначения", exact: true });
      const close = dialog.getByRole("button", { name: "Закрыть", exact: true });
      const nav = dialog.getByRole("navigation", { name: "Разделы обозначений карты" });
      await expect(close).toBeFocused();
      await assertNoOverflow(dialog);
      for (const [name, id] of [
        ["Объекты", "#map-legend-objects"],
        ["Ресурсы", "#map-legend-resources"],
        ["Путь", "#map-legend-path"],
        ["Количество", "#map-legend-count"],
        ["Существа", "#map-legend-creatures"],
        ["Управление", "#map-legend-controls"],
      ]) {
        await nav.getByRole("button", { name, exact: true }).click();
        await assertHeadingVisible(dialog, nav, id);
      }
      await nav.getByRole("button", { name: "Существа", exact: true }).click();
      const search = dialog.getByRole("searchbox", { name: "Поиск существа" });
      const list = dialog.locator(".map-legend-creatures li");
      const total = await list.count();
      expect(total).toBeGreaterThan(100);
      await search.fill("  ОПОЛЧЕНЕЦ  ");
      await expect(dialog.getByRole("status")).toContainText("Найдено: 1");
      await expect(list).toContainText(["О — Ополченец"]);
      await search.fill("неттакогосущества");
      await expect(dialog.getByRole("status")).toContainText("Найдено: 0");
      await expect(list).toHaveCount(0);
      await search.fill("");
      await expect(list).toHaveCount(total);
      await close.focus();
      await page.keyboard.press("Shift+Tab");
      await expect(search).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(close).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(opener).toBeFocused();
      await page.getByRole("button", { name: "Герой", exact: true }).click();
      await expect(page.locator(".hero-dialog")).toBeVisible();
      expect(errors).toEqual([]);
    });
  });
}

test("ошибки записи: предупреждения и прежние настройки", async ({ page }) => {
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (
        ["homamru-audio-settings", "homamru-resource-style", "homamru-update-channel"].includes(key)
      ) {
        throw new Error("storage denied");
      }
      return original.call(this, key, value);
    };
  });
  const { dialog } = await openSettings(page);
  await dialog.getByLabel("Музыка:", { exact: false }).fill("24");
  await expect(dialog.getByRole("alert").getByText(/Не удалось сохранить звук/)).toBeVisible();
  await dialog.getByLabel("FiveM — пиксельные").click();
  await expect(
    dialog.getByText("Не удалось сохранить выбор значков. Попробуйте ещё раз."),
  ).toBeVisible();
  await expect(dialog.getByLabel("Наши значки")).toBeChecked();
  await dialog.getByLabel("Все новые, включая пробные", { exact: false }).click();
  await expect(
    dialog.getByText("Не удалось сохранить выбор. Попробуйте ещё раз.", { exact: true }),
  ).toBeVisible();
  await expect(dialog.getByLabel("Обычные", { exact: false })).toBeChecked();
  await dialog.getByRole("button", { name: "Готово", exact: true }).click();
  await page.getByRole("button", { name: "Настройки игры", exact: true }).click();
  await expect(dialog.getByLabel("Музыка:", { exact: false })).toHaveValue("24");
});

for (const mode of ["missing", "broken"]) {
  test(`настройки: текст остаётся при ${mode} изображениях`, async ({ page }) => {
    await page.route("**/assets/ui/hud-setting-*.png", (route) =>
      mode === "missing"
        ? route.fulfill({ status: 404, body: "not found" })
        : route.fulfill({ status: 200, contentType: "image/png", body: "bad image" }),
    );
    const { dialog } = await openSettings(page);
    await expect(dialog.locator("img.hud-art")).toHaveCount(settingsImageCount);
    await expect
      .poll(() =>
        dialog
          .locator("img.hud-art")
          .evaluateAll((images) => images.every((image) => image.hidden)),
      )
      .toBe(true);
    await expect(dialog.getByText("Звук", { exact: true }).first()).toBeVisible();
    await expect(dialog.getByLabel("Музыка:", { exact: false })).toBeVisible();
    await dialog.getByRole("button", { name: "Готово", exact: true }).click();
    await expect(dialog).toBeHidden();
  });
}

test("обозначения: четыре игрока на многопользовательской карте", async ({ page }) => {
  await page.goto("", { waitUntil: "networkidle" });
  await page
    .locator("select.hud-map-switch")
    .selectOption({ label: "Карта: Четыре заставы (пробная)" });
  await page.getByRole("button", { name: "Начать заново", exact: true }).click();
  await expect(page.locator("select.hud-map-switch")).toHaveValue("5");
  await page.getByRole("button", { name: "Обозначения", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Обозначения", exact: true });
  await dialog.getByRole("button", { name: "Игроки", exact: true }).click();
  for (let number = 1; number <= 4; number++) {
    await expect(dialog.getByText(`Игрок ${number}`, { exact: false })).toBeVisible();
  }
});

test("обозначения: повреждённые изображения не скрывают справку", async ({ page }) => {
  await page.route("**/assets/{heroes,towns,guards,mines,terrain,piles}/*.png", (route) =>
    route.fulfill({ status: 200, contentType: "image/png", body: "bad image" }),
  );
  await page.goto("", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Обозначения", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Обозначения", exact: true });
  await expect
    .poll(() =>
      dialog.locator(".legend-art").evaluateAll((images) =>
        images.every((image) => {
          const picture = image.querySelector("img");
          return picture?.complete && (image.hidden || picture.naturalWidth === 0);
        }),
      ),
    )
    .toBe(true);
  await dialog.getByRole("button", { name: "Существа", exact: true }).click();
  await dialog.getByRole("searchbox", { name: "Поиск существа" }).fill("Ополченец");
  await expect(dialog.getByRole("status")).toContainText("Найдено: 1");
});

async function swipe(page, locator, vertical = false) {
  const box = await locator.boundingBox();
  const client = await page.context().newCDPSession(page);
  const x = box.x + box.width * (vertical ? 0.04 : 0.85);
  const y = box.y + box.height * 0.5;
  await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  for (let i = 1; i <= 10; i++) {
    await client.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [
        {
          x: vertical ? x : x - (box.width * 0.7 * i) / 10,
          y: vertical ? box.y + box.height * (0.8 - (0.6 * i) / 10) : y,
        },
      ],
    });
    await page.waitForTimeout(15);
  }
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await client.detach();
}

test("на узком экране справка прокручивается касаниями", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 320, height: 320 },
    hasTouch: true,
  });
  const page = await context.newPage();
  await page.goto("http://127.0.0.1:5279/demo/", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Обозначения", exact: true }).tap();
  const dialog = page.getByRole("dialog", { name: "Обозначения", exact: true });
  const nav = dialog.getByRole("navigation", { name: "Разделы обозначений карты" });
  await swipe(page, nav);
  await expect.poll(() => nav.evaluate((element) => element.scrollLeft)).toBeGreaterThan(20);
  await nav.getByRole("button", { name: "Существа", exact: true }).tap();
  const before = await dialog.evaluate((element) => element.scrollTop);
  await swipe(page, dialog, true);
  await expect.poll(() => dialog.evaluate((element) => element.scrollTop)).toBeGreaterThan(before);
  await dialog.getByRole("button", { name: "Закрыть", exact: true }).tap();
  await expect(dialog).toBeHidden();
  await context.close();
});
