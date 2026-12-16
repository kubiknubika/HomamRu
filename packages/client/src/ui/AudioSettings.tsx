import { useState, useSyncExternalStore } from "react";
import {
  DEFAULT_AUDIO_SETTINGS,
  getAudioSettings,
  setAudioSettings,
  subscribeAudioSettings,
} from "../audio/settings.ts";
import type { AudioSettings as Settings } from "../audio/settings.ts";
import { HudIcon } from "./HudArt.tsx";

export function AudioSettings() {
  const settings = useSyncExternalStore(
    subscribeAudioSettings,
    getAudioSettings,
    () => DEFAULT_AUDIO_SETTINGS,
  );
  const [error, setError] = useState(false);
  function update(patch: Partial<Settings>): void {
    setError(!setAudioSettings(patch));
  }
  return (
    <section className="audio-settings settings-section" aria-labelledby="settings-sound">
      <h2 id="settings-sound">Звук</h2>
      {(
        [
          { label: "Музыка", off: "Выключить музыку", volume: "musicVolume", muted: "musicMuted" },
          {
            label: "Эффекты",
            off: "Выключить эффекты",
            volume: "effectsVolume",
            muted: "effectsMuted",
          },
        ] as const
      ).map(({ label, off, volume, muted }) => (
        <div key={volume} className="audio-setting">
          <label className="audio-volume">
            <span className="settings-audio-label">
              <HudIcon id={volume === "musicVolume" ? "setting-music" : "setting-effects"} />
              <span>
                {label}: {settings[volume]}%
              </span>
            </span>
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              value={settings[volume]}
              onChange={(event) => update({ [volume]: Number(event.target.value) })}
            />
          </label>
          <label className="audio-mute">
            <input
              type="checkbox"
              checked={settings[muted]}
              onChange={(event) => update({ [muted]: event.target.checked })}
            />
            {off}
          </label>
        </div>
      ))}
      {error && (
        <div className="dialog-text" role="alert">
          Не удалось сохранить звук на устройстве. Настройки действуют до закрытия игры.
        </div>
      )}
    </section>
  );
}
