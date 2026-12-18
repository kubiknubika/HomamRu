/**
 * Дамп ошибки на стороне клиента: сбор сведений и выгрузка файла.
 * Спецификация: docs/mechanics/05-diagnostics.md, раздел «Дамп ошибки».
 */
import { Capacitor } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { buildDump } from "@homamru/data";
import type { DumpError, SaveBody } from "@homamru/data";
import { GAME_VERSION } from "./version.ts";

/** Что сейчас известно о партии. Обновляется игрой, читается при создании дампа. */
interface DumpSource {
  save: SaveBody | null;
  /** Доступные тексты копий при повреждении или отказе чтения; null — нет текста. */
  rawSaves: readonly (string | null)[];
}

export const dumpSource: DumpSource = { save: null, rawSaves: [] };

// Два экспорта в одну миллисекунду не должны использовать один и тот же файл.
let dumpNumber = 0;

export function toDumpError(reason: unknown): DumpError {
  if (reason instanceof Error) {
    return { message: `${reason.name}: ${reason.message}`, stack: reason.stack ?? null };
  }
  return { message: String(reason), stack: null };
}

function makeDump(error: DumpError | null): string {
  return buildDump({
    gameVersion: GAME_VERSION,
    save: dumpSource.save,
    rawSaves: dumpSource.rawSaves,
    error,
    device: {
      screenWidth: window.innerWidth,
      screenHeight: window.innerHeight,
      pixelRatio: window.devicePixelRatio,
      platform: Capacitor.getPlatform(),
      userAgent: navigator.userAgent,
    },
    createdAt: new Date().toISOString(),
  });
}

/** Builds the current diagnostic JSON without downloading or sharing it. */
export function createCurrentDump(error: DumpError | null = null): string {
  return makeDump(error);
}

function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Создаёт дамп и отдаёт его игроку: на телефоне — окно «Поделиться», в браузере — загрузка файла.
 * Возвращает текст неудачи или `null`, если всё получилось.
 */
export async function saveDump(error: DumpError | null): Promise<string | null> {
  try {
    const text = makeDump(error);
    const stamp = new Date().toISOString().replaceAll(/[:.]/g, "-");
    const name = `geroi-ru-dump-${stamp}-${++dumpNumber}.json`;
    if (!Capacitor.isNativePlatform()) {
      download(name, text);
      return null;
    }
    const file = await Filesystem.writeFile({
      path: name,
      data: text,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    try {
      await Share.share({ title: "Дамп «Герои Ру»", files: [file.uri] });
    } catch (reason) {
      // Точный ответ Share 8 на отмену пользователем, не отказ файлов или браузера.
      const message = reason instanceof Error ? reason.message : String(reason);
      if (message !== "Share canceled") throw reason;
    }
    return null;
  } catch (reason) {
    return reason instanceof Error ? reason.message : String(reason);
  }
}
