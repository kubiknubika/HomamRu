import { heroPortrait } from "./heroPortrait.ts";

declare const HUD_PICTURES: readonly string[];

/** Только значок с точным именем из списка файлов сборки. */
export function hudIcon(
  id: string,
  available: readonly string[] = typeof HUD_PICTURES === "undefined" ? [] : HUD_PICTURES,
): string | undefined {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || !available.includes(id)) return undefined;
  return `${import.meta.env.BASE_URL}assets/ui/hud-${id}.png`;
}

/** Картинка декоративна: надписи и кнопки сохраняются при её отсутствии и повреждении. */
export function HudIcon({ id }: { readonly id: string }) {
  const src = hudIcon(id);
  if (src === undefined) return null;
  return (
    <img
      key={id}
      className="hud-art"
      src={src}
      alt=""
      aria-hidden="true"
      onError={(event) => {
        event.currentTarget.hidden = true;
      }}
    />
  );
}

/** Портрет активного героя, не условный образ другого героя. */
export function HudHeroIcon({ kind }: { readonly kind: string }) {
  const src = heroPortrait(kind);
  if (src === undefined) return null;
  return (
    <img
      key={kind}
      className="hud-art hud-art-hero"
      src={src}
      alt=""
      aria-hidden="true"
      onError={(event) => {
        event.currentTarget.hidden = true;
      }}
    />
  );
}
