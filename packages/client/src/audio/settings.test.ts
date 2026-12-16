import { afterEach, describe, expect, it, vi } from "vitest";
import {
  audioVolumes,
  DEFAULT_AUDIO_SETTINGS,
  getAudioSettings,
  readAudioSettings,
  setAudioSettings,
  subscribeAudioSettings,
} from "./settings.ts";

afterEach(() => {
  setAudioSettings(DEFAULT_AUDIO_SETTINGS);
  vi.unstubAllGlobals();
});

describe("настройки звука", () => {
  it("читает сохранённые значения и подставляет значения по умолчанию для неверных полей", () => {
    expect(
      readAudioSettings({
        getItem: () =>
          '{"musicVolume":25,"effectsVolume":90,"musicMuted":true,"effectsMuted":false}',
      }),
    ).toEqual({ musicVolume: 25, effectsVolume: 90, musicMuted: true, effectsMuted: false });
    expect(
      readAudioSettings({
        getItem: () => '{"musicVolume":-1,"effectsVolume":101,"musicMuted":"true"}',
      }),
    ).toEqual(DEFAULT_AUDIO_SETTINGS);
    for (const text of ["bad", "null", "[]", "4"])
      expect(readAudioSettings({ getItem: () => text })).toEqual(DEFAULT_AUDIO_SETTINGS);
    expect(
      readAudioSettings({
        getItem: () => {
          throw Error("denied");
        },
      }),
    ).toEqual(DEFAULT_AUDIO_SETTINGS);
  });
  it("сохраняет независимые значения, выключает без потери уровня и извещает подписчиков", () => {
    let stored = "";
    vi.stubGlobal("localStorage", {
      setItem: (_key: string, value: string) => {
        stored = value;
      },
    });
    const notify = vi.fn<() => void>();
    const unsubscribe = subscribeAudioSettings(notify);
    expect(setAudioSettings({ musicVolume: 23, effectsVolume: 55, musicMuted: true })).toBe(true);
    expect(audioVolumes(getAudioSettings())).toEqual({ music: 0, effects: 0.55 });
    expect(readAudioSettings({ getItem: () => stored })).toEqual(getAudioSettings());
    setAudioSettings({ musicMuted: false, effectsMuted: true });
    expect(audioVolumes(getAudioSettings())).toEqual({ music: 0.23, effects: 0 });
    setAudioSettings({ musicVolume: Number.NaN, effectsVolume: -1 });
    expect(getAudioSettings().musicVolume).toBe(23);
    expect(getAudioSettings().effectsVolume).toBe(55);
    expect(notify).toHaveBeenCalledTimes(3);
    unsubscribe();
    setAudioSettings({ musicVolume: 0 });
    expect(notify).toHaveBeenCalledTimes(3);
  });
  it("при ошибке записи применяет выбор на время сеанса", () => {
    vi.stubGlobal("localStorage", {
      setItem: () => {
        throw Error("denied");
      },
    });
    expect(setAudioSettings({ effectsMuted: true })).toBe(false);
    expect(getAudioSettings().effectsMuted).toBe(true);
  });
});
