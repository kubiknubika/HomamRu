import { expect, test } from "@playwright/test";
import { installNativeStorage } from "./native-storage-helpers.js";

async function launch(page) {
  await installNativeStorage(page, { deferUpdates: true });
  await page.goto("", { waitUntil: "networkidle" });
  await expect.poll(() => page.evaluate(() => window.updateRequests.length)).toBe(1);
  expect(await page.evaluate(() => window.updateRequests[0].options)).toEqual({
    channel: "stable",
  });
}

async function resolveCheck(page, index, available, buildId = "123abcd") {
  await page.evaluate(
    (data) =>
      window.updateRequests[data.index].resolve({
        available: data.available,
        buildId: data.buildId,
      }),
    { index, available, buildId },
  );
}

async function openSettings(page) {
  await page.getByRole("button", { name: "Меню", exact: true }).click();
  await page.getByRole("button", { name: "Настройки игры", exact: true }).click();
  return page.getByRole("dialog", { name: "Настройки игры" });
}

async function showUpdate(page) {
  await resolveCheck(page, 0, true);
  await expect(
    page.getByText("Новая сборка: 123abcd. Android попросит подтвердить установку."),
  ).toBeVisible();
}

test("повторная проверка не предлагает установку старой сборки во время запроса", async ({
  page,
}) => {
  await launch(page);
  await showUpdate(page);
  await page.getByRole("button", { name: "Проверить снова", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.updateRequests.length)).toBe(2);
  await expect(page.getByText("Проверяем обновления…")).toBeVisible();
  await expect(page.getByRole("button", { name: "Обновить", exact: true })).toHaveCount(0);
  await resolveCheck(page, 1, true, "456def0");
  await expect(
    page.getByText("Новая сборка: 456def0. Android попросит подтвердить установку."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Обновить", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.updateRequests.length)).toBe(3);
  expect(
    await page.evaluate(() => ({
      method: window.updateRequests[2].method,
      options: window.updateRequests[2].options,
    })),
  ).toEqual({ method: "install", options: { channel: "stable", buildId: "456def0" } });
});

test("отложенный ответ не открывает окно после выбора позже", async ({ page }) => {
  await launch(page);
  await showUpdate(page);
  await page.getByRole("button", { name: "Проверить снова", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.updateRequests.length)).toBe(2);
  await page.getByRole("button", { name: "Позже", exact: true }).click();
  await resolveCheck(page, 1, true, "456def0");
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 0)));
  await expect(page.getByText(/Новая сборка:/)).toHaveCount(0);
  await page.getByRole("button", { name: "Город", exact: true }).click();
  await expect(page.locator(".town")).toBeVisible();
});

test("сбой сети при запуске не мешает игре, ручная проверка сообщает результат", async ({
  page,
}) => {
  await launch(page);
  await page.evaluate(() => window.updateRequests[0].reject(new Error("offline")));
  const settings = await openSettings(page);
  const check = settings.getByRole("button", { name: "Проверить сейчас", exact: true });
  await check.click();
  await expect.poll(() => page.evaluate(() => window.updateRequests.length)).toBe(2);
  await page.evaluate(() => window.updateRequests[1].reject(new Error("offline")));
  await expect(settings.getByRole("status")).toHaveText(
    "Не удалось проверить обновления. Проверьте интернет и попробуйте ещё раз.",
  );
  await check.click();
  await expect.poll(() => page.evaluate(() => window.updateRequests.length)).toBe(3);
  await resolveCheck(page, 2, false);
  await expect(settings.getByRole("status")).toHaveText("Новых обновлений пока нет.");
  await settings.getByRole("button", { name: "Готово", exact: true }).click();
  await expect(page.getByText(/Новая сборка:/)).toHaveCount(0);
  expect(
    await page.evaluate(
      () => window.updateRequests.filter((request) => request.method === "install").length,
    ),
  ).toBe(0);
});

test("после ошибки повторной проверки нельзя установить устаревшую сборку", async ({ page }) => {
  await launch(page);
  await showUpdate(page);
  await page.getByRole("button", { name: "Проверить снова", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.updateRequests.length)).toBe(2);
  await page.evaluate(() => window.updateRequests[1].reject(new Error("offline")));
  await expect(
    page.getByText("Не удалось проверить обновления. Проверьте интернет и попробуйте ещё раз."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Обновить", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Проверить снова", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.updateRequests.length)).toBe(3);
  await resolveCheck(page, 2, true, "456def0");
  await expect(
    page.getByText("Новая сборка: 456def0. Android попросит подтвердить установку."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Обновить", exact: true })).toBeVisible();
});

test("смена канала игнорирует старый ответ и сохраняет выбор", async ({ page }) => {
  await launch(page);
  const settings = await openSettings(page);
  await settings.getByLabel("Все новые, включая пробные", { exact: false }).check();
  await expect.poll(() => page.evaluate(() => window.updateRequests.length)).toBe(2);
  expect(await page.evaluate(() => window.updateRequests[1].options)).toEqual({
    channel: "preview",
  });
  await resolveCheck(page, 1, false);
  await resolveCheck(page, 0, true, "7654321");
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 0)));
  await settings.getByRole("button", { name: "Готово", exact: true }).click();
  await expect(page.getByText(/Новая сборка:/)).toHaveCount(0);
  await page.reload({ waitUntil: "networkidle" });
  await expect.poll(() => page.evaluate(() => window.updateRequests.length)).toBe(1);
  expect(await page.evaluate(() => window.updateRequests[0].options)).toEqual({
    channel: "preview",
  });
  await resolveCheck(page, 0, true, "abcdef0");
  await expect(
    page.getByText("Новая сборка: abcdef0. Android попросит подтвердить установку."),
  ).toBeVisible();
  await expect(page.getByText(/Это может быть пробная версия/)).toBeVisible();
  await page.getByRole("button", { name: "Обновить", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.updateRequests.length)).toBe(2);
  expect(await page.evaluate(() => window.updateRequests[1].options)).toEqual({
    channel: "preview",
    buildId: "abcdef0",
  });
});

