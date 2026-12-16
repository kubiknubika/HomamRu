import { expect, test } from "@playwright/test";
import { denySaveReads, keys, recruitAndBuild } from "./save-helpers.js";
import { readFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const runCli = promisify(execFile);

async function triggerError(page, message = "diagnostic failure") {
  await page.evaluate((text) => {
    const error = new Error(text);
    window.dispatchEvent(new ErrorEvent("error", { error, message: error.message }));
  }, message);
  await expect(page.locator(".error-screen")).toBeVisible();
}

async function downloadedDump(page, saveAs) {
  const download = page.waitForEvent("download");
  await page.locator(".error-screen").getByRole("button", { name: "Сохранить дамп" }).click();
  const file = await download;
  if (saveAs) await file.saveAs(saveAs);
  return JSON.parse(await readFile(await file.path(), "utf8"));
}

// Только граница дополнений подменена; это не проверка на телефоне.
async function stubNative(page) {
  await page.addInitScript(() => {
    window.nativeDumpRequests = [];
    window.Capacitor = {
      PluginHeaders: [
        { name: "Filesystem", methods: [{ name: "writeFile", rtype: "promise" }] },
        { name: "Share", methods: [{ name: "share", rtype: "promise" }] },
      ],
      nativePromise(plugin, method, options) {
        return new Promise((resolve, reject) => {
          window.nativeDumpRequests.push({ plugin, method, options, resolve, reject });
        });
      },
    };
  });
}

test("дамп экрана ошибки содержит загруженную партию до продолжения", async ({
  page,
}, testInfo) => {
  await recruitAndBuild(page);
  const saves = await page.evaluate(
    (names) => names.map((name) => localStorage.getItem(name)),
    keys,
  );
  const records = saves.map((text) => JSON.parse(text.slice(text.indexOf("\n") + 1)));
  const newest = records[0].seq > records[1].seq ? records[0] : records[1];
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByRole("button", { name: "Продолжить", exact: true })).toBeVisible();
  await triggerError(page, "startup problem");
  const file = testInfo.outputPath("complete-dump.json");
  const dump = await downloadedDump(page, file);
  expect(dump.error.message).toContain("startup problem");
  expect(dump.game).not.toBeNull();
  expect(dump.game.commands).toEqual(newest.commands);
  expect(dump.state).toEqual(newest.state);
  const { stdout } = await runCli(process.execPath, ["packages/cli/src/main.ts", file]);
  expect(stdout).toContain("Итог: дамп воспроизведён.");
  expect(stdout).toContain(`Команд в партии: ${newest.commands.length}.`);
  expect(
    await page.evaluate((names) => names.map((name) => localStorage.getItem(name)), keys),
  ).toEqual(saves);
});

test("ошибка браузерной выгрузки с cancel видна, повтор очищает её", async ({ page }) => {
  await page.goto("", { waitUntil: "networkidle" });
  await triggerError(page);
  await page.evaluate(() => {
    window.originalCreateUrl = URL.createObjectURL;
    URL.createObjectURL = () => {
      throw new Error("download cancelled by policy");
    };
  });
  await page.locator(".error-screen").getByRole("button", { name: "Сохранить дамп" }).click();
  await expect(page.locator(".error-screen")).toContainText(
    "Не удалось сохранить дамп: download cancelled by policy",
  );
  await page.evaluate(() => {
    URL.createObjectURL = window.originalCreateUrl;
  });
  const dump = await downloadedDump(page);
  expect(dump.error.message).toContain("diagnostic failure");
  await expect(page.locator(".error-screen")).not.toContainText("Не удалось сохранить дамп");
});

test("временный URL освобождается при ошибке запуска загрузки", async ({ page }) => {
  await page.goto("", { waitUntil: "networkidle" });
  await triggerError(page);
  await page.evaluate(() => {
    window.dumpUrls = [];
    window.revokedUrls = [];
    const create = URL.createObjectURL;
    URL.createObjectURL = (blob) => {
      const url = create.call(URL, blob);
      if (blob.type === "application/json") window.dumpUrls.push(url);
      return url;
    };
    const revoke = URL.revokeObjectURL;
    URL.revokeObjectURL = (url) => {
      window.revokedUrls.push(url);
      revoke.call(URL, url);
    };
    HTMLAnchorElement.prototype.click = () => {
      throw new Error("click denied");
    };
  });
  await page.locator(".error-screen").getByRole("button", { name: "Сохранить дамп" }).click();
  await expect(page.locator(".error-screen")).toContainText(
    "Не удалось сохранить дамп: click denied",
  );
  const urls = await page.evaluate(() => ({ dumps: window.dumpUrls, revoked: window.revokedUrls }));
  expect(urls.dumps).toHaveLength(1);
  expect(urls.revoked).toContain(urls.dumps[0]);
});

