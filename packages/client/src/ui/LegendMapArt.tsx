import { playerColor } from "../game/stubs.ts";

/** Необязательный образец настоящего изображения карты рядом с её заглушкой. */
declare const MAP_ASSETS: readonly string[];

type LegendArtGroup = "mines" | "terrain" | "heroes" | "towns" | "guards";

export function legendMapArt(
  group: LegendArtGroup,
  id: string,
  available: readonly string[] = typeof MAP_ASSETS === "undefined" ? [] : MAP_ASSETS,
): string | undefined {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) return undefined;
  const path = `${group}/${id}.png`;
  return available.includes(path) ? `${import.meta.env.BASE_URL}assets/${path}` : undefined;
}

export function LegendMapArt({
  group,
  id,
  badge,
}: {
  readonly group: LegendArtGroup;
  readonly id: string;
  readonly badge?: { readonly label: string; readonly owner: number } | undefined;
}) {
  const image = legendMapArt(group, id);
  if (image === undefined) return null;
  return (
    <span className="legend-cell legend-art" aria-hidden="true">
      <img
        src={image}
        alt=""
        onError={(event) => {
          if (event.currentTarget.parentElement !== null)
            event.currentTarget.parentElement.hidden = true;
        }}
      />
      {badge !== undefined && (
        <span
          className="legend-art-badge"
          style={{ backgroundColor: `#${playerColor(badge.owner).toString(16).padStart(6, "0")}` }}
        >
          {badge.label}
        </span>
      )}
    </span>
  );
}
