import { existsSync } from "node:fs";
import { expect, test } from "@playwright/test";

const music = Object.fromEntries(
  ["map", "town", "battle", "menu"].map((name) => {
    const file = ["mp3", "ogg", "wav"]
      .map((ext) => `music/${name}.${ext}`)
      .find((path) => existsSync(`packages/client/public/assets/audio/${path}`));
    return [name, file ?? null];
  }),
);
const clickEffect = ["ogg", "mp3", "wav"].some((ext) =>
  existsSync(`packages/client/public/assets/audio/effects/ui-click.${ext}`),
);

// Наблюдаем настоящие Web Audio-узлы, не подменяя звуки или игровые команды.
async function observeAudio(page) {
  await page.addInitScript(() => {
    const links = new WeakMap();
    const records = [];
    window.audioRecords = records;
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (destination, ...args) {
      links.set(this, destination);
      return connect.call(this, destination, ...args);
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      const record = { node: this, gain: links.get(links.get(this)), stopped: false };
      records.push(record);
      if (window.slowNextEffect && this.buffer?.duration < 5) {
        window.slowNextEffect = false;
        window.slowEffect = record;
        this.playbackRate.setValueAtTime(0.0001, this.context.currentTime);
      }
      this.addEventListener("ended", () => {
        record.stopped = true;
      });
      return start.apply(this, args);
    };
    const stop = AudioBufferSourceNode.prototype.stop;
    AudioBufferSourceNode.prototype.stop = function (...args) {
      const record = records.find((item) => item.node === this);
      if (record) record.stopped = true;
      return stop.apply(this, args);
    };
  });
}

async function activeMusic(page, expectedDurations) {
  return page.evaluate(
    (known) => {
      const groups = new Map();
      window.audioRecords.forEach(({ node, gain, stopped }, index) => {
        const duration = node.buffer?.duration;
        if (
          stopped ||
          gain === undefined ||
          duration === undefined ||
          !known.some((value) => Math.abs(value - duration) < 0.02)
        )
          return;
        if (!groups.has(gain)) {
          const samples = node.buffer.getChannelData(0);
          const fingerprint = [0.1, 0.25, 0.5, 0.75, 0.9]
            .map((n) => samples[Math.floor((samples.length - 1) * n)].toFixed(5))
            .join(",");
          groups.set(gain, { index, volume: gain.gain.value, duration, fingerprint });
        }
      });
      return [...groups.values()];
    },
    Object.values(expectedDurations).map((value) => value.duration),
  );
}

async function durations(page) {
  return page.evaluate(async (files) => {
    const context = new AudioContext();
    try {
      const values = {};
      for (const [name, file] of Object.entries(files)) {
        if (file !== null) {
          const response = await fetch(`assets/audio/${file}`);
          if (!response.ok) throw new Error(`audio ${file}: ${response.status}`);
          const buffer = await context.decodeAudioData(await response.arrayBuffer());
          const samples = buffer.getChannelData(0);
          values[name] = {
            duration: buffer.duration,
            fingerprint: [0.1, 0.25, 0.5, 0.75, 0.9]
              .map((n) => samples[Math.floor((samples.length - 1) * n)].toFixed(5))
              .join(","),
          };
        }
      }
      return values;
    } finally {
      await context.close();
    }
  }, music);
}

async function expectMusic(page, name, volume, expectedDurations) {
  if (music[name] === null) {
    await expect.poll(async () => (await activeMusic(page, expectedDurations)).length).toBe(0);
    return null;
  }
  await expect
    .poll(
      async () => {
        const tracks = await activeMusic(page, expectedDurations);
        return (
          tracks.length === 1 &&
          Math.abs(tracks[0].volume - volume) < 0.002 &&
          Math.abs(tracks[0].duration - expectedDurations[name].duration) < 0.02 &&
          tracks[0].fingerprint === expectedDurations[name].fingerprint
        );
      },
      { timeout: 30_000, message: `Живая музыка ${name} с громкостью ${volume}` },
    )
    .toBe(true);
  return (await activeMusic(page, expectedDurations))[0];
}

