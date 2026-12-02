import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const lib = fileURLToPath(new URL("../../../scripts/outposts-buildings-lib.mjs", import.meta.url));
const files = fileURLToPath(new URL("./files.ts", import.meta.url));
const core = fileURLToPath(new URL("../../core/src/index.ts", import.meta.url));
const sides = fileURLToPath(
  new URL("../../../scripts/multiplayer-balance-lib.mjs", import.meta.url),
);
const runner = fileURLToPath(new URL("../../../scripts/outposts-buildings.mjs", import.meta.url));

it("здания одинаковы на четырёх сторонах и нормализуют полные начальные состояния", () => {
  const source = `
    import assert from 'node:assert/strict';
    import { transformMap, normalizeState, variants } from ${JSON.stringify(lib)};
    import { loadDefaults, loadRivalsMap } from ${JSON.stringify(files)};
    import { createGame } from ${JSON.stringify(core)};
    import { assignSides, permutations } from ${JSON.stringify(sides)};
    const original=loadRivalsMap('four-outposts'), copy=structuredClone(original), content=loadDefaults();
    for (const variant of variants) {
      const m=transformMap(original,variant); assert.deepEqual(original,copy);
      const towns=m.objects.filter(o=>o.type==='town'); assert.equal(towns.length,4);
      for (const town of towns) assert.deepEqual(town.buildings,['tavern','fort','militia-yard',variant]);
      const restored=structuredClone(m); for (const town of restored.objects.filter(o=>o.type==='town')) town.buildings.pop();
      assert.deepEqual(restored,original);
      for (const order of permutations([0,1,2,3])) {
        const a=createGame(assignSides(original,order),1,content),b=createGame(assignSides(m,order),1,content);
        assert.equal(a.ok,true); assert.equal(b.ok,true);
        for (const t of b.state.objects.filter(o=>o.type==='town')) {
          assert.deepEqual(t.available,variant==='slinger-range'?[{creature:'militia',count:14},{creature:'slinger',count:9}]:[{creature:'militia',count:14}]);
        }
        assert.deepEqual(normalizeState(b.state,variant),a.state);
      }
    }
    assert.throws(()=>transformMap(original,'unknown'));
  `;
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", source], {
    encoding: "utf8",
    timeout: 60000,
  });
  expect(result.stderr).toBe("");
  expect(result.status).toBe(0);
}, 70000);

it("серия отпечатков охватывает все перестановки и проверяет аргументы", () => {
  const result = spawnSync(process.execPath, [runner, "town-hall", "1", "1", "--hash-only"], {
    encoding: "utf8",
    timeout: 30000,
  });
  expect(result.stderr).toBe("");
  expect(result.status).toBe(0);
  const data = JSON.parse(result.stdout) as { rows: { order: number[]; fingerprint: string }[] };
  expect(data.rows).toHaveLength(24);
  expect(new Set(data.rows.map((r) => r.order.join(","))).size).toBe(24);
  for (const row of data.rows) expect(row.fingerprint).toMatch(/^[a-f0-9]{64}$/);
  expect(
    spawnSync(process.execPath, [runner, "wrong", "1", "1"], { encoding: "utf8" }).status,
  ).not.toBe(0);
}, 45000);
