// Отражение ресурсов внутри каждой зоны застав; входное значение не меняется.
function reflectObjects(objects) {
  const targets = objects.filter((o) => o.type === "pile" || o.type === "mine");
  if (targets.length !== 24) throw new Error("Ожидаются 24 ресурса и шахты.");
  for (const object of targets) {
    const { x, y } = object;
    if (![x, y].every((n) => Number.isInteger(n) && n >= 0 && n <= 30 && n !== 15))
      throw new Error("Объект не принадлежит стартовой зоне.");
    if (x < 15 === y < 15) {
      object.x = y;
      object.y = x;
    } else {
      object.x = 30 - y;
      object.y = 30 - x;
    }
  }
}
export function reflectMap(original) {
  if (
    original.id !== "four-outposts" ||
    original.players.length !== 4 ||
    !Array.isArray(original.objects)
  )
    throw new Error("Нужна карта застав.");
  const result = structuredClone(original);
  reflectObjects(result.objects);
  return result;
}
export function normalizeState(original) {
  if (original.map?.id !== "four-outposts" || !Array.isArray(original.objects))
    throw new Error("Нужно состояние застав.");
  const result = structuredClone(original);
  reflectObjects(result.objects);
  return result;
}
