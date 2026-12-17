import { RESOURCES } from "@homamru/core";
import type { Resource, ResourceAmounts, Resources } from "@homamru/core";
import { Fragment, useState, useSyncExternalStore } from "react";
import { RESOURCE_NAMES } from "../game/captions.ts";
import {
  getResourceStyle,
  resourceStylePath,
  subscribeResourceStyle,
} from "../game/resourceStyle.ts";
import type { ResourceStyle } from "../game/resourceStyle.ts";

declare const RESOURCE_ASSETS: readonly string[];
declare const MAP_ASSETS: readonly string[];

/** Собственные условные значки: форма дополняет название и цвет, а не заменяет их. */
export function ResourceIcon({
  resource,
  style,
}: {
  readonly resource: Resource;
  readonly style: ResourceStyle;
}) {
  const [failed, setFailed] = useState(false);
  const path = resourceStylePath(style, resource);
  const assets = typeof RESOURCE_ASSETS === "undefined" ? [] : RESOURCE_ASSETS;
  const mapAssets = typeof MAP_ASSETS === "undefined" ? [] : MAP_ASSETS;
  const fallback = `piles/${resource}.png`;
  const image =
    path !== null && assets.includes(path)
      ? path
      : path !== null && mapAssets.includes(fallback)
        ? fallback
        : null;
  if (image !== null && !failed) {
    return (
      <img
        className="resource-icon"
        src={`./assets/${image}`}
        alt=""
        aria-hidden="true"
        onError={() => setFailed(true)}
      />
    );
  }
  const shapes = {
    gold: (
      <>
        <circle cx="12" cy="12" r="8" />
        <circle cx="12" cy="12" r="4.5" />
        <path d="M10 12h4M12 10v4" />
      </>
    ),
    wood: (
      <>
        <path d="M3 15 16 5l5 4L8 19z" />
        <path d="m5 14 5 4M15 6l5 4" />
        <circle cx="7.5" cy="16.5" r="1.3" />
      </>
    ),
    ore: (
      <>
        <path d="m3 17 3-8 5-3 3 2 4-1 3 9-4 3H7z" />
        <path d="m6 9 4 4 1-7m-1 7 7 6m-7-6-3 6m7-11 2 5 5 3" />
      </>
    ),
    mercury: (
      <>
        <path d="M12 3C9 8 6 10 6 14a6 6 0 0 0 12 0c0-4-3-6-6-11Z" />
        <path d="M9 14c0 1.5.7 2.5 2 3" />
      </>
    ),
    sulfur: (
      <>
        <path d="m3 18 3-7 4 2 3-7 4 3 4 9z" />
        <path d="m6 11 4 7m3-12 3 12" />
      </>
    ),
    crystal: (
      <>
        <path d="m12 2 6 6-2 11-4 3-4-3L6 8z" />
        <path d="m6 8 6 3 6-3m-6 3v11m0-20v9" />
      </>
    ),
    gems: (
      <>
        <path d="M5 5h14l3 6-10 10L2 11z" />
        <path d="M2 11h20M5 5l4 6 3 10 3-10 4-6M9 11l3-6 3 6" />
      </>
    ),
  } satisfies Record<Resource, React.ReactNode>;
  return (
    <svg
      className="resource-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      {shapes[resource]}
    </svg>
  );
}

/** Тот же выбор стиля на всём экране, в том числе в ценах и на рынке. */
export function useResourceStyle(): ResourceStyle {
  return useSyncExternalStore<ResourceStyle>(
    subscribeResourceStyle,
    getResourceStyle,
    () => "classic",
  );
}

/** Список цен: значки декоративны, текст и порядок совпадают с amountsText. */
export function ResourceAmountsView({
  amounts,
  style,
}: {
  readonly amounts: ResourceAmounts;
  readonly style: ResourceStyle;
}) {
  const resources = RESOURCES.filter((resource) => (amounts[resource] ?? 0) > 0);
  if (resources.length === 0) return <>бесплатно</>;
  return (
    <>
      {resources.map((resource, index) => (
        <Fragment key={resource}>
          {index > 0 && ", "}
          <span className={`town-resource-amount hud-resource-${resource}`}>
            <ResourceIcon key={`${style}-${resource}`} resource={resource} style={style} />
            <span>
              {RESOURCE_NAMES[resource]} {amounts[resource]}
            </span>
          </span>
        </Fragment>
      ))}
    </>
  );
}

/** Одинаковые подписи ресурсов в карте и городе; без файлов ассетов не исчезают. */
export function ResourceBar({
  resources,
  variant = "town",
}: {
  readonly resources: Resources;
  readonly variant?: "map" | "town";
}) {
  const style = useResourceStyle();
  return (
    <div className={`hud-resources${variant === "map" ? " hud-resources-map" : ""}`}>
      {RESOURCES.map((resource) => (
        <span key={resource} className={`hud-resource hud-resource-${resource}`}>
          <ResourceIcon key={`${style}-${resource}`} resource={resource} style={style} />
          {variant === "map" ? (
            <span className="hud-resource-data">
              <span className="hud-resource-name">{RESOURCE_NAMES[resource]}</span>
              <strong className="hud-resource-amount">{resources[resource]}</strong>
            </span>
          ) : (
            <span>
              {RESOURCE_NAMES[resource]} {resources[resource]}
            </span>
          )}
        </span>
      ))}
    </div>
  );
}
