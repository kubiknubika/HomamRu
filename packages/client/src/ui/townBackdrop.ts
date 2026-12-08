/** Изображение необязательно, отсутствующую фракцию не подменяем чужим городом. */
declare const TOWN_BACKDROPS: readonly string[];

export function townBackdrop(
  faction: string,
  available: readonly string[] = typeof TOWN_BACKDROPS === "undefined" ? [] : TOWN_BACKDROPS,
): { backgroundImage: string } | undefined {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(faction) || !available.includes(faction)) return undefined;
  return {
    backgroundImage: `linear-gradient(90deg, rgb(20 25 22 / 97%) 0%, rgb(20 25 22 / 88%) 60%, rgb(20 25 22 / 65%) 100%), url("${import.meta.env.BASE_URL}assets/ui/${faction}-town.jpg")`,
  };
}
