import { MAP_COUNT, mapLabel, mapPickerLabel } from "../game/maps.ts";

const MAP_INDEXES = Array.from({ length: MAP_COUNT }, (_, index) => index);

export function MapPicker({
  activeMapIndex,
  onSelect,
}: {
  readonly activeMapIndex: number;
  readonly onSelect: (mapIndex: number) => void;
}) {
  return (
    <select
      className="hud hud-map-switch"
      aria-label="Карта"
      title={mapLabel(activeMapIndex)}
      value={activeMapIndex}
      onChange={(event) => onSelect(Number(event.target.value))}
    >
      {MAP_INDEXES.map((index) => (
        <option key={index} value={index} aria-label={mapLabel(index)}>
          {mapPickerLabel(index)}
        </option>
      ))}
    </select>
  );
}
