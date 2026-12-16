/**
 * Хранилище сохранений в личной папке приложения (Android).
 * Вынесено из `saveStorage.ts` отдельной функцией с внешним «файловым» слоем,
 * чтобы логику путей можно было проверять отдельно от дополнения.
 * Спецификация: docs/mechanics/04-save.md, раздел «Где хранится».
 */
import { Directory, Encoding } from "@capacitor/filesystem";
import type { SaveStorage } from "./saveStorage.ts";

export const SAVE_NAMES = ["save-0.txt", "save-1.txt"] as const;

/**
 * Код дополнения «Файлы» для «такого файла нет» — `FilesystemErrors.doesNotExist`
 * в `FilesystemErrors.kt`. Единственный отказ, который значит «сохранения нет»;
 * остальные (нет прав, неверный путь) — настоящие ошибки хранилища.
 */
export const FILE_NOT_FOUND = "OS-PLUG-FILE-0008";

/** Отказ означает «файла нет», а не поломку хранилища. */
export function isMissingFile(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === FILE_NOT_FOUND
  );
}

/** Только те вызовы дополнения «Файлы», которые нужны сохранению. */
export interface FileLayer {
  /** Текст файла; `null`, если файла нет. Другие ошибки — исключением. */
  readFile(path: string, directory: Directory, encoding: Encoding): Promise<string | null>;
  writeFile(path: string, data: string, directory: Directory, encoding: Encoding): Promise<void>;
}

/**
 * Хранилище поверх файлового слоя.
 *
 * Имя копии и путь чтения — одно и то же: раньше наличие файла проверялось по
 * имени, а читался он по пустому пути, и на Android сохранение не поднималось
 * ни разу. Список каталога не доказывает отсутствие файла: читаем каждый
 * путь напрямую, слой дополнения переводит только код отсутствующего файла в `null`.
 */
export function createFileStorage(layer: FileLayer): SaveStorage {
  return {
    read: (slot) => layer.readFile(SAVE_NAMES[slot], Directory.Data, Encoding.UTF8),
    write: async (slot, text) => {
      await layer.writeFile(SAVE_NAMES[slot], text, Directory.Data, Encoding.UTF8);
    },
  };
}
