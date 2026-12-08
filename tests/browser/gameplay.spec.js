import { existsSync } from "node:fs";
import { expect, test } from "@playwright/test";

const fieldImages = [
  "obstacle",
  "force-field",
  "fire-wall",
  "quicksand",
  "mine",
  "wall",
  "wall-cracked",
  "gate",
  "gate-open",
  "moat",
  "tower",
].filter((id) => existsSync(`packages/client/public/assets/battle/field/${id}.png`)).length;

function collectErrors(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  return errors;
}

async function startBattle(page, siege = false) {
  await page.goto("", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Меню", exact: true }).click();
  await page
    .getByRole("button", { name: siege ? "Проверочная осада" : "Проверочный бой", exact: true })
    .click();
  await expect(page.getByRole("button", { name: "Ждать", exact: true })).toBeEnabled({
    timeout: 30_000,
  });
}

function journal(page) {
  return page.locator(".dialog").filter({ has: page.getByText("Журнал боя", { exact: true }) });
}

for (const viewport of [
  { width: 960, height: 540 },
  { width: 480, height: 320 },
  { width: 320, height: 320 },
]) {
  test.describe(`город ${viewport.width} × ${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true });

    test("найм, строительство и обмен сохраняются после перезагрузки", async ({ page }) => {
      const errors = collectErrors(page);
      await page.goto("", { waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Город", exact: true }).click();
      const town = page.locator(".town");
      const nav = town.getByRole("navigation", { name: "Разделы города" });
      const gold = town.locator(".town-top .hud-resource-gold");
      const wood = town.locator(".town-top .hud-resource-wood");
      const body = town.locator(".town-body");
      await expect(gold).toContainText("20000");
      await expect(nav.getByRole("button", { name: "Рынок", exact: true })).toHaveCount(0);
      await nav.getByRole("button", { name: "Наём", exact: true }).click();
      const recruit = body.locator(".town-recruit").first();
      await expect(recruit).toContainText("ждёт найма: 14");
      await recruit.getByRole("button", { name: "Больше", exact: true }).click();
      await expect(recruit).toContainText("Выбрано: 1");
      await recruit.getByRole("button", { name: "Нанять", exact: true }).click();
      await expect(recruit).toContainText("ждёт найма: 13");
      await expect(gold).toContainText("19940");
      const marketRow = body
        .locator(".town-row")
        .filter({ has: page.locator("b").getByText("Рынок", { exact: true }) });
      await marketRow.getByRole("button", { name: "Построить", exact: true }).click();
      await expect(gold).toContainText("19440");
      await expect(wood).toContainText("15");
      await nav.getByRole("button", { name: "Рынок", exact: true }).click();
      const market = body.locator('[data-town-section="market"]');
      await expect(market).toContainText("Курс: золото 2500 → дерево 1");
      await market.getByRole("button", { name: "Обменять", exact: true }).click();
      await expect(gold).toContainText("16940");
      await expect(wood).toContainText("16");
      expect(await town.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(
        true,
      );
      await town.getByRole("button", { name: "Закрыть", exact: true }).click();
      await page.reload({ waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Продолжить", exact: true }).click();
      await page.getByRole("button", { name: "Город", exact: true }).click();
      await expect(gold).toContainText("16940");
      await expect(wood).toContainText("16");
      await expect(nav.getByRole("button", { name: "Рынок", exact: true })).toBeVisible();
      await nav.getByRole("button", { name: "Наём", exact: true }).click();
      await expect(recruit).toContainText("ждёт найма: 13");
      expect(errors).toEqual([]);
    });
  });
}

for (const viewport of [
  { width: 960, height: 540 },
  { width: 480, height: 320 },
  { width: 320, height: 320 },
]) {
  test.describe(`бой ${viewport.width} × ${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true });

    test("справка не отменяет выбор заклинания; ожидание записано в журнал", async ({ page }) => {
      const errors = collectErrors(page);
      await startBattle(page);
      await page.locator(".battle-book").click();
      await page
        .locator(".magic-book-dialog")
        .getByRole("button", { name: /^Благословение —/ })
        .click();
      const status = page.locator(".battle-log-text");
      await expect(status).toContainText("Благословение: выберите цель");
      const help = page.getByRole("button", { name: "Обозначения", exact: true });
      await help.focus();
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog", { name: "Обозначения боя" });
      const nav = dialog.getByRole("navigation");
      await expect(dialog).toContainText("Скрытые чужие ловушки не раскрываются");
      await expect(dialog).toContainText("Зыбучие пески");
      const pictures = dialog.locator(".battle-legend-cell img");
      await expect(pictures).toHaveCount(fieldImages);
      await expect
        .poll(() =>
          pictures.evaluateAll((images) =>
            images.every(
              (image) =>
                image.complete &&
                image.naturalWidth > 0 &&
                new URL(image.src).pathname.startsWith("/demo/assets/battle/field/"),
            ),
          ),
        )
        .toBe(true);
      await nav.getByRole("button", { name: "Клетки", exact: true }).click();
      await expect(dialog.locator("#battle-legend-cells")).toBeVisible();
      await nav.getByRole("button", { name: "Отряды", exact: true }).click();
      await expect(dialog.locator("#battle-legend-rings")).toBeVisible();
      const close = dialog.getByRole("button", { name: "Закрыть", exact: true });
      await close.focus();
      await page.keyboard.press("Shift+Tab");
      await expect(nav.getByRole("button", { name: "Отряды", exact: true })).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(close).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(help).toBeFocused();
      await expect(status).toContainText("Благословение: выберите цель");
      await page.getByRole("button", { name: "Отмена", exact: true }).click();
      await page.getByRole("button", { name: "Ждать", exact: true }).click();
      await page.getByRole("button", { name: "Журнал", exact: true }).click();
      await expect(journal(page)).toContainText("Сокол (ваш) ждёт");
      await journal(page).getByRole("button", { name: "Закрыть", exact: true }).click();
      expect(errors).toEqual([]);
    });
  });
}

