import type { GameState, TownState } from "@homamru/core";
import type { Session } from "../game/session.ts";
import { buildingGives, buildingStatus } from "../game/townTexts.ts";
import { BuildingIcon, buildingIcon } from "./BuildingIcon.tsx";
import { ResourceAmountsView, useResourceStyle } from "./Resources.tsx";

interface TownBuildingDetailProps {
  readonly session: Session;
  readonly state: GameState;
  readonly town: TownState;
  readonly buildingId: string;
  readonly onClose: () => void;
}

/** В городском виде клик по ориентиру открывает короткую карточку его действия. */
export function TownBuildingDetail({
  session,
  state,
  town,
  buildingId,
  onClose,
}: TownBuildingDetailProps) {
  const style = useResourceStyle();
  const building = state.buildings.find((candidate) => candidate.id === buildingId);
  if (building === undefined) return null;
  const status = buildingStatus(state, town, building);
  const image = buildingIcon(building.id);
  return (
    <section
      className="town-building-detail"
      role="region"
      aria-label={`Здание ${building.name}`}
      aria-live="polite"
    >
      <button
        type="button"
        className="town-building-detail-close"
        aria-label="Закрыть сведения о здании"
        onClick={onClose}
      >
        ×
      </button>
      <div className="town-building-detail-main">
        <span className="town-building-detail-art" aria-hidden="true">
          {image === undefined ? (
            building.name.slice(0, 1)
          ) : (
            <BuildingIcon id={building.id} name={building.name} />
          )}
        </span>
        <div className="town-building-detail-copy">
          <h2>{building.name}</h2>
          <p>{buildingGives(state, building) || "Постройка города"}</p>
        </div>
      </div>
      <div className="town-building-detail-footer">
        {status.kind === "built" ? (
          <span className="town-building-detail-status town-building-detail-built">Построено</span>
        ) : status.kind === "available" ? (
          <div className="town-building-detail-cost">
            <span>Цена:</span> <ResourceAmountsView amounts={building.cost} style={style} />
          </div>
        ) : (
          <span className="town-building-detail-status">{status.reason}</span>
        )}
        {status.kind === "available" && (
          <button
            type="button"
            className="town-button town-building-detail-build"
            onClick={() => {
              session.build(building.id);
            }}
          >
            Построить
          </button>
        )}
      </div>
    </section>
  );
}
