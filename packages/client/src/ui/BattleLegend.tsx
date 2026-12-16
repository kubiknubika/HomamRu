import { useRef } from "react";
import type { KeyboardEvent } from "react";
import { battleFieldImage } from "../battle/battleAssets.ts";
import {
  CELL_LOOK_COLORS,
  CELL_MARK_STYLES,
  RING_MARK_STYLES,
  TOWER_COLOR,
  TOWER_FLAG_COLOR,
} from "../battle/battleStubs.ts";
import { Dialog } from "./Dialog.tsx";
import { BattlePortrait } from "./BattlePortrait.tsx";

/** Статические примеры, не сведения о текущих клетках или скрытых ловушках. */
const FIELD = [
  ["obstacle", "obstacle", "Препятствие: пройти нельзя."],
  ["forceField", "force-field", "Силовое поле: встать нельзя."],
  ["fireWall", "fire-wall", "Стена огня: обжигает вошедший отряд."],
  ["quicksand", "quicksand", "Зыбучие пески: свои видны, чужие скрыты до обнаружения."],
  ["mine", "mine", "Мина: свои видны, чужие скрыты, пока не открыты."],
  ["segment", "wall", "Стена: целый участок."],
  ["cracked", "wall-cracked", "Стена: повреждённый участок."],
  ["gate", "gate", "Закрытые ворота."],
  ["gateOpen", "gate-open", "Открытые ворота."],
  ["moat", "moat", "Ров: урон и остановка при входе."],
] as const;
const CELLS = [
  ["reach", "Клетка, доступная вашему отряду."],
  ["otherReach", "Клетка, доступная рассматриваемому отряду."],
  ["overlap", "Клетка, доступная обоим отрядам."],
  ["path", "Путь выбранного перемещения или удара."],
  ["moveChoice", "Выбранная клетка движения."],
  ["attackCell", "Отсюда можно ударить выбранного врага."],
  ["attackChoice", "Выбранная клетка для удара."],
  ["spellArea", "Клетка цели или области заклинания."],
] as const;
const RINGS = [
  ["active", "Отряд, чей сейчас ход."],
  ["attackable", "Доступный для атаки враг или вражеская цель заклинания."],
  ["target", "Выбранный отряд."],
  ["inspected", "Рассматриваемый отряд."],
  ["spellAlly", "Свой отряд — возможная цель заклинания."],
  ["spellOwn", "Свой отряд под заклинанием по площади или отдаваемый при «Жертве»."],
] as const;

const hex = (color: number) => `#${color.toString(16).padStart(6, "0")}`;

function FieldExample({
  id,
  color,
  flag = false,
}: {
  readonly id: string;
  readonly color: number;
  readonly flag?: boolean;
}) {
  const src = battleFieldImage(id);
  return (
    <span className="battle-legend-cell" style={{ backgroundColor: hex(color) }} aria-hidden="true">
      {flag && (
        <span className="battle-legend-flag" style={{ borderLeftColor: hex(TOWER_FLAG_COLOR) }} />
      )}
      {src !== undefined && (
        <img
          src={src}
          alt=""
          onError={(event) => {
            event.currentTarget.hidden = true;
          }}
        />
      )}
    </span>
  );
}

/** Объяснения цветов и рисунков без чтения текущего игрового состояния. */
export function BattleLegendContent() {
  return (
    <div className="battle-legend">
      <p>
        Здесь показаны примеры, а не текущее расположение объектов. Скрытые чужие ловушки не
        раскрываются.
      </p>
      <section aria-labelledby="battle-legend-field">
        <h3 id="battle-legend-field">Поле и осада</h3>
        {FIELD.map(([look, id, text]) => (
          <div className="battle-legend-row" key={look}>
            <FieldExample id={id} color={CELL_LOOK_COLORS[look]} />
            <span>{text}</span>
          </div>
        ))}
        <div className="battle-legend-row">
          <FieldExample id="tower" color={TOWER_COLOR} flag />
          <span>Башня обороняющегося; синий флажок обозначает сторону.</span>
        </div>
      </section>
      <section aria-labelledby="battle-legend-cells">
        <h3 id="battle-legend-cells">Подсветка клеток</h3>
        {CELLS.map(([mark, text]) => (
          <div className="battle-legend-row" key={mark}>
            <span
              className="battle-legend-cell"
              aria-hidden="true"
              style={{ backgroundColor: hex(CELL_LOOK_COLORS.field) }}
            >
              <span
                className="battle-legend-fill"
                style={{
                  backgroundColor: hex(CELL_MARK_STYLES[mark].color),
                  opacity: CELL_MARK_STYLES[mark].alpha,
                }}
              />
            </span>
            <span>{text}</span>
          </div>
        ))}
      </section>
      <section aria-labelledby="battle-legend-rings">
        <h3 id="battle-legend-rings">Кольца и метки отрядов</h3>
        {RINGS.map(([mark, text]) => (
          <div className="battle-legend-row" key={mark}>
            <span
              className="battle-legend-ring"
              aria-hidden="true"
              style={{ borderColor: hex(RING_MARK_STYLES[mark].color) }}
            />
            <span>{text}</span>
          </div>
        ))}
        <div className="battle-legend-row">
          <span className="battle-legend-unit battle-legend-unit-1" aria-hidden="true">
            <BattlePortrait id="slinger" name="Пращник" />
            <span className="battle-legend-shooter" />
            <span className="battle-legend-effect good" />
            <span className="battle-legend-effect bad" />
            <span className="battle-legend-count">1: 12</span>
          </span>
          <span>
            Пример: сторона 1, 12 существ. Жёлтый треугольник — стрелок; зелёная и красная точки —
            полезные и вредные эффекты.
          </span>
        </div>
        <div className="battle-legend-row">
          <span className="battle-legend-unit battle-legend-unit-2" aria-hidden="true">
            <BattlePortrait id="slinger" name="Пращник" />
            <span className="battle-legend-count">2: 10</span>
          </span>
          <span>Пример: сторона 2, 10 существ. Полные сведения доступны при осмотре отряда.</span>
        </div>
      </section>
      <p>
        Первое касание выбирает цель или клетку, повторное подтверждает действие. Удержание
        показывает сведения; подсказка над панелью объясняет текущий выбор.
      </p>
    </div>
  );
}

export function BattleLegend({ onClose }: { readonly onClose: () => void }) {
  const dialog = useRef<HTMLDivElement>(null);
  const navigate = (id: string): void => {
    dialog.current?.querySelector(`#${id}`)?.scrollIntoView({ block: "start" });
  };
  const keyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    } else if (event.key === "Tab") {
      const buttons = dialog.current?.querySelectorAll<HTMLButtonElement>("button");
      const first = buttons?.[0];
      const last = buttons?.[buttons.length - 1];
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
      title="Обозначения боя"
      className="battle-legend-dialog battle-field-dialog"
      ref={dialog}
      modal
      onKeyDown={keyDown}
    >
      <nav className="battle-legend-nav" aria-label="Разделы обозначений боя">
        <button type="button" className="circle-nav-button" autoFocus onClick={onClose}>
          Закрыть
        </button>
        <button
          type="button"
          className="circle-nav-button"
          onClick={() => navigate("battle-legend-field")}
        >
          Поле и осада
        </button>
        <button
          type="button"
          className="circle-nav-button"
          onClick={() => navigate("battle-legend-cells")}
        >
          Клетки
        </button>
        <button
          type="button"
          className="circle-nav-button"
          onClick={() => navigate("battle-legend-rings")}
        >
          Отряды
        </button>
      </nav>
      <BattleLegendContent />
    </Dialog>
  );
}
