import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { startTrialBattle } from "../battle/trialBattle.ts";
import { BattleTurnLabel } from "./BattleTurn.tsx";

const state = startTrialBattle(1).state;
const player = state.stacks.find((stack) => stack.side === 0);
const opponent = state.stacks.find((stack) => stack.side === 1);
if (player === undefined || opponent === undefined) throw new Error("В проверочном бою нет сторон");

it("различает свой ход и ход противника оформлением, сохраняя подпись", () => {
  const ownTurn = renderToStaticMarkup(
    createElement(BattleTurnLabel, { active: player, playerSide: 0 }),
  );
  const enemyTurn = renderToStaticMarkup(
    createElement(BattleTurnLabel, { active: opponent, playerSide: 0 }),
  );
  const reverseView = renderToStaticMarkup(
    createElement(BattleTurnLabel, { active: opponent, playerSide: 1 }),
  );

  expect(ownTurn).toContain('class="battle-turn battle-turn-player"');
  expect(ownTurn).toContain(`Ваш ход: ${player.creature.name}`);
  expect(enemyTurn).toContain('class="battle-turn battle-turn-opponent"');
  expect(enemyTurn).toContain(`Ход врага: ${opponent.creature.name}`);
  expect(reverseView).toContain('class="battle-turn battle-turn-player"');
  expect(reverseView).toContain(`Ваш ход: ${opponent.creature.name}`);
});
