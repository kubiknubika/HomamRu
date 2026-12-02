// Восстанавливает общий момент развилки по обычным командам ИИ и проверяет сохранённое движение.
import {
  applyCommand,
  chooseBattleCommand,
  chooseMapCommand,
  createGame,
} from "../packages/core/src/index.ts";
import { assignSides } from "./multiplayer-balance-lib.mjs";

export function recoverHomeBranch(map, content, entry) {
  if (entry.alternative === null) throw new Error("Нет применимого возвращения");
  const created = createGame(assignSides(map, entry.order), entry.seed, content);
  if (!created.ok) throw new Error(JSON.stringify(created.errors));
  let state = created.state;
  let battle = null;
  let reached = false;
  for (let n = 0; n < 20000 && state.outcome === null; n += 1) {
    const command =
      state.battle === null ? chooseMapCommand(state) : chooseBattleCommand(state.battle.state);
    if (!command) throw new Error("Нет команды");
    const applied = applyCommand(state, command);
    if (!applied.ok) throw new Error(applied.message);
    const start = applied.events.find(
      (event) =>
        event.type === "battleStarted" && event.guardId === null && event.defenderHeroId !== null,
    );
    if (start && battle === null) {
      const attacker = state.heroes.find((hero) => hero.id === start.heroId);
      const defender = state.heroes.find((hero) => hero.id === start.defenderHeroId);
      if (!attacker || !defender) throw new Error("Нет участников боя");
      battle = {
        day: state.day,
        attacker: attacker.owner,
        defender: defender.owner,
        heroId: attacker.id,
      };
    }
    if (battle && applied.events.some((event) => event.type === "battleFinished")) {
      state = applied.state;
      reached = true;
      break;
    }
    state = applied.state;
  }
  if (!reached || JSON.stringify(battle) !== JSON.stringify(entry.firstBattle))
    throw new Error("Бой не совпал с сохранённым");
  if (JSON.stringify(chooseMapCommand(state)) !== JSON.stringify(entry.ordinary))
    throw new Error("Команда ИИ не совпала");
  const forced = applyCommand(state, entry.command);
  if (!forced.ok || forced.state.battle !== null)
    throw new Error("Возвращение не принято или начался бой");
  const hero = forced.state.heroes.find((item) => item.id === battle.heroId);
  if (
    !hero ||
    hero.x !== entry.home.x ||
    hero.y !== entry.home.y ||
    !forced.state.objects.some(
      (town) =>
        town.type === "town" && town.owner === hero.owner && town.x === hero.x && town.y === hero.y,
    )
  )
    throw new Error("Возвращение не привело в свой город");
  return { state, returned: forced.state, battle };
}
