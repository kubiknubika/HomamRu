import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const lib = fileURLToPath(new URL("../../../scripts/outposts-mirror-lib.mjs", import.meta.url));
const files = fileURLToPath(new URL("./files.ts", import.meta.url));
const core = fileURLToPath(new URL("../../core/src/index.ts", import.meta.url));
const sides = fileURLToPath(
  new URL("../../../scripts/multiplayer-balance-lib.mjs", import.meta.url),
);
const runner = fileURLToPath(new URL("../../../scripts/outposts-mirror.mjs", import.meta.url));

it("отражает только 24 ресурса и восстанавливает полное исходное состояние", () => {
  const source = `
    import assert from 'node:assert/strict';
    import { reflectMap, normalizeState } from ${JSON.stringify(lib)};
    import { loadDefaults, loadRivalsMap } from ${JSON.stringify(files)};
    import { createGame } from ${JSON.stringify(core)};
    import { assignSides, permutations } from ${JSON.stringify(sides)};
    const map=loadRivalsMap('four-outposts'), original=structuredClone(map), reflected=reflectMap(map);
    assert.deepEqual(map,original); assert.notDeepEqual(reflected,map);
    assert.deepEqual(reflectMap(reflected),map);
    let changed=0;
    for (const [i, o] of map.objects.entries()) {
      const b=reflected.objects[i];
      if (o.type==='mine' || o.type==='pile') {
        changed++; assert.deepEqual({...b,x:o.x,y:o.y},o);
        const rotated=reflected.objects.find(p=>p.type===b.type && p.x===30-b.y && p.y===b.x &&
          (b.type!=='mine'||p.kind===b.kind) && (b.type!=='pile'||(p.resource===b.resource && p.amount===b.amount)));
        assert.ok(rotated);
      } else assert.deepEqual(b,o);
    }
    assert.equal(changed,24);
    assert.deepEqual(reflected.players,map.players);
    const content=loadDefaults();
    for (const order of permutations([0,1,2,3])) {
      const a=createGame(assignSides(map,order),1,content), b=createGame(assignSides(reflected,order),1,content);
      assert.equal(a.ok,true); assert.equal(b.ok,true);
      assert.deepEqual(normalizeState(b.state),a.state);
    }
    assert.throws(()=>reflectMap({...map,id:'wrong'}));
  `;
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", source], {
    encoding: "utf8",
    timeout: 30000,
  });
  expect(result.stderr).toBe("");
  expect(result.status).toBe(0);
});

it("отпечатки покрывают все 24 перестановки; неверный ввод отклонён", () => {
  const result = spawnSync(process.execPath, [runner, "1", "1", "--hash-only"], {
    encoding: "utf8",
    timeout: 30000,
  });
  expect(result.stderr).toBe("");
  expect(result.status).toBe(0);
  const data = JSON.parse(result.stdout) as { rows: { order: number[]; fingerprint: string }[] };
  expect(data.rows).toHaveLength(24);
  expect(new Set(data.rows.map((r) => r.order.join(","))).size).toBe(24);
  for (const row of data.rows) expect(row.fingerprint).toMatch(/^[a-f0-9]{64}$/);
  expect(spawnSync(process.execPath, [runner, "0", "1"], { encoding: "utf8" }).status).not.toBe(0);
}, 45000);
