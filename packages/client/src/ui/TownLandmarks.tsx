import type { GameState, TownState } from "@homamru/core";
import { buildingStatus } from "../game/townTexts.ts";
import { buildingIcon } from "./BuildingIcon.tsx";

/** Отбирает четыре существующих/доступных здания, сначала уже построенные. */
export function featuredTownBuildings(state: GameState, town: TownState) {
  return state.buildings
    .map((building) => ({ building, status: buildingStatus(state, town, building) }))
    .filter(({ status }) => status.kind !== "blocked")
    .toSorted(
      (left, right) => Number(left.status.kind !== "built") - Number(right.status.kind !== "built"),
    )
    .slice(0, 4);
}

/** Крупные постройки в панораме служат переходами к точным действиям в списке города. */
export function TownLandmarks({
  state,
  town,
  onSelect,
}: {
  readonly state: GameState;
  readonly town: TownState;
  readonly onSelect: (buildingId: string) => void;
}) {
  return (
    <div
      className="town-landmarks"
      data-city-scene={town.faction === "castle" ? "castle-prototype" : undefined}
      role="group"
      aria-label="Построенные и доступные здания; выберите, чтобы перейти к управлению"
    >
      {featuredTownBuildings(state, town).map(({ building, status }, index) => {
        const image = buildingIcon(building.id);
        const stateLabel =
          status.kind === "built"
            ? "Построено"
            : status.kind === "available"
              ? "Доступно для постройки"
              : "Закрыто";
        return (
          <button
            type="button"
            className={`town-landmark town-landmark-${status.kind}`}
            data-building-id={building.id}
            data-building-status={status.kind}
            data-landmark-index={index}
            key={building.id}
            aria-controls={`town-building-${building.id}`}
            aria-label={`${building.name}. ${stateLabel}. Перейти к управлению зданием.`}
            onClick={() => onSelect(building.id)}
          >
            <span className="town-landmark-state" aria-hidden="true" title={stateLabel}>
              {status.kind === "built" ? "✓" : "+"}
            </span>
            <span className="town-landmark-art" aria-hidden="true">
              {building.name.slice(0, 1)}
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
            <span className="town-landmark-name">{building.name}</span>
          </button>
        );
      })}
    </div>
  );
}
