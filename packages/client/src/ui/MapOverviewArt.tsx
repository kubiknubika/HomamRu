import { TERRAIN_LAND, TERRAIN_OBSTACLE, TERRAIN_ROAD, TERRAIN_ROUGH } from "@homamru/core";
import type { HeroObservation, ObjectObservation, ObjectState, Resource } from "@homamru/core";
import { memo } from "react";
import { clipViewportToMap } from "../game/mapNavigation.ts";
import type { MapViewport } from "../game/mapNavigation.ts";
import { playerColor } from "../game/stubs.ts";

const HUMAN_HERO_STROKE = "#fff0bd";
const RESOURCE_COLORS: Readonly<Record<Resource, string>> = {
  gold: "#edce55",
  wood: "#a87448",
  ore: "#c4cbd0",
  mercury: "#9ac9df",
  sulfur: "#d7db55",
  crystal: "#e27587",
  gems: "#59c68e",
};

function ownerColor(owner: number): string {
  return `#${playerColor(owner).toString(16).padStart(6, "0")}`;
}

type OverviewTerrainKind = "land" | "obstacle" | "road" | "rough" | "unknown";

function overviewTerrainKind(symbol: string): OverviewTerrainKind {
  switch (symbol) {
    case TERRAIN_OBSTACLE:
      return "obstacle";
    case TERRAIN_ROAD:
      return "road";
    case TERRAIN_ROUGH:
      return "rough";
    case "?":
      return "unknown";
    case TERRAIN_LAND:
    default:
      return "land";
  }
}

export const MiniMapTerrain = memo(function MiniMapTerrain({
  terrain,
  visibleTerrain,
}: {
  readonly terrain: readonly string[];
  readonly visibleTerrain: readonly (readonly boolean[])[];
}) {
  return (
    <g aria-hidden="true">
      {terrain.map((row, y) =>
        [...row].map((symbol, x) => {
          const kind = overviewTerrainKind(symbol);
          const visible = visibleTerrain[y]?.[x] === true;
          const visibility = kind === "unknown" ? "unknown" : visible ? "visible" : "remembered";
          return (
            <rect
              key={`${x}:${y}`}
              x={x}
              y={y}
              width={1}
              height={1}
              className={`map-overview-${kind} map-overview-${visibility}`}
              data-terrain={kind}
              data-visibility={visibility}
            />
          );
        }),
      )}
    </g>
  );
});

function MiniMapObject({ object }: { readonly object: ObjectState }) {
  const x = object.x + 0.5;
  const y = object.y + 0.5;
  switch (object.type) {
    case "town":
      return (
        <rect
          x={x - 0.31}
          y={y - 0.31}
          width={0.62}
          height={0.62}
          rx={0.08}
          fill={ownerColor(object.owner)}
          stroke="#f2d58f"
          strokeWidth={0.1}
        />
      );
    case "mine":
      return (
        <g>
          <path
            d={`M${x} ${y - 0.34} L${x + 0.34} ${y} L${x} ${y + 0.34} L${x - 0.34} ${y} Z`}
            fill="#c8a95e"
            stroke="#17201a"
            strokeWidth={0.09}
          />
          {object.owner !== null && (
            <circle
              cx={x}
              cy={y}
              r={0.12}
              fill={ownerColor(object.owner)}
              stroke="#fff0bd"
              strokeWidth={0.06}
            />
          )}
        </g>
      );
    case "guard":
      return (
        <path
          d={`M${x} ${y - 0.34} L${x + 0.32} ${y + 0.27} L${x - 0.32} ${y + 0.27} Z`}
          fill="#d58a58"
          stroke="#281c17"
          strokeWidth={0.09}
        />
      );
    case "pile":
      return (
        <circle
          cx={x}
          cy={y}
          r={0.22}
          fill={RESOURCE_COLORS[object.resource]}
          stroke="#25251a"
          strokeWidth={0.09}
        />
      );
  }
}

export const MiniMapObjects = memo(function MiniMapObjects({
  objects,
}: {
  readonly objects: readonly ObjectObservation[];
}) {
  return (
    <g aria-hidden="true">
      {objects.map(({ object, current, seenDay }) => (
        <g
          key={object.id}
          className={current ? "map-overview-current" : "map-overview-stale"}
          data-visibility={current ? "visible" : "remembered"}
        >
          {!current && <title>{`Последнее наблюдение: день ${seenDay}`}</title>}
          <MiniMapObject object={object} />
        </g>
      ))}
    </g>
  );
});

export const MiniMapHeroes = memo(function MiniMapHeroes({
  heroes,
  human,
}: {
  readonly heroes: readonly HeroObservation[];
  readonly human: number;
}) {
  return (
    <g aria-hidden="true">
      {heroes.map(({ hero, current, seenDay }) => {
        const x = hero.x + 0.5;
        const y = hero.y + 0.5;
        return (
          <g
            key={hero.id}
            className={current ? "map-overview-current" : "map-overview-stale"}
            data-visibility={current ? "visible" : "remembered"}
          >
            {!current && <title>{`Последнее наблюдение: день ${seenDay}`}</title>}
            <circle
              className="map-overview-hero-marker"
              cx={x}
              cy={y}
              r={0.35}
              fill={ownerColor(hero.owner)}
              stroke={hero.owner === human ? HUMAN_HERO_STROKE : "#151a16"}
              strokeWidth={hero.owner === human ? 0.13 : 0.1}
            />
            <text
              x={x}
              y={y + 0.015}
              textAnchor="middle"
              dominantBaseline="central"
              fill="#101510"
              fontSize={0.34}
              fontWeight={800}
            >
              {hero.owner + 1}
            </text>
          </g>
        );
      })}
    </g>
  );
});

export function MiniMapViewport({
  viewport,
  width,
  height,
}: {
  readonly viewport: MapViewport | null;
  readonly width: number;
  readonly height: number;
}) {
  if (viewport === null) return null;
  const visible = clipViewportToMap(viewport, width, height);
  if (visible.width <= 0 || visible.height <= 0) return null;
  return (
    <rect
      x={visible.x}
      y={visible.y}
      width={visible.width}
      height={visible.height}
      className="map-overview-camera"
      data-testid="map-overview-camera"
      aria-hidden="true"
    />
  );
}