test("защита, отмена бегства и поражение в проверочном бою", async ({ page }) => {
  const errors = collectErrors(page);
  await startBattle(page);
  await page.getByRole("button", { name: "Защищаться", exact: true }).click();
  await page.getByRole("button", { name: "Журнал", exact: true }).click();
  await expect(journal(page)).toContainText("Сокол (ваш) защищается: защита +1");
  await journal(page).getByRole("button", { name: "Закрыть", exact: true }).click();
  const flee = page.getByRole("button", { name: "Бежать", exact: true });
  await expect(flee).toBeEnabled();
  await flee.click();
  await expect(page.getByText("Бой будет проигран, армия потеряна.")).toBeVisible();
  await page.getByRole("button", { name: "Остаться", exact: true }).click();
  await expect(flee).toBeEnabled();
  await flee.click();
  const confirm = page
    .locator(".dialog")
    .filter({ has: page.getByText("Бежать?", { exact: true }) });
  await confirm.getByRole("button", { name: "Бежать", exact: true }).click();
  const result = page
    .locator(".dialog")
    .filter({ has: page.getByText("Поражение", { exact: true }) });
  await expect(result).toContainText("Вы бежали с поля боя.");
  await expect(result).toContainText("Ваши потери");
  await expect(result).toContainText("Потери противника");
  await result.getByRole("button", { name: "Закрыть", exact: true }).click();
  await expect(page.getByRole("button", { name: "Город", exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("осада: справка доступна и бой продолжается", async ({ page }) => {
  const errors = collectErrors(page);
  await startBattle(page, true);
  await page.getByRole("button", { name: "Обозначения", exact: true }).click();
  const help = page.getByRole("dialog", { name: "Обозначения боя" });
  await expect(help).toContainText("Ров");
  await expect(help).toContainText("Закрытые ворота");
  await help.getByRole("button", { name: "Закрыть", exact: true }).click();
  await page.getByRole("button", { name: "Ждать", exact: true }).click();
  await page.getByRole("button", { name: "Журнал", exact: true }).click();
  await expect(journal(page)).not.toContainText("Ходов ещё не было.");
  expect(errors).toEqual([]);
});

test("ошибки рисунков боя не мешают справке и действиям", async ({ page }) => {
  const errors = collectErrors(page);
  await page.route("**/assets/battle/{field,units}/*.png", (route) =>
    route.fulfill({ status: 200, contentType: "image/png", body: "bad image" }),
  );
  await startBattle(page);
  await page.getByRole("button", { name: "Обозначения", exact: true }).click();
  const help = page.getByRole("dialog", { name: "Обозначения боя" });
  await expect(help).toContainText("Препятствие: пройти нельзя.");
  await expect(help.locator(".battle-legend-cell img")).toHaveCount(fieldImages);
  await expect
    .poll(() =>
      help
        .locator(".battle-legend-cell img")
        .evaluateAll((images) => images.every((image) => image.hidden)),
    )
    .toBe(true);
  await help.getByRole("button", { name: "Закрыть", exact: true }).click();
  await page.getByRole("button", { name: "Ждать", exact: true }).click();
  await page.getByRole("button", { name: "Журнал", exact: true }).click();
  await expect(journal(page)).toContainText("Сокол (ваш) ждёт");
  expect(errors).toEqual([]);
});