test("экран ошибки не показывает запоздавший отказ старого экспорта", async ({ page }) => {
  await stubNative(page);
  await page.goto("", { waitUntil: "networkidle" });
  await triggerError(page);
  await page.evaluate(() => {
    window.androidBridge = {};
  });
  const button = page.locator(".error-screen").getByRole("button", { name: "Сохранить дамп" });
  await button.click();
  await button.click();
  await expect.poll(() => page.evaluate(() => window.nativeDumpRequests.length)).toBe(2);
  await page.evaluate(() => window.nativeDumpRequests[1].resolve({ uri: "file://dump" }));
  await expect.poll(() => page.evaluate(() => window.nativeDumpRequests.length)).toBe(3);
  const share = await page.evaluate(() => {
    const { plugin, method, options } = window.nativeDumpRequests[2];
    return { plugin, method, options };
  });
  expect(share.plugin).toBe("Share");
  expect(share.method).toBe("share");
  expect(share.options.files).toEqual(["file://dump"]);
  await page.evaluate(async () => {
    window.nativeDumpRequests[2].resolve({});
    await new Promise((resolve) => setTimeout(resolve, 0));
    window.nativeDumpRequests[0].reject(new Error("old failure"));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await expect(page.locator(".error-screen")).not.toContainText("Не удалось сохранить дамп");
});

for (const kind of ["write", "share", "cancel"]) {
  test(`отмена и ошибки телефонного экспорта: ${kind}`, async ({ page }) => {
    await stubNative(page);
    await page.goto("", { waitUntil: "networkidle" });
    await triggerError(page);
    await page.evaluate(() => {
      window.androidBridge = {};
    });
    await page.locator(".error-screen").getByRole("button", { name: "Сохранить дамп" }).click();
    await expect.poll(() => page.evaluate(() => window.nativeDumpRequests.length)).toBe(1);
    if (kind === "write") {
      await page.evaluate(() => window.nativeDumpRequests[0].reject(new Error("Share canceled")));
      await expect(page.locator(".error-screen")).toContainText(
        "Не удалось сохранить дамп: Share canceled",
      );
    } else {
      await page.evaluate(() => window.nativeDumpRequests[0].resolve({ uri: "file://dump" }));
      await expect.poll(() => page.evaluate(() => window.nativeDumpRequests.length)).toBe(2);
      await page.evaluate(
        (value) => window.nativeDumpRequests[1].reject(new Error(value)),
        kind === "cancel" ? "Share canceled" : "cancelled by policy",
      );
      if (kind === "share")
        await expect(page.locator(".error-screen")).toContainText(
          "Не удалось сохранить дамп: cancelled by policy",
        );
      else {
        await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 0)));
        await expect(page.locator(".error-screen")).not.toContainText("Не удалось сохранить дамп");
      }
    }
  });
}

test("частичный браузерный дамп не объявляется консолью воспроизведённым", async ({
  page,
}, testInfo) => {
  await page.goto("", { waitUntil: "networkidle" });
  await page.evaluate(
    (names) => names.forEach((name) => localStorage.setItem(name, "private save text")),
    keys,
  );
  await denySaveReads(page, 0);
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByText(/Сохранение есть, но прочитать его не удалось/)).toBeVisible();
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Сохранить дамп", exact: true }).click();
  const file = testInfo.outputPath("partial-dump.json");
  await (await downloaded).saveAs(file);
  let result;
  try {
    await runCli(process.execPath, ["packages/cli/src/main.ts", file]);
    throw new Error("консоль не должна объявлять дамп воспроизведённым");
  } catch (error) {
    result = error;
  }
  expect(result.code).toBe(1);
  expect(result.stdout).toContain("Текстов копий сохранения в дампе: 1.");
  expect(result.stdout).toContain("повтор невозможен");
  expect(result.stdout).toContain("Итог: дамп НЕ воспроизведён.");
  expect(result.stdout).not.toContain("private save text");
});

test("одновременные телефонные выгрузки используют разные временные файлы", async ({ page }) => {
  await stubNative(page);
  await page.goto("", { waitUntil: "networkidle" });
  await triggerError(page);
  await page.evaluate(() => {
    window.androidBridge = {};
    const OriginalDate = Date;
    window.Date = class extends OriginalDate {
      constructor() {
        super("2026-11-27T12:00:00.000Z");
      }
      static now() {
        return OriginalDate.now();
      }
    };
  });
  const button = page.locator(".error-screen").getByRole("button", { name: "Сохранить дамп" });
  await button.click();
  await button.click();
  await expect.poll(() => page.evaluate(() => window.nativeDumpRequests.length)).toBe(2);
  const requests = await page.evaluate(() =>
    window.nativeDumpRequests.map(({ plugin, method, options }) => ({ plugin, method, options })),
  );
  expect(requests.map((request) => [request.plugin, request.method])).toEqual([
    ["Filesystem", "writeFile"],
    ["Filesystem", "writeFile"],
  ]);
  expect(requests[0].options.path).not.toBe(requests[1].options.path);
  expect(requests[0].options.directory).toBe("CACHE");
  expect(JSON.parse(requests[0].options.data).error.message).toContain("diagnostic failure");
});

test("ошибка безопасно отображается, закрывается и не блокирует игру", async ({ page }) => {
  await page.goto("", { waitUntil: "networkidle" });
  await triggerError(page, "<img src=x onerror=alert(1)>");
  await expect(page.locator(".error-screen img")).toHaveCount(0);
  await expect(page.locator(".error-screen")).toContainText("<img src=x onerror=alert(1)>");
  await page.evaluate(() =>
    window.dispatchEvent(
      new PromiseRejectionEvent("unhandledrejection", {
        reason: "second error",
        promise: Promise.resolve(),
      }),
    ),
  );
  await expect(page.locator(".error-screen")).toHaveCount(1);
  await expect(page.locator(".error-screen")).not.toContainText("second error");
  await page.locator(".error-screen").getByRole("button", { name: "Закрыть" }).click();
  await expect(page.locator(".error-screen")).toHaveCount(0);
  await page.getByRole("button", { name: "Город", exact: true }).click();
  await expect(page.locator(".town")).toBeVisible();
  await triggerError(page, "new error");
  await expect(page.locator(".error-screen")).toContainText("new error");
});
