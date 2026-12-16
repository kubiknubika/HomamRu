/** Настройки устройства, не часть сохранения партии. Громкость — от 0 до 100. */
export interface AudioSettings {
  readonly musicVolume: number;
  readonly effectsVolume: number;
  readonly musicMuted: boolean;
  readonly effectsMuted: boolean;
}

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  musicVolume: 40,
  effectsVolume: 70,
  musicMuted: false,
  effectsMuted: false,
};
const KEY = "homamru-audio-settings";

function volume(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100
    ? Math.round(value)
    : fallback;
}

export function readAudioSettings(storage: Pick<Storage, "getItem">): AudioSettings {
  try {
    const value: unknown = JSON.parse(storage.getItem(KEY) ?? "null");
    if (typeof value !== "object" || value === null || Array.isArray(value))
      return DEFAULT_AUDIO_SETTINGS;
    const data = value as Record<string, unknown>;
    return {
      musicVolume: volume(data.musicVolume, 40),
      effectsVolume: volume(data.effectsVolume, 70),
      musicMuted: typeof data.musicMuted === "boolean" ? data.musicMuted : false,
      effectsMuted: typeof data.effectsMuted === "boolean" ? data.effectsMuted : false,
    };
  } catch {
    return DEFAULT_AUDIO_SETTINGS;
  }
}

let current: AudioSettings | undefined;
const listeners = new Set<() => void>();
export function getAudioSettings(): AudioSettings {
  if (current === undefined) {
    try {
      current = readAudioSettings(localStorage);
    } catch {
      current = DEFAULT_AUDIO_SETTINGS;
    }
  }
  return current;
}

/** Даже если запись запрещена, настройки действуют в текущем сеансе. */
export function setAudioSettings(patch: Partial<AudioSettings>): boolean {
  const previous = getAudioSettings();
  current = {
    musicVolume: volume(patch.musicVolume, previous.musicVolume),
    effectsVolume: volume(patch.effectsVolume, previous.effectsVolume),
    musicMuted: typeof patch.musicMuted === "boolean" ? patch.musicMuted : previous.musicMuted,
    effectsMuted:
      typeof patch.effectsMuted === "boolean" ? patch.effectsMuted : previous.effectsMuted,
  };
  let saved = true;
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    saved = false;
  }
  for (const listener of listeners) listener();
  return saved;
}

export function subscribeAudioSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function audioVolumes(settings: AudioSettings): { music: number; effects: number } {
  return {
    music: settings.musicMuted ? 0 : settings.musicVolume / 100,
    effects: settings.effectsMuted ? 0 : settings.effectsVolume / 100,
  };
}