test("разрешение, ошибка и повтор установки не запускаются без нажатия", async ({ page }) => {
  await launch(page);
  await showUpdate(page);
  expect(await page.evaluate(() => window.updateRequests.length)).toBe(1);
  await page.getByRole("button", { name: "Обновить", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.updateRequests.length)).toBe(2);
  await expect(page.getByText("Скачивание обновления…")).toBeVisible();
  await expect(page.getByRole("button", { name: "Обновить", exact: true })).toHaveCount(0);
  await page.evaluate(() => window.updateRequests[1].resolve({ permissionRequired: true }));
  await expect(page.getByText(/Разрешите установку из этого источника/)).toBeVisible();
  await page.getByRole("button", { name: "Обновить", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.updateRequests.length)).toBe(3);
  await page.evaluate(() => window.updateRequests[2].reject(new Error("failed")));
  await expect(page.getByText(/Не удалось скачать обновление/)).toBeVisible();
  await page.getByRole("button", { name: "Обновить", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.updateRequests.length)).toBe(4);
  await page.evaluate(() => window.updateRequests[3].resolve({ permissionRequired: false }));
  await expect(page.getByText(/Подтвердите установку в окне Android/)).toBeVisible();
  expect(
    await page.evaluate(() =>
      window.updateRequests.slice(1).map(({ method, options }) => ({ method, options })),
    ),
  ).toEqual(
    Array.from({ length: 3 }, () => ({
      method: "install",
      options: { channel: "stable", buildId: "123abcd" },
    })),
  );
});

test("при двух ручных проверках поздний отказ старой не портит новый результат", async ({
  page,
}) => {
  await launch(page);
  await resolveCheck(page, 0, false);
  const settings = await openSettings(page);
  const check = settings.getByRole("button", { name: "Проверить сейчас", exact: true });
  await check.click();
  await expect.poll(() => page.evaluate(() => window.updateRequests.length)).toBe(2);
  await check.click();
  await expect.poll(() => page.evaluate(() => window.updateRequests.length)).toBe(3);
  await resolveCheck(page, 2, false);
  await expect(settings.getByRole("status")).toHaveText("Новых обновлений пока нет.");
  await page.evaluate(async () => {
    window.updateRequests[1].reject(new Error("late offline"));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await expect(settings.getByRole("status")).toHaveText("Новых обновлений пока нет.");
});

test("отмена предложения не запускает установку и не мешает игре", async ({ page }) => {
  await launch(page);
  await showUpdate(page);
  await page.getByRole("button", { name: "Позже", exact: true }).click();
  await expect(page.getByText(/Новая сборка:/)).toHaveCount(0);
  expect(
    await page.evaluate(
      () => window.updateRequests.filter((request) => request.method === "install").length,
    ),
  ).toBe(0);
  await page.getByRole("button", { name: "Город", exact: true }).click();
  await expect(page.locator(".town")).toBeVisible();
});

test("отказ сохранения канала не переключает проверку на пробные версии", async ({ page }) => {
  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "homamru-update-channel") throw new Error("storage denied");
      return setItem.call(this, key, value);
    };
  });
  await launch(page);
  await resolveCheck(page, 0, false);
  const settings = await openSettings(page);
  await settings.getByLabel("Все новые, включая пробные", { exact: false }).click();
  await expect(settings.getByRole("alert")).toHaveText(
    "Не удалось сохранить выбор. Попробуйте ещё раз.",
  );
  await expect(settings.getByLabel("Обычные", { exact: false })).toBeChecked();
  expect(await page.evaluate(() => window.updateRequests.length)).toBe(1);
  await settings.getByRole("button", { name: "Проверить сейчас", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.updateRequests.length)).toBe(2);
  expect(await page.evaluate(() => window.updateRequests[1].options)).toEqual({
    channel: "stable",
  });
});

test("двойное нажатие не запускает установщик дважды", async ({ page }) => {
  await launch(page);
  await showUpdate(page);
  await page.evaluate(() => {
    const button = [...document.querySelectorAll("button")].find(
      (element) => element.textContent === "Обновить",
    );
    button.click();
    button.click();
  });
  await expect.poll(() => page.evaluate(() => window.updateRequests.length)).toBe(2);
  expect(
    await page.evaluate(
      () => window.updateRequests.filter((request) => request.method === "install").length,
    ),
  ).toBe(1);
  await page.evaluate(() => window.updateRequests[1].reject(new Error("failed")));
  await expect(page.getByText(/Не удалось скачать обновление/)).toBeVisible();
  await page.getByRole("button", { name: "Обновить", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.updateRequests.length)).toBe(3);
});
