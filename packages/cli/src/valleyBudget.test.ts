import { expect, it } from "vitest";
import { loadRivalsMap } from "./files.ts";

it("Открытая долина: одинаковые ресурсы для человека и соперника", () => {
  const map = loadRivalsMap("open-valley");
  expect(map.players.map(({ resources }) => resources)).toEqual([
    { gold: 4100, wood: 5, ore: 5 },
    { gold: 4100, wood: 5, ore: 5 },
  ]);
});
