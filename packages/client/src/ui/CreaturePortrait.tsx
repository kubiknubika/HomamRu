/** Значок существа использует тот же необязательный PNG, что охранник на карте. */
declare const MAP_ASSETS: readonly string[];

export function creaturePortrait(
  id: string,
  available: readonly string[] = typeof MAP_ASSETS === "undefined" ? [] : MAP_ASSETS,
): string | undefined {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) return undefined;
  const path = `guards/${id}.png`;
  return available.includes(path) ? `${import.meta.env.BASE_URL}assets/${path}` : undefined;
}

export function CreaturePortrait({ id, name }: { readonly id: string; readonly name: string }) {
  const image = creaturePortrait(id);
  return (
    <span className="creature-portrait" aria-hidden="true">
      {name.slice(0, 1)}
      {image !== undefined && (
        <img
          src={image}
          alt=""
          onError={(event) => {
            event.currentTarget.hidden = true;
          }}
        />
      )}
    </span>
  );
}
