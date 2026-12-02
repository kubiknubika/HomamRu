import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const lib = fileURLToPath(new URL("../../../scripts/outposts-lab-lib.mjs", import.meta.url));
const files = fileURLToPath(new URL("./files.ts", import.meta.url));
const core = fileURLToPath(new URL("../../core/src/index.ts", import.meta.url));
const sides = fileURLToPath(
  new URL("../../../scripts/multiplayer-balance-lib.mjs", import.meta.url),
);
const runner = fileURLToPath(new URL("../../../scripts/outposts-lab.mjs", import.meta.url));

it("три преобразования меняют только заданные поля и нормализуют полные начальные состояния", () => {
  const source = `
    import assert from 'node:assert/strict';
    import { transformMap, normalizeState, variants } from ${JSON.stringify(lib)};
    import { loadDefaults, loadRivalsMap } from ${JSON.stringify(files)};
    import { createGame } from ${JSON.stringify(core)};
    import { assignSides } from ${JSON.stringify(sides)};
    const original = loadRivalsMap('four-outposts'), copy = structuredClone(original), content=loadDefaults();
    for (const variant of variants) {
      const candidate = transformMap(original, variant);
      assert.deepEqual(original, copy);
      assert.notDeepEqual(candidate, original);
      for (const item of candidate.objects) {
        assert.ok(candidate.objects.some(x => x.type === item.type && x.x === 30 - item.y && x.y === item.x &&
          (item.type !== 'town' || x.owner === (item.owner+1)%4) &&
          (item.type !== 'mine' || x.kind === item.kind)), variant);
      }
      for (const order of [[0,1,2,3],[2,0,3,1]]) {
        const a=createGame(assignSides(original,order),1,content), b=createGame(assignSides(candidate,order),1,content);
        assert.equal(a.ok,true); assert.equal(b.ok,true);
        assert.deepEqual(normalizeState(b.state,variant),a.state,variant);
      }
    }
    assert.throws(() => transformMap(original, 'not-a-variant'));
  `;
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", source], {
    encoding: "utf8",
    timeout: 30_000,
  });
  expect(result.stderr).toBe("");
  expect(result.status).toBe(0);
});

it("режим отпечатков возвращает 24 стартовых состояния и проверяет аргументы", () => {
  const out = spawnSync(process.execPath, [runner, "gold-wood", "1", "1", "--hash-only"], {
    encoding: "utf8",
    timeout: 30_000,
  });
  expect(out.stderr).toBe("");
  expect(out.status).toBe(0);
  const data = JSON.parse(out.stdout) as { rows: { order: number[]; fingerprint: string }[] };
  expect(data.rows).toHaveLength(24);
  expect(new Set(data.rows.map((r) => r.order.join(","))).size).toBe(24);
  for (const row of data.rows) expect(row.fingerprint).toMatch(/^[a-f0-9]{64}$/);
  const bad = spawnSync(process.execPath, [runner, "wrong", "1", "1", "--hash-only"], {
    encoding: "utf8",
  });
  expect(bad.status).not.toBe(0);
}, 45_000);
