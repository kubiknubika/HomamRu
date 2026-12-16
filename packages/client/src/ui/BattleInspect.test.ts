import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { describeStack, describeStackParts } from "../battle/battleLog.ts";
import { startTrialBattle } from "../battle/trialBattle.ts";
import { BattleInspect, BattleInspectDetails } from "./BattleInspect.tsx";

afterEach(() => vi.unstubAllGlobals());

describe("подробности отряда", () => {
  it("показывают все прежние характеристики, эффекты и корректные значки", () => {
    vi.stubGlobal("BATTLE_ASSETS", ["units/slinger.png"]);
    vi.stubGlobal("SPELL_PICTURES", ["bless", "slow"]);
    const state = startTrialBattle(1).state;
    const initial = state.stacks.find((stack) => stack.creature.id === "slinger");
    if (initial === undefined) throw new Error("нет пращника");
    const stack = {
      ...initial,
      effects: [
        {
          spell: "bless",
          name: "Благословение",
          effect: "maxDamage" as const,
          value: 0,
          school: null,
          negative: false,
          rounds: 2,
        },
        {
          spell: "slow",
          name: "Замедление",
          effect: "speedPercent" as const,
          value: 75,
          school: null,
          negative: true,
          rounds: 1,
        },
      ],
    };
    const parts = describeStackParts(state, stack);
    expect(parts.join(" · ")).toBe(describeStack(state, stack));
    const html = renderToStaticMarkup(createElement(BattleInspectDetails, { state, stack }));
    for (const part of parts) expect(html).toContain(part);
    expect(html).toContain("Благословение (2), Замедление (1)");
    expect(html).toContain("assets/ui/spell-bless.png");
    expect(html).toContain("assets/ui/spell-slow.png");
    expect(html).toContain("assets/battle/units/slinger.png");
    expect(html).toContain('aria-hidden="true"');
    const card = renderToStaticMarkup(createElement(BattleInspect, { state, stack }));
    expect(card).toContain('class="battle-inspected battle-inspected-0"');
    expect(card).toContain("Подробнее");
    expect(card).not.toContain("Отряд в бою");
    const opponent = state.stacks.find((candidate) => candidate.side === 1);
    if (opponent === undefined) throw new Error("нет отряда противника");
    const opponentCard = renderToStaticMarkup(
      createElement(BattleInspect, { state, stack: opponent }),
    );
    expect(opponentCard).toContain('class="battle-inspected battle-inspected-1"');
  });

  it("сохраняют характеристики и буквенный портрет без картинок, в том числе катапульты", () => {
    vi.stubGlobal("BATTLE_ASSETS", []);
    vi.stubGlobal("SPELL_PICTURES", []);
    const state = startTrialBattle(1, "siege").state;
    const stack = state.stacks.find((item) => item.id === "ac");
    if (stack === undefined) throw new Error("нет катапульты");
    const html = renderToStaticMarkup(createElement(BattleInspectDetails, { state, stack }));
    expect(html).not.toContain("<img");
    expect(html).toContain(">К</span>");
    expect(html).toContain(describeStack(state, stack));
    expect(html).toContain("Не ходит и не отвечает на удар.");
  });
});
