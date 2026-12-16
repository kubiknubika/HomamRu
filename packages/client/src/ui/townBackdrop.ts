/** Изображение необязательно, отсутствующую фракцию не подменяем чужим городом. */
declare const TOWN_BACKDROPS: readonly string[];

export function townBackdrop(
  faction: string,
  available: readonly string[] = typeof TOWN_BACKDROPS === "undefined" ? [] : TOWN_BACKDROPS,
): { backgroundImage: string } | undefined {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(faction) || !available.includes(faction)) return undefined;
  return {
    backgroundImage: `url("${import.meta.env.BASE_URL}assets/ui/${faction}-town.jpg")`,
  };
}
