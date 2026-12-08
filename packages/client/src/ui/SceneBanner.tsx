/** Оформление — общий образ, не данные текущей партии или её фракции. */
declare const SCENE_PICTURES: readonly string[];
export type SceneKind = "menu" | "victory" | "defeat";

/** Проверяем точный вид и наличие файла при сборке, включая пустой набор. */
export function sceneBanner(
  kind: SceneKind,
  available: readonly string[] = typeof SCENE_PICTURES === "undefined" ? [] : SCENE_PICTURES,
): string | undefined {
  if (
    !(["menu", "victory", "defeat"] as readonly string[]).includes(kind) ||
    !available.includes(kind)
  )
    return undefined;
  return `${import.meta.env.BASE_URL}assets/ui/scene-${kind}.jpg`;
}

export function SceneBanner({ kind }: { readonly kind: SceneKind }) {
  const image = sceneBanner(kind);
  if (image === undefined) return null;
  return (
    <img
      key={kind}
      className={`scene-banner scene-banner-${kind}`}
      src={image}
      alt=""
      aria-hidden="true"
      onError={(event) => {
        event.currentTarget.hidden = true;
      }}
    />
  );
}
