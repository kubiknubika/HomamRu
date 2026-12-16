import { TEXT } from "./texts.ts";

/** Статус не перехватывает ввод; App управляет доступностью кнопки при окнах и настройках. */
export function SaveSlowNotice({
  onDetails,
  detailsEnabled,
}: {
  readonly onDetails: () => void;
  readonly detailsEnabled: boolean;
}) {
  return (
    <div className="save-slow">
      <span role="status">{TEXT.storageSlow}</span>
      {detailsEnabled && (
        <button type="button" aria-label="Подробнее о сохранении" onClick={onDetails}>
          Подробнее
        </button>
      )}
    </div>
  );
}
