import type * as Phaser from "phaser";
import { EFFECTS, MUSIC } from "./cues.ts";
import type { Effect, Music } from "./cues.ts";
import { audioVolumes, getAudioSettings, subscribeAudioSettings } from "./settings.ts";

declare const AUDIO_ASSETS: readonly string[];

/** Ключ и список только имеющихся файлов; разные форматы одной записи — альтернативы. */
export function audioEntries(paths: readonly string[]): readonly { key: string; urls: string[] }[] {
  const entries = new Map<string, string[]>();
  for (const path of paths) {
    const match = /^audio\/(music|effects)\/([a-z0-9]+(?:-[a-z0-9]+)*)\.(ogg|mp3|wav)$/.exec(path);
    if (match?.[1] === undefined || match[2] === undefined) continue;
    const allowed: readonly string[] = match[1] === "music" ? MUSIC : EFFECTS;
    if (!allowed.includes(match[2])) continue;
    const key = `audio:${match[1]}:${match[2]}`;
    const urls = entries.get(key) ?? [];
    urls.push(`./assets/${path}`);
    entries.set(key, urls);
  }
  return [...entries].map(([key, urls]) => ({ key, urls }));
}

/** Phaser 4 обрабатывает callback ошибки, но не возвращаемый браузером rejected promise. */
function protectAudioDecoding(scene: Phaser.Scene): void {
  const context = (scene.sound as Phaser.Sound.WebAudioSoundManager | undefined)?.context;
  if (context === undefined) return;
  const original = context.decodeAudioData;
  const safe: typeof context.decodeAudioData = (data, success, failure) => {
    const result = original.call(context, data, success, failure);
    if (failure !== undefined && failure !== null) void result.catch(() => {});
    return result;
  };
  context.decodeAudioData = safe;
  scene.load.once("complete", () => {
    if (context.decodeAudioData === safe) context.decodeAudioData = original;
  });
}

export function preloadAudio(
  scene: Phaser.Scene,
  music: readonly Music[],
  paths: readonly string[] = typeof AUDIO_ASSETS === "undefined" ? [] : AUDIO_ASSETS,
): void {
  const musicKeys = music.map((name) => `audio:music:${name}`);
  const entries = audioEntries(paths).filter(
    ({ key }) =>
      (!key.startsWith("audio:music:") || musicKeys.includes(key)) &&
      !scene.cache.audio.exists(key),
  );
  if (entries.length > 0) protectAudioDecoding(scene);
  for (const { key, urls } of entries) scene.load.audio(key, urls);
}

// BaseSound не объявляет setVolume; в NoAudio и тестовых заглушках его может не быть.
function applyVolume(sound: Phaser.Sound.BaseSound, value: number): void {
  if ("setVolume" in sound && typeof sound.setVolume === "function") sound.setVolume(value);
}

/** Воспроизведение необязательно: нет файла, поддержки или доступа — остаётся тишина. */
export function createAudio(scene: Phaser.Scene) {
  let music: Phaser.Sound.BaseSound | undefined;
  let current: Music | undefined;
  const unsubscribe = subscribeAudioSettings(() => {
    const volumes = audioVolumes(getAudioSettings());
    try {
      if (music !== undefined) applyVolume(music, volumes.music);
      for (const name of EFFECTS) {
        for (const sound of scene.sound.getAll(`audio:effects:${name}`))
          applyVolume(sound, volumes.effects);
      }
    } catch {
      /* отсутствие аудиоустройства не мешает настройкам */
    }
  });
  function effect(name: Effect | null): void {
    if (name === null) return;
    const key = `audio:effects:${name}`;
    // Одноразовые эффекты не копятся до разрешения браузера на звук.
    if (!scene.cache.audio.exists(key) || scene.sound.locked) return;
    try {
      if (name === "hero-step" && scene.sound.getAll(key).some((sound) => sound.isPlaying)) return;
      scene.sound.play(key, { volume: audioVolumes(getAudioSettings()).effects });
    } catch {
      /* звук не должен мешать игре */
    }
  }
  function setMusic(name: Music): void {
    if (current === name) return;
    music?.stop();
    music?.destroy();
    music = undefined;
    current = name;
    const key = `audio:music:${name}`;
    if (!scene.cache.audio.exists(key)) return;
    try {
      music = scene.sound.add(key, { loop: true, volume: audioVolumes(getAudioSettings()).music });
      music.play();
    } catch {
      music?.destroy();
      music = undefined;
    }
  }
  function onClick(event: MouseEvent): void {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const control = target.closest("button, select, input");
    if (control !== null && !control.matches(":disabled")) effect("ui-click");
  }
  document.addEventListener("click", onClick);
  function destroy(): void {
    document.removeEventListener("click", onClick);
    unsubscribe();
    music?.stop();
    music?.destroy();
    music = undefined;
  }
  return { effect, setMusic, destroy };
}
