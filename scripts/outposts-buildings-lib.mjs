// Три стартовые постройки, добавленные одинаково в каждый город застав.
import { isDeepStrictEqual } from "node:util";
export const variants = ["town-hall", "slinger-range", "citadel"];
const originalBuildings = ["tavern", "fort", "militia-yard"];
function validVariant(variant) {
  if (!variants.includes(variant)) throw new Error("Неизвестная постройка.");
}
export function transformMap(original, variant) {
  validVariant(variant);
  if (
    original.id !== "four-outposts" ||
    original.players.length !== 4 ||
    !Array.isArray(original.objects)
  )
    throw new Error("Нужна карта застав.");
  const map = structuredClone(original),
    towns = map.objects.filter((o) => o.type === "town");
  if (towns.length !== 4 || new Set(towns.map((town) => town.owner)).size !== 4)
    throw new Error("Нужны четыре города.");
  for (const town of towns) {
    if (!isDeepStrictEqual(town.buildings, originalBuildings))
      throw new Error("Неожиданные здания.");
    town.buildings.push(variant);
  }
  return map;
}
export function normalizeState(original, variant) {
  validVariant(variant);
  if (original.map?.id !== "four-outposts" || !Array.isArray(original.objects))
    throw new Error("Нужно состояние застав.");
  const state = structuredClone(original),
    towns = state.objects.filter((o) => o.type === "town");
  if (towns.length !== 4 || new Set(towns.map((town) => town.owner)).size !== 4)
    throw new Error("Нужны четыре города.");
  for (const town of towns) {
    if (!isDeepStrictEqual(town.buildings, [...originalBuildings, variant]))
      throw new Error("Неожиданные начальные здания.");
    town.buildings.pop();
    if (variant === "slinger-range") {
      if (
        !isDeepStrictEqual(town.available, [
          { creature: "militia", count: 14 },
          { creature: "slinger", count: 9 },
        ])
      )
        throw new Error("Неожиданный начальный прирост.");
      town.available.pop();
    }
  }
  return state;
}
