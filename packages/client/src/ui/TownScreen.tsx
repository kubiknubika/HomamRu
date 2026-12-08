import { guildLevel } from "@homamru/core";
import type { GameState, TownState } from "@homamru/core";
import { useRef, useState, useSyncExternalStore } from "react";
import { hasMarket } from "../game/marketTexts.ts";
import type { Session } from "../game/session.ts";
import { buildingGives, buildingStatus, recruitRows } from "../game/townTexts.ts";
import type { RecruitRow } from "../game/townTexts.ts";
import { Messages } from "./Messages.tsx";
import { ResourceAmountsView, ResourceBar, ResourceIcon, useResourceStyle } from "./Resources.tsx";
import { CreaturePortrait } from "./CreaturePortrait.tsx";
import { BuildingIcon } from "./BuildingIcon.tsx";
import { townBackdrop } from "./townBackdrop.ts";
import { TownArmies } from "./TownArmies.tsx";
import { TownTitle } from "./TownPortrait.tsx";
import { TownNavigation } from "./TownNavigation.tsx";
import { TownMarket } from "./TownMarket.tsx";
import { TownGuild } from "./TownGuild.tsx";
import { TownTavern } from "./TownTavern.tsx";

interface TownScreenProps {
  readonly session: Session;
  readonly town: TownState;
  readonly onSettings: () => void;
}

interface SectionProps {
  readonly session: Session;
  readonly state: GameState;
  readonly town: TownState;
}

/** Раздел «Здания»: все здания и что с каждым можно сделать. */
function Buildings({ session, state, town }: SectionProps) {
  const style = useResourceStyle();
  return (
    <section className="town-section" data-town-section="buildings">
      <h2 className="town-heading">Здания</h2>
      {state.buildings.map((building) => {
        const status = buildingStatus(state, town, building);
        return (
          <div key={building.id} className="town-row town-building">
            <BuildingIcon id={building.id} name={building.name} />
            <div className="town-row-text">
              <b>{building.name}</b>
              <div className="town-dim">{buildingGives(state, building)}</div>
              {status.kind !== "built" && (
                <div className="town-dim">
                  Цена: <ResourceAmountsView amounts={building.cost} style={style} />
                </div>
              )}
              {status.kind === "blocked" && <div className="town-reason">{status.reason}</div>}
            </div>
            {status.kind === "built" && <span className="town-built">построено</span>}
            {status.kind === "available" && (
              <button
                type="button"
                className="town-button"
                onClick={() => {
                  session.build(building.id);
                }}
              >
                Построить
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
}

interface RecruitLineProps {
  readonly row: RecruitRow;
  readonly onRecruit: (count: number) => void;
}

/** Строка найма: существо, числа и выбор, сколько нанять. */
function RecruitLine({ row, onRecruit }: RecruitLineProps) {
  const style = useResourceStyle();
  const [wanted, setWanted] = useState(0);
  // Золота стало меньше или существ наняли — выбранное число не больше возможного.
  const count = Math.min(wanted, row.affordable);
  const { creature } = row;
  return (
    <div className="town-row town-recruit">
      <div className="recruit-info">
        <CreaturePortrait id={creature.id} name={creature.name} />
        <div className="town-row-text">
          <b>{creature.name}</b>
          <div className="town-dim">
            ждёт найма: {row.available} · цена:{" "}
            <span className="town-gold-amount">
              <ResourceIcon key={style} resource="gold" style={style} />
              {creature.price} золота
            </span>{" "}
            · прирост: {row.growth} в неделю
          </div>
          <div>
            Выбрано: {count} —{" "}
            <span className="town-gold-amount">
              <ResourceIcon key={style} resource="gold" style={style} />
              {count * creature.price} золота
            </span>
          </div>
        </div>
      </div>
      <div className="town-controls">
        <button
          type="button"
          className="town-button town-step"
          aria-label="Меньше"
          disabled={count <= 0}
          onClick={() => {
            setWanted(count - 1);
          }}
        >
          −
        </button>
        <button
          type="button"
          className="town-button town-step"
          aria-label="Больше"
          disabled={count >= row.affordable}
          onClick={() => {
            setWanted(count + 1);
          }}
        >
          +
        </button>
        <button
          type="button"
          className="town-button"
          disabled={row.affordable <= 0}
          onClick={() => {
            setWanted(row.affordable);
          }}
        >
          Все
        </button>
        <button
          type="button"
          className="town-button town-go"
          disabled={count <= 0}
          onClick={() => {
            onRecruit(count);
            setWanted(0);
          }}
        >
          Нанять
        </button>
      </div>
    </div>
  );
}

/** Раздел «Наём»: строка на каждое построенное жилище. Нанятые идут в гарнизон. */
function Recruitment({ session, state, town }: SectionProps) {
  const rows = recruitRows(state, town);
  return (
    <section className="town-section" data-town-section="recruitment">
      <h2 className="town-heading">Наём</h2>
      {rows.length === 0 && <div className="town-dim">Жилищ нет: постройте двор ополченцев.</div>}
      {rows.map((row) => (
        <RecruitLine
          key={row.creature.id}
          row={row}
          onRecruit={(count) => {
            session.recruit(row.creature.id, count);
          }}
        />
      ))}
      {rows.length > 0 && <div className="town-dim">Нанятые встают в гарнизон.</div>}
    </section>
  );
}

/** Экран города: окно поверх карты (docs/mechanics/33-town-screen.md). */
export function TownScreen({ session, town, onSettings }: TownScreenProps) {
  const { state, notice } = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const body = useRef<HTMLDivElement>(null);
  const resources = state.players[town.owner]?.resources;
  const hasTavern = state.buildings.some(
    (building) => building.tavern === true && town.buildings.includes(building.id),
  );
  const market = hasMarket(state, town);
  const guild = guildLevel(state, town) > 0;
  return (
    <div className="backdrop">
      <div className="town">
        <div className="town-top" style={townBackdrop(town.faction)}>
          <TownTitle faction={town.faction} />
          {resources !== undefined && <ResourceBar resources={resources} />}
          <button type="button" className="town-button town-settings" onClick={onSettings}>
            Настройки
          </button>
          <button type="button" className="town-button town-close" onClick={session.closeTown}>
            Закрыть
          </button>
        </div>
        <TownNavigation
          market={market}
          guild={guild}
          tavern={hasTavern}
          onNavigate={(id) => {
            const container = body.current;
            const section = container?.querySelector<HTMLElement>(`[data-town-section="${id}"]`);
            if (
              container !== null &&
              container !== undefined &&
              section !== null &&
              section !== undefined
            ) {
              container.scrollTop +=
                section.getBoundingClientRect().top - container.getBoundingClientRect().top;
            }
          }}
        />
        <div className="town-notice">{notice !== null && <Messages notice={notice} />}</div>
        <div className="town-body" ref={body}>
          <Buildings session={session} state={state} town={town} />
          <Recruitment session={session} state={state} town={town} />
          <TownArmies session={session} state={state} town={town} />
          {market && <TownMarket session={session} state={state} town={town} />}
          {guild && <TownGuild session={session} state={state} town={town} />}
          {hasTavern && <TownTavern session={session} state={state} town={town} />}
        </div>
      </div>
    </div>
  );
}
