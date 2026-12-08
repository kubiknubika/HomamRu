import { legendMapArt } from "./LegendMapArt.tsx";

/** Значок той же фракции, что на карте; при отсутствии файла остаётся буква. */
export function TownPortrait({ faction }: { readonly faction: string }) {
  const image = legendMapArt("towns", faction);
  return (
    <span className="town-portrait" aria-hidden="true">
      Г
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

/** Название окна города остаётся текстом и доступным именем. */
export function TownTitle({ faction }: { readonly faction: string }) {
  return (
    <div className="town-title">
      <TownPortrait key={faction} faction={faction} />
      Город
    </div>
  );
}

/** Кнопки выбора города и портала сохраняют свои текстовые подписи и действия. */
export function TownChoice({
  faction,
  label,
  onClick,
}: {
  readonly faction: string;
  readonly label: string;
  readonly onClick: () => void;
}) {
  return (
    <button type="button" className="dialog-button town-choice" onClick={onClick}>
      <TownPortrait key={faction} faction={faction} />
      <span>{label}</span>
    </button>
  );
}
