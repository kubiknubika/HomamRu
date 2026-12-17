import type { GameState, ObjectState, Position } from "@homamru/core";
import { useRef, useState, useSyncExternalStore } from "react";
import type { CSSProperties, KeyboardEvent, PointerEvent } from "react";
import { mapCellAtPoint, moveMapCursor } from "../game/mapNavigation.ts";
import type { MapNavigator } from "../game/mapNavigation.ts";
import { activeHero, humanOf, mapPresentation } from "../game/view.ts";
import type { MapPresentation } from "../game/view.ts";
import { Dialog, DialogButton } from "./Dialog.tsx";
import {
  MiniMapHeroes,
  MiniMapObjects,
  MiniMapTerrain,
  MiniMapViewport,
} from "./MapOverviewArt.tsx";

interface MapOverviewProps {
  readonly state: GameState;
  readonly navigation: MapNavigator;
  readonly onClose: () => void;
}

function mapObjectsSummary(presentation: MapPresentation): readonly string[] {
  const count = (type: ObjectState["type"]): number =>
    presentation.objects.filter((observation) => observation.object.type === type).length;
  return [
    `Известные герои: ${presentation.heroes.length}`,
    `Города: ${count("town")}`,
    `Шахты: ${count("mine")}`,
    `Охрана: ${count("guard")}`,
    `Ресурсы: ${count("pile")}`,
  ];
}

function markerKey(className: string, label: string) {
  return (
    <span className="map-overview-key-item" key={label}>
      <span className={`map-overview-key-mark ${className}`} aria-hidden="true" />
      {label}
    </span>
  );
}

function movedText(cell: Position): string {
  return `Обзор перемещён к клетке ${cell.x + 1}, ${cell.y + 1}.`;
}

/** Крупный обзор: рельеф, игровые объекты, герои и текущая рамка камеры. */
export function MapOverview({ state, navigation, onClose }: MapOverviewProps) {
  const dialog = useRef<HTMLDivElement>(null);
  const [target, setTarget] = useState<Position>(() => {
    const hero = activeHero(state);
    return hero ?? { x: Math.floor(state.map.width / 2), y: Math.floor(state.map.height / 2) };
  });
  const [status, setStatus] = useState("Касание или щелчок по карте перемещает обзор.");
  const viewport = useSyncExternalStore(
    navigation.subscribe,
    navigation.getSnapshot,
    navigation.getSnapshot,
  );
  const hero = activeHero(state);
  const map = state.map;
  const presentation = mapPresentation(state);
  const visibleViewport = viewport?.mapId === map.id ? viewport : null;
  const aspect = map.width / map.height;
  const mapStyle = {
    "--map-aspect": String(aspect),
    "--map-max-width": `${aspect * 54}dvh`,
    "--map-max-width-px": `${aspect * 560}px`,
    "--map-short-max-width": `${aspect * 43}dvh`,
    "--map-short-max-width-px": `${aspect * 260}px`,
  } as CSSProperties;
  const destination = (cell: Position): void => {
    setTarget(cell);
    if (navigation.navigateTo(map.id, cell)) setStatus(movedText(cell));
  };
  const pointerDown = (event: PointerEvent<SVGSVGElement>): void => {
    if (event.button !== 0) return;
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const cell = mapCellAtPoint(event.clientX, event.clientY, rect, map.width, map.height);
    if (cell !== null) destination(cell);
  };
  const keyDownMap = (event: KeyboardEvent<SVGSVGElement>): void => {
    const next = moveMapCursor(target, event.key, map.width, map.height);
    if (next !== null) {
      event.preventDefault();
      setTarget(next);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      destination(target);
    }
  };
  const keyDownDialog = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    } else if (event.key === "Tab") {
      const controls = dialog.current?.querySelectorAll<HTMLElement>(
        "button:not(:disabled), [tabindex='0']",
      );
      const first = controls?.[0];
      const last = controls?.[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
  };

  return (
    <Dialog
      title={`Обзор карты — ${map.name}`}
      className="map-overview-dialog"
      ref={dialog}
      modal
      onKeyDown={keyDownDialog}
    >
      <div className="map-overview-toolbar">
        <button
          type="button"
          className="dialog-button map-overview-close"
          autoFocus
          onClick={onClose}
        >
          Закрыть
        </button>
        {hero !== undefined && (
          <DialogButton label="К герою" onClick={() => destination({ x: hero.x, y: hero.y })} />
        )}
        <span className="map-overview-position" aria-live="polite">
          Клетка {target.x + 1}, {target.y + 1} · {map.width} × {map.height}
        </span>
      </div>
      <div className="dialog-text map-overview-instructions">
        {status} Стрелки выбирают клетку, Enter перемещает обзор. Игровые правила и состояние партии
        не меняются.
      </div>
      <div className="map-overview-stage">
        <svg
          className="map-overview-svg"
          viewBox={`0 0 ${map.width} ${map.height}`}
          preserveAspectRatio="none"
          style={mapStyle}
          role="application"
          tabIndex={0}
          aria-label={`Мини-карта ${map.name}. Стрелки выбирают клетку, Enter перемещает обзор. Сейчас выбрана клетка ${target.x + 1}, ${target.y + 1}.`}
          onPointerDown={pointerDown}
          onKeyDown={keyDownMap}
        >
          <title>{`Рельеф и объекты карты ${map.name}`}</title>
          <rect width={map.width} height={map.height} className="map-overview-base" />
          <MiniMapTerrain
            terrain={presentation.terrain}
            visibleTerrain={presentation.visibleTerrain}
          />
          <MiniMapObjects objects={presentation.objects} />
          <MiniMapHeroes heroes={presentation.heroes} human={humanOf(state)} />
          <MiniMapViewport viewport={visibleViewport} width={map.width} height={map.height} />
          <rect
            x={target.x}
            y={target.y}
            width={1}
            height={1}
            className="map-overview-target"
            data-testid="map-overview-target"
            aria-hidden="true"
          />
        </svg>
      </div>
      <div className="map-overview-key" aria-label="Условные обозначения обзора карты">
        {markerKey("map-overview-key-land", "равнина")}
        {markerKey("map-overview-key-road", "дорога")}
        {markerKey("map-overview-key-rough", "трудная местность")}
        {markerKey("map-overview-key-obstacle", "преграда")}
        {markerKey("map-overview-key-unknown", "неизведано")}
        {markerKey("map-overview-key-current", "видно сейчас")}
        {markerKey("map-overview-key-remembered", "разведано ранее")}
        {markerKey("map-overview-key-town", "город")}
        {markerKey("map-overview-key-mine", "шахта")}
        {markerKey("map-overview-key-guard", "охрана")}
        {markerKey("map-overview-key-pile", "ресурсы")}
        {markerKey("map-overview-key-hero", "герой / цвет игрока")}
        {markerKey("map-overview-key-camera", "видимая область")}
      </div>
      <div className="map-overview-counts" aria-label="Состав карты">
        {mapObjectsSummary(presentation).map((line) => (
          <span key={line}>{line}</span>
        ))}
      </div>
      {visibleViewport === null && (
        <div className="map-overview-loading" role="status">
          Камера карты ещё загружается; переход будет доступен через мгновение.
        </div>
      )}
    </Dialog>
  );
}