test("громкость и выключение применяются к живой музыке карты, города, боя и меню", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await observeAudio(page);
  await page.goto("", { waitUntil: "networkidle" });
  const expectedDurations = await durations(page);
  await page.getByRole("button", { name: "Меню", exact: true }).click();
  await page.getByRole("button", { name: "Настройки игры", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Настройки игры" });
  await settings.getByLabel("Музыка:", { exact: false }).fill("21");
  const map = await expectMusic(page, "map", 0.21, expectedDurations);
  await settings.getByLabel("Выключить музыку").check();
  const muted = await expectMusic(page, "map", 0, expectedDurations);
  if (map !== null) expect(muted.index).toBe(map.index);
  await settings.getByLabel("Выключить музыку").uncheck();
  await expectMusic(page, "map", 0.21, expectedDurations);
  await settings.getByRole("button", { name: "Готово", exact: true }).click();
  await page.getByRole("button", { name: "Вернуться в игру", exact: true }).click();
  await page.getByRole("button", { name: "Город", exact: true }).click();
  await expectMusic(page, "town", 0.21, expectedDurations);
  await page.getByRole("button", { name: "Настройки", exact: true }).click();
  await settings.getByLabel("Музыка:", { exact: false }).fill("42");
  const town = await expectMusic(page, "town", 0.42, expectedDurations);
  if (map !== null && town !== null) expect(town.index).not.toBe(map.index);
  await settings.getByLabel("Выключить эффекты").check();
  await settings.getByRole("button", { name: "Готово", exact: true }).click();
  await page.locator(".town").getByRole("button", { name: "Закрыть", exact: true }).click();
  await expectMusic(page, "map", 0.42, expectedDurations);
  await page.getByRole("button", { name: "Меню", exact: true }).click();
  await page.getByRole("button", { name: "Проверочный бой", exact: true }).click();
  const battle = await expectMusic(page, "battle", 0.42, expectedDurations);
  if (town !== null && battle !== null) expect(battle.index).not.toBe(town.index);
  await page.getByRole("button", { name: "Настройки игры", exact: true }).click();
  await expect(settings.getByLabel("Выключить эффекты")).toBeChecked();
  await settings.getByLabel("Музыка:", { exact: false }).fill("63");
  await expectMusic(page, "battle", 0.63, expectedDurations);
  await settings.getByRole("button", { name: "Готово", exact: true }).click();
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Настройки игры", exact: true }).click();
  await expect(settings.getByLabel("Музыка:", { exact: false })).toHaveValue("63");
  await expect(settings.getByLabel("Выключить эффекты")).toBeChecked();
  await expectMusic(page, "menu", 0.63, expectedDurations);
  expect(errors).toEqual([]);
});

test("громкость и выключение меняют уже играющий эффект", async ({ page }) => {
  test.skip(!clickEffect, "Необязательный ui-click отсутствует при сборке");
  await observeAudio(page);
  await page.goto("", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Меню", exact: true }).click();
  await page.getByRole("button", { name: "Настройки игры", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Настройки игры" });
  // Замедляем настоящий короткий эффект, чтобы проверить его до завершения.
  // AudioContext продолжает работать, а остальные звуки не подменяются.
  await page.evaluate(() => {
    window.slowNextEffect = true;
  });
  await settings.getByLabel("Выключить музыку").check();
  await expect.poll(() => page.evaluate(() => Boolean(window.slowEffect))).toBe(true);
  const volume = () =>
    page.evaluate(() => ({
      stopped: window.slowEffect.stopped,
      gain: window.slowEffect.gain.gain.value,
    }));
  expect((await volume()).gain).toBeCloseTo(0.7, 2);
  await settings.getByLabel("Эффекты:", { exact: false }).fill("31");
  expect(await volume()).toEqual({ stopped: false, gain: expect.closeTo(0.31, 2) });
  await settings.getByLabel("Выключить эффекты").check();
  expect(await volume()).toEqual({ stopped: false, gain: 0 });
  await settings.getByLabel("Выключить эффекты").uncheck();
  expect(await volume()).toEqual({ stopped: false, gain: expect.closeTo(0.31, 2) });
});

test("отказ записи звука сохраняет настройки только в текущем сеансе", async ({ page }) => {
  await observeAudio(page);
  await page.goto("", { waitUntil: "networkidle" });
  const expected = await durations(page);
  await page.getByRole("button", { name: "Меню", exact: true }).click();
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "homamru-audio-settings") throw new Error("denied");
      return original.call(this, key, value);
    };
  });
  await page.getByRole("button", { name: "Настройки игры", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Настройки игры" });
  await settings.getByLabel("Музыка:", { exact: false }).fill("24");
  await expect(settings.getByRole("alert")).toContainText("до закрытия игры");
  await expectMusic(page, "map", 0.24, expected);
  await settings.getByRole("button", { name: "Готово", exact: true }).click();
  await page.getByRole("button", { name: "Настройки игры", exact: true }).click();
  await expect(settings.getByLabel("Музыка:", { exact: false })).toHaveValue("24");
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Настройки игры", exact: true }).click();
  await expect(settings.getByLabel("Музыка:", { exact: false })).toHaveValue("40");
  await expectMusic(page, "menu", 0.4, expected);
});
