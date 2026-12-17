import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { RoomService } from "./rooms.ts";
import { createRoomPersistence, loadRooms } from "./persistence.ts";

let folder: string | null = null;

afterEach(async () => {
  if (folder !== null) await rm(folder, { recursive: true, force: true });
  folder = null;
});

describe("сохранение сетевых комнат", () => {
  it("последовательно записывает комнату и не сохраняет секретный токен", async () => {
    folder = await mkdtemp(join(tmpdir(), "homamru-rooms-"));
    const path = join(folder, "nested", "rooms.json");
    const service = new RoomService({ makeCode: () => "ABCD23" });
    const host = service.createRoom("Алиса");
    const persistence = createRoomPersistence(service, path);
    persistence.save();
    const guest = service.joinRoom(host.code, "Борис");
    persistence.save();
    await persistence.wait();

    const serialized = await readFile(path, "utf8");
    const loaded = await loadRooms(path);
    expect(serialized).not.toContain(host.token);
    expect(serialized).not.toContain(guest.token);
    expect(loaded).toHaveLength(1);
    expect(loaded[0]?.seats.map((seat) => seat?.name ?? null)).toEqual(["Алиса", "Борис"]);
    expect(loaded[0]?.seats[0]?.tokenHash).toMatch(/^[0-9a-f]{64}$/u);
  });

  it("восстанавливает авторитетную партию и прежнее место из сохранения", async () => {
    folder = await mkdtemp(join(tmpdir(), "homamru-rooms-"));
    const path = join(folder, "rooms.json");
    const service = new RoomService({ makeCode: () => "ABCD23" });
    const host = service.createRoom("Алиса");
    const guest = service.joinRoom(host.code, "Борис");
    const guestToken = guest.token;
    if (guestToken === undefined) throw new Error("Не выдан токен второго места.");
    const persistence = createRoomPersistence(service, path);
    const started = service.startGame(host.code, 0, new Set([0, 1]));
    const currentPlayer = started.state.currentPlayer;
    if (currentPlayer !== 0 && currentPlayer !== 1) {
      throw new Error("У сетевой партии недопустимый текущий игрок.");
    }
    const update = service.submitCommand(
      host.code,
      currentPlayer,
      { type: "endTurn", player: currentPlayer },
      "persisted-turn",
    );
    persistence.save();
    await persistence.wait();

    const restored = new RoomService({ rooms: await loadRooms(path) });
    expect(restored.resumeRoom(host.code, guestToken).seat).toBe(1);
    expect(restored.gameSnapshot(host.code)).toMatchObject({
      revision: update.revision,
      state: update.state,
    });
    expect(restored.gameSnapshot(host.code)?.state.currentPlayer).toBe(1 - currentPlayer);
  });

  it("возвращает пустой список при отсутствии файла и пропускает повреждённые записи", async () => {
    folder = await mkdtemp(join(tmpdir(), "homamru-rooms-"));
    const missing = join(folder, "missing.json");
    const existing = join(folder, "rooms.json");
    const service = new RoomService({ makeCode: () => "ABCD23" });
    const grant = service.createRoom("Алиса");
    expect(await loadRooms(missing)).toEqual([]);

    await writeFile(
      existing,
      JSON.stringify([
        grant.room,
        { ...grant.room, code: "INVALID" },
        { ...grant.room, state: { invalid: true } },
      ]),
      "utf8",
    );
    expect(await loadRooms(existing)).toEqual([grant.room]);

    await writeFile(existing, "не JSON", "utf8");
    await expect(loadRooms(existing)).rejects.toThrow(SyntaxError);
  });
});
