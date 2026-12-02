// Однократная диагностическая развилка, не правило компьютера.
import { applyCommand, guardWatching } from "../packages/core/src/index.ts";
import { findOpponentPath } from "../packages/core/src/pathfinding.ts";

export function mineRoundTrip(state) {
  const owner = state.currentPlayer;
  const hero = state.heroes.find((item) => item.owner === owner);
  if (state.battle !== null || state.outcome !== null || !hero) return null;
  const home = state.objects.find(
    (object) =>
      object.type === "town" &&
      object.owner === owner &&
      object.x === hero.x &&
      object.y === hero.y,
  );
  if (!home) return null;
  const targets = state.objects
    .filter(
      (object) =>
        object.type === "mine" &&
        object.owner === null &&
        !guardWatching(state, object.x, object.y),
    )
    .flatMap((mine) => {
      const path = findOpponentPath(state, hero.id, mine);
      return path.found && path.steps.length > 0 && path.steps.length === path.stepsToday
        ? [{ mine, path }]
        : [];
    })
    .toSorted((a, b) => a.path.cost - b.path.cost || a.mine.x - b.mine.x || a.mine.y - b.mine.y);
  for (const { mine, path } of targets) {
    const outward = { type: "moveHero", player: owner, heroId: hero.id, path: path.steps };
    const moved = applyCommand(state, outward);
    if (
      !moved.ok ||
      moved.state.battle !== null ||
      moved.state.outcome !== null ||
      !moved.events.some(
        (event) =>
          event.type === "mineCaptured" && event.objectId === mine.id && event.owner === owner,
      )
    )
      continue;
    const back = findOpponentPath(moved.state, hero.id, home);
    if (!back.found || !back.steps.length || back.steps.length !== back.stepsToday) continue;
    const returning = { type: "moveHero", player: owner, heroId: hero.id, path: back.steps };
    const returned = applyCommand(moved.state, returning);
    if (!returned.ok || returned.state.battle !== null || returned.state.outcome !== null) continue;
    const arrived = returned.state.heroes.find((item) => item.id === hero.id);
    if (arrived?.x !== home.x || arrived.y !== home.y) continue;
    return {
      mine: mine.id,
      home: { x: home.x, y: home.y },
      outward,
      returning,
      state: returned.state,
    };
  }
  return null;
}
