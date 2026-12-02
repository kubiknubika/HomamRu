// Проверка предпосылок для сравнения зеркальных стартовых сторон.
import { isDeepStrictEqual } from "node:util";

export function rotationSymmetryProblems(map) {
  const problems = [];
  const height = map.terrain.length;
  const width = map.terrain[0]?.length ?? 0;
  const [first, second] = map.players;
  if (map.players.length !== 2 || first === undefined || second === undefined) {
    return ["Нужны ровно два игрока."];
  }
  const flip = (item) => ({ ...item, x: width - 1 - item.x, y: height - 1 - item.y });
  if (!isDeepStrictEqual(flip(first.hero), second.hero))
    problems.push("Стартовые герои различаются.");
  if (!isDeepStrictEqual(first.resources, second.resources))
    problems.push("Стартовые ресурсы различаются.");
  if (
    map.terrain.some(
      (row, y) => row !== [...(map.terrain[height - 1 - y] ?? "")].toReversed().join(""),
    )
  ) {
    problems.push("Местность несимметрична относительно поворота.");
  }
  const objects = map.objects ?? [];
  const unmatched = [...objects];
  for (const object of objects) {
    const mirrored = {
      ...flip(object),
      ...(object.type === "town" ? { owner: 1 - object.owner } : {}),
    };
    const found = unmatched.findIndex((candidate) => isDeepStrictEqual(candidate, mirrored));
    if (found === -1) {
      problems.push(`Нет симметричной пары: ${object.type} (${object.x}, ${object.y}).`);
    } else {
      unmatched.splice(found, 1);
    }
  }
  return problems;
}
