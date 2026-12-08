import { expect } from "@playwright/test";

export const keys = ["homamru-save-0.txt", "homamru-save-1.txt"];

export async function recruitAndBuild(page) {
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

export async function copies(page) {
  return page.evaluate((names) => names.map((name) => localStorage.getItem(name)), keys);
}

export async function denySaveReads(page, failingSlot) {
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
