import { describe, expect, it, vi } from "vitest";
import { readSaveCopies } from "./readSaveCopies.ts";
import type { SaveStorage } from "./saveStorage.ts";

describe("чтение копий сохранения", () => {
  for (const failed of [0, 1, -1]) {
    it(`пробует обе копии при отказе ${failed}`, async () => {
      const read = vi.fn<SaveStorage["read"]>(async (slot) => {
        if (failed === -1 || failed === slot) throw new Error("недоступно");
        return `copy ${slot}`;
      });
      const result = await readSaveCopies({ read, write: async () => {} });
      expect(read.mock.calls).toEqual([[0], [1]]);
      expect(result).toEqual({
        copies: [
          failed === 0 || failed === -1 ? null : "copy 0",
          failed === 1 || failed === -1 ? null : "copy 1",
        ],
        readable: false,
      });
    });
  }
  it("отличает отсутствие копий от отказа", async () => {
    const result = await readSaveCopies({ read: async () => null, write: async () => {} });
    expect(result).toEqual({ copies: [null, null], readable: true });
  });
});
