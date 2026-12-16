import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { startTrialBattle } from "../battle/trialBattle.ts";
import { BattleQueueChip } from "./BattleQueueChip.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("отряд в очереди боя", () => {
  it("называет отряд и сторону и показывает портрет при наличии файла", () => {
    vi.stubGlobal("BATTLE_ASSETS", ["units/slinger.png"]);
    const stack = startTrialBattle(1, "field").state.stacks.find(
      (item) => item.creature.id === "slinger",
    );
    if (stack === undefined) throw new Error("Пращник отсутствует");
    const html = renderToStaticMarkup(
      createElement(BattleQueueChip, { stack, active: true, onInspect: () => {} }),
    );
    expect(html).toContain("Рассмотреть: Пращник, сторона 1, 12");
    expect(html).toContain("battle-chip-active");
    expect(html).toContain("assets/battle/units/slinger.png");
  });

  it("сохраняет холодный селектор и количество для стороны противника", () => {
    vi.stubGlobal("BATTLE_ASSETS", []);
    const stack = startTrialBattle(1, "field").state.stacks.find((item) => item.side === 1);
    if (stack === undefined) throw new Error("отряд противника отсутствует");
    const html = renderToStaticMarkup(
      createElement(BattleQueueChip, { stack, active: false, onInspect: () => {} }),
    );
    expect(html).toContain('class="battle-chip battle-chip-1"');
    expect(html).toContain(`>${stack.count}</span>`);
  });

  it("без файла оставляет букву и количество", () => {
    vi.stubGlobal("BATTLE_ASSETS", []);
    const stack = startTrialBattle(1, "field").state.stacks.find(
      (item) => item.creature.id === "slinger",
    );
    if (stack === undefined) throw new Error("Пращник отсутствует");
    const html = renderToStaticMarkup(
      createElement(BattleQueueChip, { stack, active: false, onInspect: () => {} }),
    );
    expect(html).not.toContain("<img");
    expect(html).toContain(">П</span>");
    expect(html).toContain(">12</span>");
  });
});
