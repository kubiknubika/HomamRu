import { QUANTITY_SCALE } from "@homamru/core";
import type { GameState } from "@homamru/core";
import { playerColor } from "../game/stubs.ts";
import { Dialog, DialogButton } from "./Dialog.tsx";

interface LegendProps {
  readonly state: GameState;
  readonly onClose: () => void;
}

/** Строки окна: класс значка (вид — в styles.css, цвета те же, что у заглушек карты) и слова. */
const ROWS = [
  ["legend-hero", "А", "Ваш герой"],
  ["legend-town", "Г", "Ваш город: стройка, наём, таверна. Цвет — владелец"],
  ["legend-hero legend-enemy", "Б", "Герой противника: касание — путь к нему, второе — бой"],
  [
    "legend-town legend-enemy",
    "Г",
    "Город противника: с гарнизоном или героем — бой, пустой — захват",
  ],
  ["legend-guard", "О", "Охранник: рисунок или буква существа. Сколько их — в подписи"],
  ["legend-mine legend-wood", "", "Лесопилка: дерево каждый день"],
  ["legend-mine legend-ore", "", "Рудник: руда каждый день"],
  ["legend-mine legend-gold", "", "Золотая шахта: золото каждый день"],
  ["legend-mine legend-mercury", "", "Лаборатория алхимика: ртуть каждый день"],
  ["legend-mine legend-sulfur", "", "Серный карьер: сера каждый день"],
  ["legend-mine legend-crystal", "", "Кристальная пещера: кристаллы каждый день"],
  ["legend-mine legend-gems", "", "Самоцветный пруд: самоцветы каждый день"],
  ["legend-flag", "", "Флажок или круг с номером: объект занят, цвет и номер — владелец"],
  ["legend-pile legend-gold", "", "Кучка ресурса: рисунок или ромб цвета ресурса"],
  ["legend-obstacle", "", "Препятствие: пройти нельзя"],
  ["legend-dot legend-today", "", "Путь: сюда герой дойдёт сегодня"],
  ["legend-dot legend-later", "", "Путь: сюда — в следующие дни"],
  ["legend-ring", "", "Здесь герой остановится сегодня"],
  ["legend-cross", "✕", "Сюда дойти нельзя"],
  ["legend-zone", "", "Зона охранника: остановка здесь — бой"],
] as const;

/**
 * Условные обозначения карты. Окно временное: пока на карте заглушки (догма 14),
 * по виду значка не понять, что это.
 */
export function Legend({ state, onClose }: LegendProps) {
  const letters = state.creatures
    .map((creature) => `${creature.name.slice(0, 1).toUpperCase()} — ${creature.name}`)
    .join(", ");
  return (
    <Dialog title="Обозначения">
      <div className="dialog-text">
        Значки ниже показывают заглушки; некоторые объекты на карте уже изображены рисунками.
      </div>
      <div className="legend">
        {ROWS.map(([icon, letter, text]) => (
          <div key={text} className="legend-row">
            <span className="legend-cell">
              <span className={`legend-icon ${icon}`}>{letter}</span>
            </span>
            <span>{text}</span>
          </div>
        ))}
      </div>
      {state.players.length > 2 && (
        <div className="legend">
          {state.players.map((player) => (
            <div key={player.id} className="legend-row">
              <span className="legend-cell">
                <span
                  className="legend-icon legend-hero"
                  style={{
                    backgroundColor: `#${playerColor(player.id).toString(16).padStart(6, "0")}`,
                  }}
                />
              </span>
              <span>
                Игрок {player.id + 1}
                {player.kind === "human" ? " — вы" : " — компьютер"}
              </span>
            </div>
          ))}
        </div>
      )}
      <div className="dialog-text">Буквы охранников: {letters}.</div>
      <div className="dialog-text">
        <b>Сколько охранников — от меньшего к большему</b>
        {QUANTITY_SCALE.map((step) => (
          <div key={step.word}>
            {step.word}: {step.range}
          </div>
        ))}
      </div>
      <div className="dialog-text">
        Первое касание показывает путь, второе — отправляет героя. Удержание пальца на объекте —
        подпись.
      </div>
      <DialogButton label="Закрыть" onClick={onClose} />
    </Dialog>
  );
}
