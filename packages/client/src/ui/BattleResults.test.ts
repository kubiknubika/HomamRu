import { isMachine } from "@homamru/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { startTrialBattle } from "../battle/trialBattle.ts";
import { BattleLosses, BattleRewards } from "./BattleResults.tsx";

afterEach(() => vi.unstubAllGlobals());
describe("оформление итога боя", () => {
  it("показывает оба списка, исходные и потерянные числа и правильные изображения", () => {
    vi.stubGlobal("BATTLE_ASSETS", ["units/militia.png", "units/slinger.png", "units/falcon.png"]);
    const initial = startTrialBattle(1, "field").state;
    const state = {
      ...initial,
      stacks: initial.stacks.map((s) => ({ ...s, count: Math.max(0, s.count - 2) })),
    };
    for (const side of [0, 1] as const) {
      const html = renderToStaticMarkup(
        createElement(BattleLosses, { state, side, mine: side === 0 }),
      );
      expect(html).toContain(side === 0 ? "Ваши потери" : "Потери противника");
      for (const stack of state.stacks.filter((s) => s.side === side && !isMachine(s))) {
        expect(html).toContain(`assets/battle/units/${stack.creature.id}.png`);
        expect(html).toContain(
          `${stack.creature.name}: ${stack.initialCount - stack.count} из ${stack.initialCount}`,
        );
      }
    }
  });
  it("бегство считает всю армию потерянной, без изображений видны буквы, техника не включена", () => {
    vi.stubGlobal("BATTLE_ASSETS", []);
    const initial = startTrialBattle(1, "siege").state;
    expect(initial.stacks.some(isMachine)).toBe(true);
    const state = {
      ...initial,
      result: { winner: 1 as const, reason: "fled" as const, losses: [] },
    };
    const html = renderToStaticMarkup(createElement(BattleLosses, { state, side: 0, mine: true }));
    for (const stack of state.stacks.filter((s) => s.side === 0 && !isMachine(s))) {
      expect(html).toContain(
        `${stack.creature.name}: ${stack.initialCount} из ${stack.initialCount}`,
      );
      expect(html).toContain(`>${stack.creature.name[0]}</span>`);
    }
    expect(html).not.toContain("<img");
    expect(html.match(/class="battle-loss-row"/g)).toHaveLength(
      state.stacks.filter((s) => s.side === 0 && !isMachine(s)).length,
    );
  });
  it("значок опыта не заменяет награду и строки уровней", () => {
    vi.stubGlobal("STAT_PICTURES", ["experience"]);
    const summary = { experience: 123, levels: ["Уровень 2: атака +1"], enemyHeroDefeated: false };
    const html = renderToStaticMarkup(createElement(BattleRewards, { summary }));
    expect(html).toContain("stat-experience.png");
    expect(html).toContain("Опыт: +123");
    expect(html).toContain(summary.levels[0]);
    expect(html).toContain('aria-hidden="true"');
  });
});
