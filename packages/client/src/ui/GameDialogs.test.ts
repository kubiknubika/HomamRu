import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Ending } from "../game/view.ts";
import { GameDialogs, NO_OVERLAY } from "./GameDialogs.tsx";

function dialog(ending: Ending): string {
  return renderToStaticMarkup(
    createElement(GameDialogs, {
      overlay: NO_OVERLAY,
      ending,
      slowSave: false,
      mapIndex: 0,
      setOverlay: () => {},
      onNew: () => {},
      onTrial: () => {},
      onDump: () => {},
      onUpdates: () => {},
      onMultiplayer: () => {},
    }),
  );
}

describe("окно итога партии", () => {
  it("называет срок, а не уничтожение противника, для победы по сроку", () => {
    const html = dialog({ kind: "victory", days: 8, reason: "time" });
    expect(html).toContain("Победа");
    expect(html).toContain("Срок карты вышел.");
    expect(html).toContain("Дней в партии: 8");
    expect(html).not.toContain("У противника не осталось");
  });

  it("называет срок, а не гибель героя, для поражения по сроку", () => {
    const html = dialog({ kind: "defeat", reason: "time" });
    expect(html).toContain("Поражение");
    expect(html).toContain("Срок карты вышел.");
    expect(html).not.toContain("Герой погиб");
  });

  it("называет победителя в многопользовательской партии", () => {
    expect(dialog({ kind: "defeat", reason: "nothing", winner: 2 })).toContain("Победил игрок 3");
  });

  it("сохраняет прежние сообщения для исходов не по сроку", () => {
    expect(dialog({ kind: "victory", days: 5 })).toContain("У противника не осталось");
    expect(dialog({ kind: "defeat", reason: "townless" })).toContain("Семь дней без города.");
    expect(dialog({ kind: "defeat", reason: "nothing" })).toContain("Герой погиб, города нет.");
  });
});
