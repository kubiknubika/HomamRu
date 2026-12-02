import { describe, expect, it, vi } from "vitest";
import { checkUpdate, installUpdate, readChannel, writeChannel } from "./update.ts";
import type { UpdatePlugin } from "./update.ts";

function updater(available = true): UpdatePlugin {
  return {
    check: vi.fn<UpdatePlugin["check"]>().mockResolvedValue({ available, buildId: "123abcd" }),
    install: vi.fn<UpdatePlugin["install"]>().mockResolvedValue({ permissionRequired: false }),
  };
}

describe("обновление Android", () => {
  it("запоминает выбор отдельно от партии, по умолчанию выбирает обычные версии", () => {
    let value: string | null = null;
    const storage = {
      getItem: () => value,
      setItem: (_key: string, text: string) => {
        value = text;
      },
    };
    expect(readChannel(storage)).toBe("stable");
    writeChannel("preview", storage);
    expect(readChannel(storage)).toBe("preview");
    writeChannel("stable", storage);
    expect(readChannel(storage)).toBe("stable");
    value = "unknown";
    expect(readChannel(storage)).toBe("stable");
    expect(
      readChannel({
        getItem: () => {
          throw new Error("storage");
        },
      }),
    ).toBe("stable");
    expect(() =>
      writeChannel("preview", {
        setItem: () => {
          throw new Error("storage");
        },
      }),
    ).toThrow("storage");
  });

  it("проверяет выбранный канал и предлагает только доступную сборку", async () => {
    const mock = updater();
    expect(await checkUpdate("preview", true, mock)).toBe("123abcd");
    expect(mock.check).toHaveBeenCalledWith({ channel: "preview" });
    expect(await checkUpdate("stable", true, updater(false))).toBeNull();
  });

  it("не проверяет APK в браузере", async () => {
    const mock = updater();
    expect(await checkUpdate("stable", false, mock)).toBeNull();
    expect(mock.check).not.toHaveBeenCalled();
  });

  it("передаёт ошибку сети для ручной проверки", async () => {
    const mock = updater();
    mock.check = vi.fn<UpdatePlugin["check"]>().mockRejectedValue(new Error("offline"));
    await expect(checkUpdate("stable", true, mock)).rejects.toThrow("offline");
  });

  it("передаёт канал и ожидаемую сборку в установщик", async () => {
    const mock = updater();
    expect(await installUpdate("preview", "123abcd", mock)).toBe(false);
    expect(mock.install).toHaveBeenCalledWith({ channel: "preview", buildId: "123abcd" });
    mock.install = vi.fn<UpdatePlugin["install"]>().mockResolvedValue({ permissionRequired: true });
    expect(await installUpdate("stable", "123abcd", mock)).toBe(true);
    mock.install = vi.fn<UpdatePlugin["install"]>().mockRejectedValue(new Error("failed"));
    await expect(installUpdate("stable", "123abcd", mock)).rejects.toThrow("failed");
  });
});
