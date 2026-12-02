import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createFrameMeter } from "../game/frameMeter.ts";
import { FrameCounter } from "./FrameCounter.tsx";

describe("отладочный счётчик кадров", () => {
  it("короткая запись сохраняет все три показателя и доступную расшифровку", () => {
    const meter = createFrameMeter();
    meter.add(20);
    meter.add(40);
    const html = renderToStaticMarkup(createElement(FrameCounter, { frameMeter: meter }));
    expect(html).toContain("К/с 33/25 · 40 мс");
    expect(html).toContain(
      "Средняя частота 33, минимальная 25 кадров в секунду, худший кадр 40 миллисекунд",
    );
  });
});
