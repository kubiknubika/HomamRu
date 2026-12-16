import { useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { QUANTITY_SCALE } from "@homamru/core";
import type { GameState } from "@homamru/core";
import { playerColor } from "../game/stubs.ts";
import { Dialog } from "./Dialog.tsx";
import { LegendMapArt } from "./LegendMapArt.tsx";
import { LegendPileArt } from "./LegendPileArt.tsx";

interface LegendProps {
  readonly state: GameState;
  readonly onClose: () => void;
}

/** Строки окна: класс значка (вид — в styles.css, цвета те же, что у заглушек карты) и слова. */
const ROWS = [
  ["legend-hero", "A", "Ваш герой", "heroes", "ratibor", "A", 0],
  [
    "legend-town",
    "Г",
    "Ваш город: стройка, наём, таверна. Цвет — владелец",
    "towns",
    "castle",
    "1",
    0,
  ],
  [
    "legend-hero legend-enemy",
    "B",
    "Герой противника: касание — путь к нему, второе — бой",
    "heroes",
    "velena",
    "B",
    1,
  ],
  [
    "legend-town legend-enemy",
    "Г",
    "Город противника: с гарнизоном или героем — бой, пустой — захват",
    "towns",
    "glade",
    "2",
    1,
  ],
  [
    "legend-guard",
    "О",
    "Охранник: рисунок или буква существа. Сколько их — в подписи",
    "guards",
    "militia",
  ],
  ["legend-mine legend-wood", "", "Лесопилка: дерево каждый день", "mines", "sawmill"],
  ["legend-mine legend-ore", "", "Рудник: руда каждый день", "mines", "ore-pit"],
  ["legend-mine legend-gold", "", "Золотая шахта: золото каждый день", "mines", "gold-mine"],
  [
    "legend-mine legend-mercury",
    "",
    "Лаборатория алхимика: ртуть каждый день",
    "mines",
    "alchemist-lab",
  ],
  ["legend-mine legend-sulfur", "", "Серный карьер: сера каждый день", "mines", "sulfur-dune"],
  [
    "legend-mine legend-crystal",
    "",
    "Кристальная пещера: кристаллы каждый день",
    "mines",
    "crystal-cavern",
  ],
  ["legend-mine legend-gems", "", "Самоцветный пруд: самоцветы каждый день", "mines", "gem-pond"],
  ["legend-flag", "", "Флажок или круг с номером: объект занят, цвет и номер — владелец"],
  ["legend-pile legend-gold", "", "Кучка золота", "piles", "gold"],
  ["legend-pile legend-wood", "", "Кучка дерева", "piles", "wood"],
  ["legend-pile legend-ore", "", "Кучка руды", "piles", "ore"],
  ["legend-pile legend-mercury", "", "Кучка ртути", "piles", "mercury"],
  ["legend-pile legend-sulfur", "", "Кучка серы", "piles", "sulfur"],
  ["legend-pile legend-crystal", "", "Кучка кристаллов", "piles", "crystal"],
  ["legend-pile legend-gems", "", "Кучка самоцветов", "piles", "gems"],
  ["legend-terrain-land", ".", "Равнина (.): 100 очков прямо, 141 по диагонали"],
  ["legend-terrain-road", "=", "Дорога (=): 75 очков прямо, 105 по диагонали"],
  [
    "legend-terrain-rough",
    "~",
    "Трудная местность (~): 150 / 211 без навыка; «Поиск пути» снижает надбавку",
  ],
  ["legend-obstacle", "", "Преграда (#): пройти нельзя", "terrain", "obstacle"],
  ["legend-dot legend-today", "", "Путь: сюда герой дойдёт сегодня"],
  ["legend-dot legend-later", "", "Путь: сюда — в следующие дни"],
  ["legend-ring", "", "Здесь герой остановится сегодня"],
  ["legend-cross", "✕", "Сюда дойти нельзя"],
  ["legend-zone", "", "Зона охранника: остановка здесь — бой"],
] as const;

const normalize = (text: string): string => text.toLocaleLowerCase("ru").replaceAll("ё", "е");

/** Поиск только по открытым названиям из справочника, без чтения расположения или армий. */
export function legendCreatures(state: GameState, query: string) {
  const needle = normalize(query.trim());
  return state.creatures.filter((creature) => normalize(creature.name).includes(needle));
}

function LegendRows({ start, end }: { readonly start: number; readonly end: number }) {
  return (
    <div className="legend">
      {ROWS.slice(start, end).map(([icon, letter, text, group, id, badge, owner]) => (
        <div key={text} className="legend-row">
          <span className="legend-cell">
            <span className={`legend-icon ${icon}`}>{letter}</span>
          </span>
          {group !== undefined && group !== "piles" && id !== undefined && (
            <LegendMapArt
              group={group}
              id={id}
              badge={
                badge !== undefined && owner !== undefined ? { label: badge, owner } : undefined
              }
            />
          )}
          {group === "piles" && <LegendPileArt resource={id} />}
          <span>{text}</span>
        </div>
      ))}
    </div>
  );
}

/** Справка карты: примеры не раскрывают расположение объектов в партии. */
export function Legend({ state, onClose }: LegendProps) {
  const dialog = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const creatures = legendCreatures(state, query);
  const sections = [
    ["map-legend-objects", "Объекты"],
    ["map-legend-resources", "Ресурсы"],
    ["map-legend-path", "Путь"],
    ["map-legend-players", "Игроки"],
    ["map-legend-count", "Количество"],
    ["map-legend-creatures", "Существа"],
    ["map-legend-controls", "Управление"],
  ] as const;
  const navigate = (id: string): void => {
    dialog.current?.querySelector(`#${id}`)?.scrollIntoView({ block: "start" });
  };
  const keyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    } else if (event.key === "Tab") {
      const controls = dialog.current?.querySelectorAll<HTMLElement>(
        "button:not(:disabled), input:not(:disabled)",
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
      title="Обозначения"
      className="map-legend-dialog"
      ref={dialog}
      modal
      onKeyDown={keyDown}
    >
      <div className="map-legend-toolbar">
        <button type="button" className="circle-nav-button" autoFocus onClick={onClose}>
          Закрыть
        </button>
        <nav className="map-legend-nav" aria-label="Разделы обозначений карты">
          {sections
            .filter(([id]) => id !== "map-legend-players" || state.players.length > 2)
            .map(([id, label]) => (
              <button
                key={id}
                type="button"
                className="circle-nav-button"
                onClick={() => navigate(id)}
              >
                {label}
              </button>
            ))}
        </nav>
      </div>
      <div className="dialog-text">
        Слева показаны заглушки карты, рядом — примеры доступных рисунков. Герои, города и их метки
        показаны для примера: в вашей партии они могут отличаться.
      </div>
      <section aria-labelledby="map-legend-objects">
        <h3 id="map-legend-objects">Герои, города и шахты</h3>
        <LegendRows start={0} end={13} />
      </section>
      <section aria-labelledby="map-legend-resources">
        <h3 id="map-legend-resources">Ресурсы и местность</h3>
        <LegendRows start={13} end={24} />
      </section>
      <section aria-labelledby="map-legend-path">
        <h3 id="map-legend-path">Путь и зона охранника</h3>
        <LegendRows start={24} end={ROWS.length} />
      </section>
      {state.players.length > 2 && (
        <section aria-labelledby="map-legend-players">
          <h3 id="map-legend-players">Игроки</h3>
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
        </section>
      )}
      <section className="dialog-text" aria-labelledby="map-legend-count">
        <h3 id="map-legend-count">Сколько охранников — от меньшего к большему</h3>
        {QUANTITY_SCALE.map((step) => (
          <div key={step.word}>
            {step.word}: {step.range}
          </div>
        ))}
      </section>
      <section className="dialog-text" aria-labelledby="map-legend-creatures">
        <h3 id="map-legend-creatures">Буквы охранников</h3>
        <label className="map-legend-search">
          Поиск существа
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        {query.trim() !== "" && <div role="status">Найдено: {creatures.length}</div>}
        <ul className="map-legend-creatures">
          {creatures.map((creature) => (
            <li key={creature.id}>
              {creature.name.slice(0, 1).toUpperCase()} — {creature.name}
            </li>
          ))}
        </ul>
      </section>
      <section className="dialog-text" aria-labelledby="map-legend-controls">
        <h3 id="map-legend-controls">Управление</h3>
        Первое касание показывает путь, второе — отправляет героя. Удержание пальца на объекте —
        подпись.
      </section>
    </Dialog>
  );
}
