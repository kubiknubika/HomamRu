import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 1280, height: 720 }, hasTouch: true });

async function difference(page, first, second) {
  return page.evaluate(
    async ([left, right]) => {
      const a = new Image();
      const b = new Image();
      a.src = `data:image/png;base64,${left}`;
      b.src = `data:image/png;base64,${right}`;
      await Promise.all([a.decode(), b.decode()]);
      const canvas = document.createElement("canvas");
      canvas.width = a.width;
      canvas.height = a.height;
      const context = canvas.getContext("2d");
      context.drawImage(a, 0, 0);
      const pixelsA = context.getImageData(0, 0, canvas.width, canvas.height).data;
      context.drawImage(b, 0, 0);
      const pixelsB = context.getImageData(0, 0, canvas.width, canvas.height).data;
      let changed = 0;
      for (let i = 0; i < pixelsA.length; i += 4) {
        if (
          Math.abs(pixelsA[i] - pixelsB[i]) +
            Math.abs(pixelsA[i + 1] - pixelsB[i + 1]) +
            Math.abs(pixelsA[i + 2] - pixelsB[i + 2]) >
          60
        )
          changed++;
      }
      return changed / (canvas.width * canvas.height);
    },
    [first.toString("base64"), second.toString("base64")],
  );
}

for (const [name, movedFirst, movedSecond] of [
  ["увеличение одним пальцем", 500, 650],
  ["уменьшение двумя пальцами", 525, 575],
  ["сведение пальцев в одну точку", 500, 500],
]) {
  test(`первое движение щипка меняет изображение карты: ${name}`, async ({ page }) => {
    await page.goto("", { waitUntil: "networkidle" });
    await expect(page.getByText(/К\/с [1-9]/)).toBeVisible({ timeout: 30000 });
    const clip = { x: 220, y: 120, width: 800, height: 460 };
    const initial = await page.screenshot({ clip });
    await page.waitForTimeout(500);
    const stable = await page.screenshot({ clip });
    const idleDifference = await difference(page, initial, stable);
    const client = await page.context().newCDPSession(page);
    const first = { x: 500, y: 350, id: 1 };
    const second = { x: 600, y: 350, id: 2 };
    await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [first] });
    await client.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [first, second],
    });
    await client.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [
        { ...first, x: movedFirst },
        { ...second, x: movedSecond },
      ],
    });
    // Сравниваем только игровую область и допускаем обычные изменения кадров.
    await expect
      .poll(async () => difference(page, stable, await page.screenshot({ clip })), {
        timeout: 10000,
      })
      .toBeGreaterThan(Math.max(0.1, idleDifference + 0.08));
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await client.detach();
    await expect(page.getByText("Запас хода: 1000 из 1000", { exact: true })).toBeVisible();
  });
}

test("после щипка оставшийся палец перетаскивает карту", async ({ page }) => {
  await page.goto("", { waitUntil: "networkidle" });
  await expect(page.getByText(/К\/с [1-9]/)).toBeVisible({ timeout: 30000 });
  const clip = { x: 220, y: 120, width: 800, height: 460 };
  expect(await page.evaluate(() => document.elementFromPoint(300, 350)?.tagName)).toBe("CANVAS");
  await page.evaluate(() => {
    window.gestureEvents = [];
    for (const name of ["touchmove", "touchend"]) {
      document.addEventListener(
        name,
        (event) => {
          window.gestureEvents.push({
            name,
            changed: Array.from(event.changedTouches, (item) => item.identifier),
          });
        },
        { capture: true },
      );
    }
  });
  const initial = await page.screenshot({ clip });
  const client = await page.context().newCDPSession(page);
  const first = { x: 500, y: 350, id: 1 };
  const second = { x: 600, y: 350, id: 2 };
  await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [first] });
  await client.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [first, second],
  });
  await client.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [first, { ...second, x: 650 }],
  });
  await expect
    .poll(async () => difference(page, initial, await page.screenshot({ clip })), {
      timeout: 10000,
    })
    .toBeGreaterThan(0.1);
  const zoomed = await page.screenshot({ clip });
  await client.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [{ ...second, x: 650 }],
  });
  await client.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ ...first, x: 300 }],
  });
  const events = await page.evaluate(() => window.gestureEvents);
  expect(events.at(-2)).toEqual({ name: "touchend", changed: [2] });
  expect(events.at(-1)).toEqual({ name: "touchmove", changed: [1] });
  await expect
    .poll(async () => difference(page, zoomed, await page.screenshot({ clip })), { timeout: 10000 })
    .toBeGreaterThan(0.1);
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await client.detach();
  await expect(page.getByText("Запас хода: 1000 из 1000", { exact: true })).toBeVisible();
});
