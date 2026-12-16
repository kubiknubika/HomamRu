import { existsSync, readdirSync } from "node:fs";
import { expect, test } from "@playwright/test";

const groups = ["music", "effects"];
const files = groups.flatMap((group) => {
  const directory = `packages/client/public/assets/audio/${group}`;
  return existsSync(directory)
    ? readdirSync(directory)
        .filter((name) => /\.(mp3|ogg|wav)$/.test(name))
        .map((name) => `${group}/${name}`)
    : [];
});

test("доступные аудиофайлы из production декодируются и не пусты", async ({ page }) => {
  await page.goto("", { waitUntil: "networkidle" });
  const result = await page.evaluate(async (names) => {
    const context = new AudioContext();
    try {
      const decoded = [];
      for (const name of names) {
        const response = await fetch(`assets/audio/${name}`);
        if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
        const audio = await context.decodeAudioData(await response.arrayBuffer());
        let peak = 0;
        for (let channel = 0; channel < audio.numberOfChannels; channel++) {
          const samples = audio.getChannelData(channel);
          for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
        }
        decoded.push({ name, duration: audio.duration, peak });
      }
      return decoded;
    } finally {
      await context.close();
    }
  }, files);
  expect(result).toHaveLength(files.length);
  for (const entry of result) {
    expect(entry.duration, entry.name).toBeGreaterThan(0.005);
    expect(Number.isFinite(entry.duration), entry.name).toBe(true);
    expect(entry.peak, entry.name).toBeGreaterThan(0);
  }
});

for (const failure of ["missing", "broken"]) {
  test(`при ${failure} аудио можно играть в городе и бою`, async ({ page }) => {
    const errors = [];
    const requests = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/assets/audio/**", (route) => {
      requests.push(new URL(route.request().url()).pathname);
      return failure === "missing"
        ? route.fulfill({ status: 404, body: "not found" })
        : route.fulfill({
            status: 200,
            contentType: "application/octet-stream",
            body: "bad audio",
          });
    });
    await page.goto("", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Город", exact: true }).click();
    const town = page.locator(".town");
    const recruit = town.locator(".town-recruit").first();
    await recruit.getByRole("button", { name: "Больше", exact: true }).click();
    await recruit.getByRole("button", { name: "Нанять", exact: true }).click();
    await expect(recruit).toContainText("ждёт найма: 13");
    await town.getByRole("button", { name: "Закрыть", exact: true }).click();
    await page.getByRole("button", { name: "Меню", exact: true }).click();
    await page.getByRole("button", { name: "Проверочный бой", exact: true }).click();
    const wait = page.getByRole("button", { name: "Ждать", exact: true });
    await expect(wait).toBeEnabled({ timeout: 30_000 });
    await wait.click();
    await page.getByRole("button", { name: "Журнал", exact: true }).click();
    await expect(
      page.locator(".dialog").filter({ has: page.getByText("Журнал боя", { exact: true }) }),
    ).toContainText("Сокол (ваш) ждёт");
    for (const name of ["music/map.mp3", "music/town.mp3", "music/battle.mp3"]) {
      if (files.includes(name)) expect(requests).toContain(`/demo/assets/audio/${name}`);
    }
    expect(errors).toEqual([]);
  });
}
