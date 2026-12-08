import { expect, test } from "@playwright/test";

const keys = ["homamru-save-0.txt", "homamru-save-1.txt"];

async function recruitAndBuild(page) {
  await page.goto("", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Город", exact: true }).click();
  const town = page.locator(".town");
  const recruit = town.locator(".town-recruit").first();
  await recruit.getByRole("button", { name: "Больше", exact: true }).click();
  await recruit.getByRole("button", { name: "Нанять", exact: true }).click();
  await expect(town.locator(".town-top .hud-resource-gold")).toContainText("19940");
  const market = town
    .locator(".town-row")
    .filter({ has: page.locator("b").getByText("Рынок", { exact: true }) });
  await market.getByRole("button", { name: "Построить", exact: true }).click();
  await expect(town.locator(".town-top .hud-resource-gold")).toContainText("19440");
  await expect
    .poll(() => page.evaluate((names) => names.map((name) => localStorage.getItem(name)), keys))
    .not.toContain(null);
}

async function copies(page) {
  return page.evaluate((names) => names.map((name) => localStorage.getItem(name)), keys);
}

function sequence(text) {
  return JSON.parse(text.slice(text.indexOf("\n") + 1)).seq;
}

test("новая игра с экрана запуска требует подтверждения; отмена сохраняет партию", async ({
  page,
}) => {
  await recruitAndBuild(page);
  const before = await copies(page);
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Новая игра", exact: true }).click();
  await expect(page.getByText("Начать новую игру? Текущая партия будет потеряна.")).toBeVisible();
  expect(await copies(page)).toEqual(before);
  await page.getByRole("button", { name: "Отмена", exact: true }).click();
  await page.getByRole("button", { name: "Продолжить", exact: true }).click();
  await page.getByRole("button", { name: "Город", exact: true }).click();
  await expect(page.locator(".town-top .hud-resource-gold")).toContainText("19440");
  await expect(
    page
      .getByRole("navigation", { name: "Разделы города" })
      .getByRole("button", { name: "Рынок", exact: true }),
  ).toBeVisible();
  expect(await copies(page)).toEqual(before);
});

test("повреждённая свежая копия: загрузка предыдущей без потери её данных", async ({ page }) => {
  await recruitAndBuild(page);
  const before = await copies(page);
  const newest = sequence(before[0]) > sequence(before[1]) ? 0 : 1;
  const older = 1 - newest;
  expect(Math.abs(sequence(before[0]) - sequence(before[1]))).toBe(1);
  await page.evaluate(({ key }) => localStorage.setItem(key, "broken checksum"), {
    key: keys[newest],
  });
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByText("Сохранение повреждено. Продолжить партию нельзя.")).toHaveCount(0);
  await page.getByRole("button", { name: "Продолжить", exact: true }).click();
  await page.getByRole("button", { name: "Город", exact: true }).click();
  await expect(page.locator(".town-top .hud-resource-gold")).toContainText("19940");
  await expect(
    page
      .getByRole("navigation", { name: "Разделы города" })
      .getByRole("button", { name: "Рынок", exact: true }),
  ).toHaveCount(0);
  const after = await copies(page);
  expect(after[older]).toEqual(before[older]);
  expect(after[newest]).toBe("broken checksum");
});

test("две повреждённые копии не стираются при запуске", async ({ page }) => {
  await page.goto("", { waitUntil: "networkidle" });
  await page.evaluate(
    (names) => names.forEach((name, index) => localStorage.setItem(name, `broken ${index}`)),
    keys,
  );
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByText("Сохранение повреждено. Продолжить партию нельзя.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Продолжить", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Новая игра", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Сохранить дамп", exact: true })).toBeVisible();
  expect(await copies(page)).toEqual(["broken 0", "broken 1"]);
});

async function denySaveReads(page, failingSlot) {
  await page.addInitScript(
    ({ names, failingSlot: slotToFail }) => {
      window.testSaveReadDenied = sessionStorage.getItem("allow-save-read") !== "yes";
      window.testSaveWrites = [];
      const read = Storage.prototype.getItem;
      const write = Storage.prototype.setItem;
      Storage.prototype.getItem = function (key) {
        if (
          window.testSaveReadDenied &&
          names.includes(key) &&
          (slotToFail === -1 || key === names[slotToFail])
        )
          throw new Error("read denied");
        return read.call(this, key);
      };
      Storage.prototype.setItem = function (key, value) {
        if (names.includes(key)) {
          window.testSaveWrites.push(key);
          if (window.testSaveWriteDenied === key) throw new Error("write denied");
        }
        return write.call(this, key, value);
      };
    },
    { names: keys, failingSlot },
  );
}

