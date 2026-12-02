import { Capacitor, registerPlugin } from "@capacitor/core";

export type UpdateChannel = "stable" | "preview";
export interface UpdatePlugin {
  check(options: { channel: UpdateChannel }): Promise<{ available: boolean; buildId: string }>;
  install(options: {
    channel: UpdateChannel;
    buildId: string;
  }): Promise<{ permissionRequired: boolean }>;
}

const plugin = registerPlugin<UpdatePlugin>("GameUpdate");
const CHANNEL_KEY = "homamru-update-channel";

/** Выбор относится к телефону, а не к сохранению партии. */
export function readChannel(storage: Pick<Storage, "getItem"> = localStorage): UpdateChannel {
  try {
    return storage.getItem(CHANNEL_KEY) === "preview" ? "preview" : "stable";
  } catch {
    return "stable";
  }
}

export function writeChannel(
  channel: UpdateChannel,
  storage: Pick<Storage, "setItem"> = localStorage,
): void {
  storage.setItem(CHANNEL_KEY, channel);
}

/** Отсутствие сети не мешает запуску, но ручная проверка сообщает об ошибке. */
export async function checkUpdate(
  channel: UpdateChannel,
  isAndroid = Capacitor.getPlatform() === "android",
  updater: UpdatePlugin = plugin,
): Promise<string | null> {
  if (!isAndroid) return null;
  const result = await updater.check({ channel });
  return result.available ? result.buildId : null;
}

export async function installUpdate(
  channel: UpdateChannel,
  buildId: string,
  updater: UpdatePlugin = plugin,
): Promise<boolean> {
  const result = await updater.install({ channel, buildId });
  return result.permissionRequired;
}
