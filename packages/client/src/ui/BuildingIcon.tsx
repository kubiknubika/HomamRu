/** Необязательный значок постройки; отсутствие файла оставляет обычную текстовую строку. */
declare const BUILDING_PICTURES: readonly string[];

export function buildingIcon(
  id: string,
  available: readonly string[] = typeof BUILDING_PICTURES === "undefined" ? [] : BUILDING_PICTURES,
): string | undefined {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || !available.includes(id)) return undefined;
  return `${import.meta.env.BASE_URL}assets/ui/building-${id}.png`;
}

export function BuildingIcon({ id, name }: { readonly id: string; readonly name: string }) {
  const image = buildingIcon(id);
  if (image === undefined) return null;
  return (
    <span className="building-icon" aria-hidden="true">
      {name.slice(0, 1)}
      <img
        src={image}
        alt=""
        onError={(event) => {
          event.currentTarget.hidden = true;
        }}
      />
    </span>
  );
}
