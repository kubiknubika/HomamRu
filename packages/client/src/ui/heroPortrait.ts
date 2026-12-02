/** Для остальных героев остаётся нейтральная буквенная заглушка. */
declare const HERO_PORTRAITS: readonly string[];

export function heroPortrait(
  kind: string,
  available: readonly string[] = typeof HERO_PORTRAITS === "undefined" ? [] : HERO_PORTRAITS,
): string | undefined {
  if (kind !== "ratibor" || !available.includes(kind)) return undefined;
  return `${import.meta.env.BASE_URL}assets/ui/ratibor-portrait.jpg`;
}
