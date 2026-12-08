import type * as Phaser from "phaser";
import { afterEach, describe, expect, it, vi } from "vitest";
import { audioEntries, createAudio, preloadAudio } from "./audio.ts";
import { battleEffect, gameEffect } from "./cues.ts";
import { DEFAULT_AUDIO_SETTINGS, setAudioSettings } from "./settings.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("необязательное аудио", () => {
  it("собирает только известные названия и доступные форматы", () => {
    expect(
      audioEntries([
        "audio/music/map.ogg",
        "audio/music/map.mp3",
        "audio/effects/hero-step.wav",
        "audio/music/other.mp3",
        "audio/effects/../map.mp3",
        "audio/music/map.txt",
      ]),
    ).toEqual([
      {
        key: "audio:music:map",
        urls: ["./assets/audio/music/map.ogg", "./assets/audio/music/map.mp3"],
      },
      { key: "audio:effects:hero-step", urls: ["./assets/audio/effects/hero-step.wav"] },
    ]);
    expect(audioEntries([])).toEqual([]);
  });
  it("загружает только существующие записи, не перезагружает кеш", () => {
    const load = vi.fn<(key: string, urls: string[]) => void>();
    const scene = {
      cache: { audio: { exists: (key: string) => key === "audio:music:map" } },
      load: { audio: load },
    } as unknown as Phaser.Scene;
    preloadAudio(scene, ["map"], []);
    expect(load).not.toHaveBeenCalled();
    preloadAudio(scene, ["map"], ["audio/music/map.ogg", "audio/effects/hero-step.wav"]);
    expect(load).toHaveBeenCalledExactlyOnceWith("audio:effects:hero-step", [
      "./assets/audio/effects/hero-step.wav",
    ]);
  });
  it("загружает музыку только для выбранной сцены и все доступные эффекты", () => {
    const load = vi.fn<(key: string, urls: string[]) => void>();
    const scene = {
      cache: { audio: { exists: () => false } },
      load: { audio: load },
    } as unknown as Phaser.Scene;
    const paths = [
      "audio/music/map.mp3",
      "audio/music/town.mp3",
      "audio/music/battle.mp3",
      "audio/music/menu.mp3",
      "audio/effects/ui-click.ogg",
    ];
    preloadAudio(scene, ["map", "town"], paths);
    expect(load.mock.calls.map(([key]) => key)).toEqual([
      "audio:music:map",
      "audio:music:town",
      "audio:effects:ui-click",
    ]);
    load.mockClear();
    preloadAudio(scene, ["battle"], paths);
    expect(load.mock.calls.map(([key]) => key)).toEqual([
      "audio:music:battle",
      "audio:effects:ui-click",
    ]);
    load.mockClear();
    preloadAudio(scene, ["menu"], paths);
    expect(load.mock.calls.map(([key]) => key)).toEqual([
      "audio:music:menu",
      "audio:effects:ui-click",
    ]);
  });
  it("обрабатывает отклонение decodeAudioData и возвращает исходный метод после загрузки", async () => {
    let finish: (() => void) | undefined;
    const decode = vi.fn<
      (
        data: ArrayBuffer,
        success?: DecodeSuccessCallback | null,
        failure?: DecodeErrorCallback | null,
      ) => Promise<AudioBuffer>
    >(() => Promise.reject(new Error("bad audio")));
    const context = { decodeAudioData: decode };
    const scene = {
      sound: { context },
      cache: { audio: { exists: () => false } },
      load: {
        audio: () => {},
        once: (_event: string, callback: () => void) => {
          finish = callback;
        },
      },
    } as unknown as Phaser.Scene;
    preloadAudio(scene, ["map"], ["audio/music/map.mp3"]);
    expect(context.decodeAudioData).not.toBe(decode);
    const failure = vi.fn<(error: DOMException) => void>();
    const pending = context.decodeAudioData(new ArrayBuffer(0), null, failure);
    await expect(pending).rejects.toThrow("bad audio");
    expect(decode).toHaveBeenCalledWith(expect.any(ArrayBuffer), null, failure);
    finish?.();
    expect(context.decodeAudioData).toBe(decode);
  });
  it("молчит без файлов, переключает музыку и отпускает обработчик", () => {
    const addEventListener = vi.fn<(event: string, listener: unknown) => void>();
    const removeEventListener = vi.fn<(event: string, listener: unknown) => void>();
    vi.stubGlobal("document", { addEventListener, removeEventListener });
    const play = vi.fn<(key: string, config: object) => void>();
    const stop = vi.fn<() => void>();
    const destroy = vi.fn<() => void>();
    const musicPlay = vi.fn<() => void>();
    const add = vi.fn<(key: string, config: object) => object>(() => ({
      play: musicPlay,
      stop,
      destroy,
    }));
    const scene = {
      cache: {
        audio: {
          exists: (key: string) =>
            ["audio:music:map", "audio:music:town", "audio:effects:ui-click"].includes(key),
        },
      },
      sound: { play, add },
    } as unknown as Phaser.Scene;
    const audio = createAudio(scene);
    audio.setMusic("battle");
    audio.effect("hero-step");
    expect(add).not.toHaveBeenCalled();
    expect(play).not.toHaveBeenCalled();
    audio.setMusic("map");
    audio.setMusic("map");
    expect(add).toHaveBeenCalledTimes(1);
    expect(musicPlay).toHaveBeenCalledTimes(1);
    audio.setMusic("town");
    expect(stop).toHaveBeenCalledTimes(1);
    expect(destroy).toHaveBeenCalledTimes(1);
    audio.effect("ui-click");
    expect(play).toHaveBeenCalledWith("audio:effects:ui-click", { volume: 0.7 });
    audio.destroy();
    expect(stop).toHaveBeenCalledTimes(2);
    expect(removeEventListener).toHaveBeenCalledTimes(1);
  });
  it("меняет текущие звуки и наследует настройки при смене сцены", () => {
    vi.stubGlobal("document", { addEventListener: () => {}, removeEventListener: () => {} });
    vi.stubGlobal("localStorage", { setItem: () => {} });
    const musicVolume = vi.fn<(value: number) => void>();
    const effectVolume = vi.fn<(value: number) => void>();
    const play = vi.fn<(key: string, config: object) => void>();
    const add = vi.fn<(key: string, config: object) => object>(() => ({
      play: () => {},
      stop: () => {},
      destroy: () => {},
      setVolume: musicVolume,
    }));
    const scene = {
      cache: { audio: { exists: () => true } },
      sound: {
        add,
        play,
        getAll: (key: string) =>
          key === "audio:effects:ui-click" ? [{ setVolume: effectVolume }] : [],
      },
    } as unknown as Phaser.Scene;
    const audio = createAudio(scene);
    audio.setMusic("map");
    expect(add).toHaveBeenCalledWith("audio:music:map", { loop: true, volume: 0.4 });
    setAudioSettings({ musicVolume: 25, effectsVolume: 30 });
    expect(musicVolume).toHaveBeenLastCalledWith(0.25);
    expect(effectVolume).toHaveBeenLastCalledWith(0.3);
    setAudioSettings({ musicMuted: true, effectsMuted: true });
    expect(musicVolume).toHaveBeenLastCalledWith(0);
    expect(effectVolume).toHaveBeenLastCalledWith(0);
    audio.effect("ui-click");
    expect(play).toHaveBeenLastCalledWith("audio:effects:ui-click", { volume: 0 });
    audio.setMusic("town");
    expect(add).toHaveBeenLastCalledWith("audio:music:town", { loop: true, volume: 0 });
    audio.destroy();
    musicVolume.mockClear();
    effectVolume.mockClear();
    setAudioSettings({ musicMuted: false, effectsMuted: false });
    expect(musicVolume).not.toHaveBeenCalled();
    expect(effectVolume).not.toHaveBeenCalled();
    const battle = createAudio(scene);
    battle.setMusic("battle");
    expect(add).toHaveBeenLastCalledWith("audio:music:battle", { loop: true, volume: 0.25 });
    battle.effect("ui-click");
    expect(play).toHaveBeenLastCalledWith("audio:effects:ui-click", { volume: 0.3 });
    battle.destroy();
    setAudioSettings(DEFAULT_AUDIO_SETTINGS);
  });
  it("не накапливает эффекты, пока звук заблокирован браузером", () => {
    vi.stubGlobal("document", { addEventListener: () => {}, removeEventListener: () => {} });
    const play = vi.fn<(key: string, config: object) => void>();
    const sound = { play, locked: true, getAll: () => [] };
    const scene = { cache: { audio: { exists: () => true } }, sound } as unknown as Phaser.Scene;
    const audio = createAudio(scene);
    audio.effect("hero-step");
    expect(play).not.toHaveBeenCalled();
    sound.locked = false;
    audio.effect("hero-step");
    expect(play).toHaveBeenCalledTimes(1);
    audio.destroy();
  });
  it("не накладывает шаги героя при быстром движении", () => {
    vi.stubGlobal("document", { addEventListener: () => {}, removeEventListener: () => {} });
    const play = vi.fn<(key: string, config: object) => void>();
    let playing = true;
    const getAll = vi.fn<(key: string) => { isPlaying: boolean }[]>(() => [{ isPlaying: playing }]);
    const scene = {
      cache: { audio: { exists: () => true } },
      sound: { play, getAll },
    } as unknown as Phaser.Scene;
    const audio = createAudio(scene);
    audio.effect("hero-step");
    expect(play).not.toHaveBeenCalled();
    playing = false;
    audio.effect("hero-step");
    expect(play).toHaveBeenCalledTimes(1);
    audio.destroy();
  });
  it("не ломает игру, если устройство отвергло проигрывание", () => {
    vi.stubGlobal("document", { addEventListener: () => {}, removeEventListener: () => {} });
    const scene = {
      cache: { audio: { exists: () => true } },
      sound: {
        play: () => {
          throw new Error("play");
        },
        add: () => {
          throw new Error("add");
        },
      },
    } as unknown as Phaser.Scene;
    const audio = createAudio(scene);
    expect(() => {
      audio.effect("hero-step");
      audio.setMusic("map");
      audio.destroy();
    }).not.toThrow();
  });
  it("направляет события карты и боя в разные точки без повторения вложенных событий", () => {
    expect(
      gameEffect({ type: "pilePicked", objectId: "p", player: 0, resource: "gold", amount: 500 }),
    ).toBe("resource-pickup");
    expect(gameEffect({ type: "buildingBuilt", townId: "t", building: "hall", spent: {} })).toBe(
      "building",
    );
    expect(gameEffect({ type: "battle", event: { type: "stackDied", stackId: "s" } })).toBeNull();
    expect(battleEffect({ type: "stackDied", stackId: "s" })).toBe("battle-death");
    expect(
      battleEffect({
        type: "strike",
        kind: "shot",
        attackerId: "a",
        targetId: "b",
        damage: 1,
        killed: 0,
        left: 1,
        lucky: false,
      }),
    ).toBe("battle-shot");
    expect(
      battleEffect({
        type: "stackMoved",
        stackId: "a",
        from: { col: 0, row: 0 },
        to: { col: 1, row: 0 },
      }),
    ).toBe("battle-move");
  });
});