for (const failingSlot of [-1, 0, 1]) {
  test(`отказ чтения ${failingSlot}: подтверждение, отмена и повтор сохраняют копии`, async ({
    page,
  }) => {
    await recruitAndBuild(page);
    const before = await copies(page);
    await denySaveReads(page, failingSlot);
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByText(/Сохранение есть, но прочитать его не удалось/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Продолжить", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Новая игра", exact: true }).click();
    await expect(page.getByText("Начать новую игру? Текущая партия будет потеряна.")).toBeVisible();
    expect(await page.evaluate(() => window.testSaveWrites)).toEqual([]);
    await page.getByRole("button", { name: "Отмена", exact: true }).click();
    await expect(page.getByText(/Сохранение есть, но прочитать его не удалось/)).toBeVisible();
    await page.evaluate(() => {
      window.testSaveReadDenied = false;
    });
    expect(await copies(page)).toEqual(before);
    await page.getByRole("button", { name: "Прочитать ещё раз", exact: true }).click();
    await page.getByRole("button", { name: "Продолжить", exact: true }).click();
    await page.getByRole("button", { name: "Город", exact: true }).click();
    await expect(page.locator(".town-top .hud-resource-gold")).toContainText("19440");
    expect(await page.evaluate(() => window.testSaveWrites)).toEqual([]);
    expect(await copies(page)).toEqual(before);
  });
}

test("отказ записи: предупреждение показывается один раз, игра продолжается", async ({ page }) => {
  await page.addInitScript((names) => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (names.includes(key)) throw new Error("write denied");
      return write.call(this, key, value);
    };
  }, keys);
  await page.goto("", { waitUntil: "networkidle" });
  const warning = page.getByText(
    "Не удалось записать сохранение. Игра продолжается без сохранения.",
  );
  await expect(warning).toBeVisible();
  await page.getByRole("button", { name: "Закрыть", exact: true }).click();
  await page.getByRole("button", { name: "Город", exact: true }).click();
  const town = page.locator(".town");
  const recruit = town.locator(".town-recruit").first();
  await recruit.getByRole("button", { name: "Больше", exact: true }).click();
  await recruit.getByRole("button", { name: "Нанять", exact: true }).click();
  await expect(town.locator(".town-top .hud-resource-gold")).toContainText("19940");
  await expect(warning).toHaveCount(0);
  expect(await copies(page)).toEqual([null, null]);
});

test("при отказе чтения новая партия создаётся только после подтверждения", async ({ page }) => {
  await recruitAndBuild(page);
  const before = await copies(page);
  await denySaveReads(page, -1);
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByText(/Сохранение есть, но прочитать его не удалось/)).toBeVisible();
  await page.getByRole("button", { name: "Новая игра", exact: true }).click();
  await expect(page.getByText("Начать новую игру? Текущая партия будет потеряна.")).toBeVisible();
  expect(await page.evaluate(() => window.testSaveWrites)).toEqual([]);
  await page.evaluate(() => {
    window.testSaveReadDenied = false;
  });
  expect(await copies(page)).toEqual(before);
  await page.getByRole("button", { name: "Начать заново", exact: true }).click();
  await page.getByRole("button", { name: "Город", exact: true }).click();
  await expect(page.locator(".town-top .hud-resource-gold")).toContainText("20000");
  await expect.poll(() => page.evaluate(() => window.testSaveWrites.length)).toBeGreaterThan(0);
  const after = await copies(page);
  expect(after[0]).not.toEqual(before[0]);
  await page.evaluate(() => sessionStorage.setItem("allow-save-read", "yes"));
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Продолжить", exact: true }).click();
  await page.getByRole("button", { name: "Город", exact: true }).click();
  await expect(page.locator(".town-top .hud-resource-gold")).toContainText("20000");
});

test("ошибка второй записи при замене предупреждает; следующая команда завершает замену", async ({
  page,
}) => {
  await recruitAndBuild(page);
  const before = await copies(page);
  await denySaveReads(page, -1);
  await page.reload({ waitUntil: "networkidle" });
  await page.evaluate((key) => {
    window.testSaveWriteDenied = key;
  }, keys[1]);
  await page.getByRole("button", { name: "Новая игра", exact: true }).click();
  await page.getByRole("button", { name: "Начать заново", exact: true }).click();
  await expect(
    page.getByText("Не удалось записать сохранение. Игра продолжается без сохранения."),
  ).toBeVisible();
  await page.evaluate(() => {
    window.testSaveReadDenied = false;
  });
  const partial = await copies(page);
  expect(partial[0]).not.toEqual(before[0]);
  expect(partial[1]).toEqual(before[1]);
  await page.getByRole("button", { name: "Закрыть", exact: true }).click();
  await page.evaluate(() => {
    window.testSaveWriteDenied = null;
  });
  await page.getByRole("button", { name: "Город", exact: true }).click();
  const town = page.locator(".town");
  const recruit = town.locator(".town-recruit").first();
  await recruit.getByRole("button", { name: "Больше", exact: true }).click();
  await recruit.getByRole("button", { name: "Нанять", exact: true }).click();
  await expect(town.locator(".town-top .hud-resource-gold")).toContainText("19940");
  await expect.poll(async () => (await copies(page))[1]).not.toEqual(before[1]);
  await page.evaluate(() => sessionStorage.setItem("allow-save-read", "yes"));
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Продолжить", exact: true }).click();
  await page.getByRole("button", { name: "Город", exact: true }).click();
  await expect(page.locator(".town-top .hud-resource-gold")).toContainText("19940");
  await expect(
    page
      .getByRole("navigation", { name: "Разделы города" })
      .getByRole("button", { name: "Рынок", exact: true }),
  ).toHaveCount(0);
});
