// Наблюдение начала партии без изменения состояния и решений ИИ.
import {
  applyCommand,
  armyValue,
  chooseBattleCommand,
  chooseMapCommand,
  TURN_COMMAND_LIMIT,
} from "../packages/core/src/index.ts";

export function openingPlayerSnapshot(state, owner) {
  const player = state.players[owner];
  if (!player) throw new Error("Нет игрока");
  const heroes = state.heroes.filter((hero) => hero.owner === owner);
  const towns = state.objects.filter((object) => object.type === "town" && object.owner === owner);
  return {
    eliminated: player.eliminated,
    gold: player.resources.gold,
    mines: state.objects.filter((object) => object.type === "mine" && object.owner === owner)
      .length,
    towns: towns.length,
    hero: heroes.map((hero) => ({
      id: hero.id,
      x: hero.x,
      y: hero.y,
      army: armyValue(state, hero.army),
      atHome: towns.some((town) => town.x === hero.x && town.y === hero.y),
    })),
    garrison: towns.reduce((sum, town) => sum + armyValue(state, town.garrison), 0),
  };
}

// Снимки перед endTurn: после всех действий своего хода, но до начала хода следующего.
// Общий срез дня — перед endTurn последнего из оставшихся игроков, до нового дня и дохода.
export function traceOpening(initial, maxDays = 7) {
  let state = initial;
  let mapCommands = 0;
  let commandCount = 0;
  const turns = [];
  const days = [];
  const battles = [];
  const hires = [];
  const captures = [];
  while (state.outcome === null && state.day <= maxDays) {
    if (++commandCount > 100000) throw new Error("Слишком много команд");
    const command =
      state.battle === null ? chooseMapCommand(state) : chooseBattleCommand(state.battle.state);
    if (!command) throw new Error("Нет команды боя");
    const onMap = state.battle === null;
    if (command.type === "endTurn") {
      const owner = state.currentPlayer;
      turns.push({ day: state.day, owner, player: openingPlayerSnapshot(state, owner) });
      if (!state.players.some((player) => player.id > owner && !player.eliminated)) {
        days.push({
          day: state.day,
          players: state.players.map((player) => openingPlayerSnapshot(state, player.id)),
        });
      }
      mapCommands = 0;
    } else if (onMap && ++mapCommands > TURN_COMMAND_LIMIT) {
      throw new Error(`Ход игрока ${state.currentPlayer} не кончается`);
    }
    const result = applyCommand(state, command);
    if (!result.ok) throw new Error(`Команда ${command.type}: ${result.code}`);
    state = result.state;
    for (const event of result.events) {
      if (event.type === "battleStarted" && event.guardId === null) {
        const attacker = state.heroes.find((hero) => hero.id === event.heroId);
        const defender = state.heroes.find((hero) => hero.id === event.defenderHeroId);
        const town = state.objects.find(
          (object) => object.type === "town" && object.id === event.townId,
        );
        if (!attacker || (!defender && !town) || state.battle === null)
          throw new Error("Нет участников боя");
        battles.push({
          day: state.day,
          attacker: attacker.owner,
          defender: defender?.owner ?? town.owner,
          siege: state.battle.state.siege !== null,
        });
      }
      if (event.type === "heroHired") {
        const hero = state.heroes.find((item) => item.id === event.heroId);
        if (!hero) throw new Error("Нет нанятого героя");
        hires.push({
          day: state.day,
          owner: hero.owner,
          army: armyValue(state, event.army),
          cost: event.cost,
        });
      }
      if (event.type === "mineCaptured")
        captures.push({
          day: state.day,
          objectId: event.objectId,
          owner: event.owner,
          previousOwner: event.previousOwner,
        });
    }
  }
  return { state, turns, days, battles, hires, captures };
}
