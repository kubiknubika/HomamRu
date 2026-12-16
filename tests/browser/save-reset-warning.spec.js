import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { copies, denySaveReads, keys, recruitAndBuild } from "./save-helpers.js";

const warning =
  /Не удалось заменить обе копии сохранения.*После перезапуска может вернуться старая партия/;

for (const slot of [0, 1]) {
  test(`первая или вторая запись не удалась (${slot}): предупреждение и старое сохранение после перезапуска`, async ({
    page,
  }, testInfo) => {
    test.setTimeout(90_000);
    await recruitAndBuild(page);
    const before = await copies(page);
    const oldRecord = JSON.parse(before[slot === 0 ? 0 : 1].split("\n")[1]);
    await denySaveReads(page, -1);
    await page.reload({ waitUntil: "networkidle" });
    await page.evaluate((key) => {
      window.testSaveWriteDenied = key;
    }, keys[slot]);
    await page.getByRole("button", { name: "Новая игра", exact: true }).click();
    expect(await page.evaluate(() => window.testSaveWrites)).toEqual([]);
    await page.getByRole("button", { name: "Начать заново", exact: true }).click();
    const alert = page.locator(".dialog").filter({ hasText: warning });
    await expect(alert).toBeVisible();
    await expect(alert).toContainText("Попытка записи повторится после следующей игровой команды.");
    const download = page.waitForEvent("download");
    await alert.getByRole("button", { name: "Сохранить дамп", exact: true }).click();
    const file = await download;
    const path = testInfo.outputPath("new-game-dump.json");
    await file.saveAs(path);
    const dump = JSON.parse(await readFile(path, "utf8"));
    expect(dump.state.players[0].resources.gold).toBe(20000);
    expect(dump.state.players[0].resources.gold).not.toBe(
      oldRecord.state.players[0].resources.gold,
    );
    await expect(alert).toContainText(warning);
    await page.evaluate(() => {
      window.testSaveReadDenied = false;
    });
    const partial = await copies(page);
    expect(partial[1]).toEqual(before[1]);
    if (slot === 0) expect(partial[0]).toEqual(before[0]);
    else expect(partial[0]).not.toEqual(before[0]);
    await page.evaluate(() => sessionStorage.setItem("allow-save-read", "yes"));
    await page.reload({ waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Продолжить", exact: true }).click();
    await page.getByRole("button", { name: "Город", exact: true }).click();
    await expect(page.locator(".town-top .hud-resource-gold")).toContainText(
      String(oldRecord.state.players[0].resources.gold),
    );
    expect(await copies(page)).toEqual(partial);
  });
}

test("после полной замены следующий сбой показывает обычное предупреждение", async ({ page }) => {
  test.setTimeout(90_000);
  await recruitAndBuild(page);
  const old = await copies(page);
  await denySaveReads(page, -1);
  await page.reload({ waitUntil: "networkidle" });
  await page.evaluate((key) => {
    window.testSaveWriteDenied = key;
  }, keys[1]);
  await page.getByRole("button", { name: "Новая игра", exact: true }).click();
  await page.getByRole("button", { name: "Начать заново", exact: true }).click();
  await expect(page.getByText(warning)).toBeVisible();
  await page.getByRole("button", { name: "Закрыть", exact: true }).click();
  await page.evaluate(() => {
    window.testSaveReadDenied = false;
    window.testSaveWriteDenied = null;
  });
  await page.getByRole("button", { name: "Город", exact: true }).click();
  const town = page.locator(".town");
  const recruit = town.locator(".town-recruit").first();
  const hire = async () => {
    await recruit.getByRole("button", { name: "Больше", exact: true }).click();
    await recruit.getByRole("button", { name: "Нанять", exact: true }).click();
  };
  await hire();
  await expect.poll(async () => (await copies(page))[1]).not.toEqual(old[1]);
  const completed = await copies(page);
  await page.evaluate((key) => {
    window.testSaveWriteDenied = key;
  }, keys[0]);
  await hire();
  await expect(
    page.getByText("Не удалось записать сохранение. Игра продолжается без сохранения.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByText(warning)).toHaveCount(0);
  expect(await copies(page)).toEqual(completed);
  await page.evaluate(() => sessionStorage.setItem("allow-save-read", "yes"));
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Продолжить", exact: true }).click();
  await page.getByRole("button", { name: "Город", exact: true }).click();
  await expect(page.locator(".town-top .hud-resource-gold")).toContainText("19940");
});
