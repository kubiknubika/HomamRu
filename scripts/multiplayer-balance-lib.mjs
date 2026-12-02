// Перестановки начальных сторон и подсчёт: один исход на партию, не на участника.
export function permutations(values) {
  if (values.length === 0) return [[]];
  return values.flatMap((value, index) =>
    permutations(values.filter((_, i) => i !== index)).map((rest) => [value, ...rest]),
  );
}

// order[номер игрока] — исходная позиция; ID, очередь и тип игроков назначаются заново.
export function assignSides(map, order) {
  const count = map.players.length;
  if (
    (count !== 3 && count !== 4) ||
    order.length !== count ||
    new Set(order).size !== count ||
    order.some((side) => !Number.isInteger(side) || side < 0 || side >= count)
  ) {
    throw new Error("Нужна перестановка сторон карты на три или четыре игрока.");
  }
  return {
    ...map,
    players: order.map((side) => ({ ...map.players[side], kind: "computer" })),
    objects: map.objects?.map((object) =>
      object.type === "town" ? { ...object, owner: order.indexOf(object.owner) } : object,
    ),
  };
}

export function summarize(count, games) {
  const byOrder = Array(count).fill(0);
  const bySide = Array(count).fill(0);
  const orderBySide = Array.from({ length: count }, () => Array(count).fill(0));
  for (const game of games) {
    if (
      !Number.isInteger(game.winner) ||
      game.winner < 0 ||
      game.winner >= count ||
      !Array.isArray(game.order) ||
      game.order.length !== count ||
      new Set(game.order).size !== count ||
      game.order.some((side) => !Number.isInteger(side) || side < 0 || side >= count)
    )
      throw new Error("Некорректный исход серии.");
    const side = game.order[game.winner];
    byOrder[game.winner] += 1;
    bySide[side] += 1;
    orderBySide[game.winner][side] += 1;
  }
  return {
    games: games.length,
    winsByOrder: byOrder,
    winsBySide: bySide,
    winsByOrderAndSide: orderBySide,
    byTime: games.filter((game) => game.byTime).length,
    meanDay:
      games.length === 0 ? null : games.reduce((sum, game) => sum + game.day, 0) / games.length,
  };
}
