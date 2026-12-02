// Независимые контрольные примеры для перестановок и подсчёта серий.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

it("учёт стартов и побед не путает позицию с очередью", () => {
  const lib = fileURLToPath(
    new URL("../../../scripts/multiplayer-balance-lib.mjs", import.meta.url),
  );
  const script = `
    import assert from 'node:assert/strict';
    import { permutations, assignSides, summarize } from ${JSON.stringify(lib)};
    for (const n of [3,4]) {
      const orders = permutations(Array.from({length:n}, (_,i) => i));
      assert.equal(orders.length, n === 3 ? 6 : 24);
      assert.equal(new Set(orders.map(o => o.join(','))).size, orders.length);
      for (const order of orders) {
        const map = { players: Array.from({length:n}, (_,i) => ({side:i})),
          objects: Array.from({length:n}, (_,owner) => ({type:'town', owner})) };
        const result = assignSides(map,order);
        assert.deepEqual(result.players.map(p => p.side), order);
        assert.ok(result.players.every(p => p.kind === 'computer'));
        assert.deepEqual(result.objects.map(o => o.owner), order.map((_,i) => order.indexOf(i)));
      }
    }
    const games = [
      {order:[2,0,1],winner:0,day:10,byTime:false},
      {order:[1,2,0],winner:1,day:20,byTime:true},
      {order:[0,1,2],winner:2,day:30,byTime:false},
    ];
    assert.deepEqual(summarize(3,games), {games:3, winsByOrder:[1,1,1], winsBySide:[0,0,3],
      winsByOrderAndSide:[[0,0,1],[0,0,1],[0,0,1]], byTime:1, meanDay:20});
    assert.throws(() => assignSides({players:[{},{},{}]},[0,0,2]));
    assert.throws(() => summarize(3,[{order:[0,1,2],winner:3}]));
  `;
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
    encoding: "utf8",
  });
  expect(result.stderr).toBe("");
  expect(result.status).toBe(0);
});

it("runner учитывает все шесть партий и отдельно проверяет ошибки", () => {
  const runner = fileURLToPath(
    new URL("../../../scripts/multiplayer-balance.mjs", import.meta.url),
  );
  const result = spawnSync(process.execPath, [runner, "three-frontiers", "1", "1"], {
    encoding: "utf8",
    timeout: 30_000,
  });
  expect(result.status).toBe(0);
  expect(result.stderr).toBe("");
  const output = JSON.parse(result.stdout);
  expect(output.failures).toEqual([]);
  expect(output.unfinished).toEqual([]);
  expect(output.games).toHaveLength(6);
  expect(new Set(output.games.map((game: { order: number[] }) => game.order.join(","))).size).toBe(
    6,
  );
  expect(output.summary.winsByOrder.reduce((sum: number, wins: number) => sum + wins, 0)).toBe(6);
  expect(output.summary.winsBySide.reduce((sum: number, wins: number) => sum + wins, 0)).toBe(6);
  expect(output.summary.byTime).toBe(
    output.games.filter((game: { byTime: boolean }) => game.byTime).length,
  );
  const invalid = spawnSync(process.execPath, [runner, "three-frontiers", "1", "0"], {
    encoding: "utf8",
  });
  expect(invalid.status).not.toBe(0);
}, 35_000);
