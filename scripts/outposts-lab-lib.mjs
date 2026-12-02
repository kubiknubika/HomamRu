// Только заранее заданные равные преобразования исходных застав; не меняет входные данные.
import { isDeepStrictEqual } from "node:util";

export const variants = ["gold-wood", "gold-ore", "split-militia"];
const rotate = ({ x, y }) => ({ x: 30 - y, y: x });
function orbit(x, y) {
  const result = [];
  for (let point = { x, y }, i = 0; i < 4; i++, point = rotate(point)) result.push(point);
  return result;
}
const gold = orbit(4, 8),
  wood = orbit(8, 2),
  ore = orbit(2, 10);
const at = (a, b) => a.x === b.x && a.y === b.y;
function singleMine(objects, pos, kind) {
  const found = objects.filter((o) => o.type === "mine" && at(o, pos));
  if (found.length !== 1 || found[0].kind !== kind) throw new Error("Неверная исходная шахта.");
  return found[0];
}
function assertVariant(variant) {
  if (!variants.includes(variant)) throw new Error("Неизвестный вариант.");
}
export function transformMap(original, variant) {
  assertVariant(variant);
  const map = structuredClone(original);
  if (map.id !== "four-outposts" || map.players.length !== 4 || !Array.isArray(map.objects))
    throw new Error("Нужны исходные заставы.");
  if (variant === "split-militia") {
    for (const [owner, player] of map.players.entries()) {
      const militia = player.hero.army.filter((stack) => stack.creature === "militia");
      const towns = map.objects.filter((o) => o.type === "town" && o.owner === owner);
      if (
        militia.length !== 1 ||
        militia[0].count !== 20 ||
        towns.length !== 1 ||
        (towns[0].garrison?.length ?? 0) !== 0
      )
        throw new Error("Неверная исходная армия или город.");
      militia[0].count = 10;
      towns[0].garrison = [{ creature: "militia", count: 10 }];
    }
  } else {
    const other = variant === "gold-wood" ? wood : ore,
      kind = variant === "gold-wood" ? "sawmill" : "ore-pit";
    for (const [index, position] of gold.entries()) {
      const a = singleMine(map.objects, position, "gold-mine"),
        b = singleMine(map.objects, other[index], kind);
      a.kind = kind;
      b.kind = "gold-mine";
    }
  }
  return map;
}
export function normalizeState(original, variant) {
  assertVariant(variant);
  const state = structuredClone(original);
  if (state.map?.id !== "four-outposts") throw new Error("Нужно состояние застав.");
  if (variant === "split-militia") {
    if (state.heroes.length !== 4 || state.objects.filter((o) => o.type === "town").length !== 4)
      throw new Error("Неверное начальное состояние.");
    for (const hero of state.heroes) {
      const militia = hero.army.filter((s) => s.creature === "militia");
      const towns = state.objects.filter((o) => o.type === "town" && o.owner === hero.owner);
      if (
        militia.length !== 1 ||
        militia[0].count !== 10 ||
        towns.length !== 1 ||
        !isDeepStrictEqual(towns[0].garrison, [{ creature: "militia", count: 10 }])
      )
        throw new Error("Неверная начальная армия.");
      militia[0].count = 20;
      towns[0].garrison = [];
    }
  } else {
    const other = variant === "gold-wood" ? wood : ore,
      kind = variant === "gold-wood" ? "sawmill" : "ore-pit";
    for (const [index, position] of gold.entries()) {
      const a = singleMine(state.objects, position, kind),
        b = singleMine(state.objects, other[index], "gold-mine");
      a.kind = "gold-mine";
      b.kind = kind;
    }
  }
  return state;
}
