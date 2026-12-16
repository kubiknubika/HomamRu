import { heroObservationsFor, objectObservationsFor } from "@homamru/core";
import type { GameState, ObjectState, Position, Resource } from "@homamru/core";
import { useState } from "react";
import { describeCell, mapCaption } from "../game/captions.ts";
import { humanOf } from "../game/view.ts";
import type { Selection } from "../game/view.ts";
import { legendMapArt } from "./LegendMapArt.tsx";
import { legendPilePath } from "./LegendPileArt.tsx";
import { useResourceStyle } from "./Resources.tsx";

declare const MAP_ASSETS: readonly string[];

type MapPicture = { readonly group: "mines" | "guards" | "towns" | "heroes"; readonly id: string };
type CaptionPicture = MapPicture | { readonly group: "piles"; readonly id: Resource };

function pictureOf(object: ObjectState): CaptionPicture {
  switch (object.type) {
    case "pile":
      return { group: "piles", id: object.resource };
    case "guard":
      return { group: "guards", id: object.creature };
    case "mine":
      return { group: "mines", id: object.kind };
    case "town":
      return { group: "towns", id: object.faction };
  }
}

/** Состав рисунков строго следует той же очередности, что и подпись, без раскрытия армии. */
export function captionPictures(
  state: GameState,
  selection: Selection | null,
  inspected: Position | null,
): readonly CaptionPicture[] {
  function cellPictures(cell: Position): CaptionPicture[] {
    const human = humanOf(state);
    const object = objectObservationsFor(state, human).find(
      (observation) => observation.object.x === cell.x && observation.object.y === cell.y,
    );
    const enemy = heroObservationsFor(state, human).find(
      (observation) =>
        observation.hero.owner !== human &&
        observation.hero.x === cell.x &&
        observation.hero.y === cell.y,
    );
    return [
      ...(object === undefined ? [] : [pictureOf(object.object)]),
      ...(enemy === undefined ? [] : [{ group: "heroes" as const, id: enemy.hero.kind }]),
    ];
  }
  if (inspected !== null && describeCell(state, inspected) !== null) return cellPictures(inspected);
  if (selection?.fight !== null && selection?.fight !== undefined) {
    const fight = selection.fight;
    if (fight.kind === "guard") return [pictureOf(fight.guard)];
    if (fight.kind === "town" || fight.kind === "capture") return [pictureOf(fight.town)];
    return [
      { group: "heroes", id: fight.hero.kind },
      ...(fight.town !== null && fight.town.garrison.length > 0 ? [pictureOf(fight.town)] : []),
    ];
  }
  return selection === null ? [] : cellPictures(selection.target);
}

/** Без файла рисунка нет, текст подписи остаётся; у ресурсов есть запасной собственный PNG. */
function CaptionImage({ picture }: { readonly picture: CaptionPicture }) {
  const style = useResourceStyle();
  const [failed, setFailed] = useState<readonly string[]>([]);
  const available = typeof MAP_ASSETS === "undefined" ? [] : MAP_ASSETS;
  const path =
    picture.group === "piles" ? legendPilePath(picture.id, style, available, failed) : undefined;
  const image =
    picture.group === "piles"
      ? path === undefined
        ? undefined
        : `${import.meta.env.BASE_URL}assets/${path}`
      : legendMapArt(picture.group, picture.id, available);
  if (image === undefined || (picture.group !== "piles" && failed.includes(image))) return null;
  return (
    <img
      src={image}
      alt=""
      onError={() =>
        setFailed((previous) => [...previous, picture.group === "piles" ? (path ?? image) : image])
      }
    />
  );
}

/** Подпись не перехватывает касания и не меняет существующие правила показа. */
export function MapCaption({
  state,
  selection,
  inspected,
}: {
  readonly state: GameState;
  readonly selection: Selection | null;
  readonly inspected: Position | null;
}) {
  const caption = mapCaption(state, selection, inspected);
  if (caption === null) return null;
  const pictures = captionPictures(state, selection, inspected);
  return (
    <div className="hud hud-caption">
      {pictures.length > 0 && (
        <span className="map-caption-art" aria-hidden="true">
          {pictures.map((picture) => (
            <CaptionImage key={`${picture.group}:${picture.id}`} picture={picture} />
          ))}
        </span>
      )}
      <span>{caption}</span>
    </div>
  );
}
