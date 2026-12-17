/**
 * Заглушки объектов карты (догма 14): кучки, шахты, охранники, города рисуются кодом.
 * Как они выглядят: docs/mechanics/24-map-screen.md, «Что добавляется на карте».
 */
import { MINE_INCOME } from "@homamru/core";
import type { ObjectState } from "@homamru/core";
import type * as Phaser from "phaser";
import { TILE } from "./geometry.ts";
import { objectAsset } from "./mapAssets.ts";
import { createGroundShadow } from "./mapShadow.ts";
import { resourceStyleKey } from "./resourceStyle.ts";
import type { ResourceStyle } from "./resourceStyle.ts";
import { playerColor } from "./stubs.ts";

/**
 * Цвета ресурсов: золото жёлтое, дерево коричневое, руда серая, ртуть серебристо-голубая,
 * сера лимонная, кристаллы красные, самоцветы зелёные.
 */
const RESOURCE_COLORS = {
  gold: 0xe9c53a,
  wood: 0x8b5a2b,
  ore: 0xa3a9b3,
  mercury: 0x9fd3e6,
  sulfur: 0xd8e04a,
  crystal: 0xd9455f,
  gems: 0x3fbf7a,
} as const;
const OUTLINE_COLOR = 0x1b1e24;
/** Охранник никому не принадлежит: цвет не совпадает ни с одним игроком. */
const GUARD_COLOR = 0x8a6fa8;
const GUARD_OUTLINE_COLOR = 0xf0e6ff;
const FLAG_POLE_COLOR = 0xf4f4f4;
const TOWN_OUTLINE_COLOR = 0xfff3d6;

/** Зона охранника и он сам, когда показан путь, который кончается боем. */
export const ZONE_COLOR = 0xe2463c;
export const ZONE_ALPHA = 0.28;

const LETTER_STYLE = {
  fontFamily: "system-ui, sans-serif",
  fontSize: `${TILE * 0.4}px`,
  fontStyle: "bold",
  color: "#ffffff",
} as const;

/**
 * По чему видно, что заглушку пора перерисовать: у шахты и города меняется владелец,
 * остальные объекты не меняются, пока существуют.
 */
export function objectStubKey(object: ObjectState): string {
  return object.type === "mine" || object.type === "town"
    ? `${object.type}:${object.owner ?? "-"}`
    : object.type;
}

/** Размеры рисунков сохраняют сетку, но задают масштабную иерархию объектов. */
export function mapObjectDisplaySize(type: ObjectState["type"]): number {
  switch (type) {
    case "pile":
      return TILE * 0.875;
    case "guard":
      return TILE;
    case "mine":
      return TILE * 1.0625;
    case "town":
      return TILE * 1.125;
  }
}

/** Кучка: небольшой ромб цвета ресурса. */
function pileParts(scene: Phaser.Scene, color: number): Phaser.GameObjects.GameObject[] {
  const size = mapObjectDisplaySize("pile") * 0.52;
  const diamond = scene.add.rectangle(0, 0, size, size, color).setAngle(45);
  diamond.setStrokeStyle(3, OUTLINE_COLOR);
  return [diamond];
}

/** Город: крупный значок цвета владельца с буквой «Г» (33-town-screen.md). */
function townParts(scene: Phaser.Scene, owner: number): Phaser.GameObjects.GameObject[] {
  const size = mapObjectDisplaySize("town") * 0.9;
  const walls = scene.add.rectangle(0, 0, size, size, playerColor(owner));
  walls.setStrokeStyle(5, TOWN_OUTLINE_COLOR);
  const letter = scene.add
    .text(0, 0, "Г", { ...LETTER_STYLE, fontSize: `${TILE * 0.56}px` })
    .setOrigin(0.5);
  return [walls, letter];
}

/** Восемнадцатый проход: слабый цветной контактный свет поверх общей тени. */
function groundGlowColor(object: ObjectState): number {
  if (object.type === "pile") return RESOURCE_COLORS[object.resource];
  if (object.type === "guard") return GUARD_COLOR;
  if (object.type === "town") return playerColor(object.owner);
  return RESOURCE_COLORS[MINE_INCOME[object.kind].resource];
}

function groundShadow(scene: Phaser.Scene, object: ObjectState): Phaser.GameObjects.Container {
  const width =
    object.type === "pile"
      ? TILE * 0.42
      : object.type === "town"
        ? TILE * 0.96
        : object.type === "mine"
          ? TILE * 0.84
          : TILE * 0.72;
  const height =
    object.type === "pile" ? TILE * 0.14 : object.type === "town" ? TILE * 0.23 : TILE * 0.19;
  return createGroundShadow(scene, width, height, groundGlowColor(object));
}

/** Шахта: квадрат цвета ресурса; у занятой — флажок цвета владельца. */
function mineParts(
  scene: Phaser.Scene,
  color: number,
  owner: number | null,
): Phaser.GameObjects.GameObject[] {
  const size = mapObjectDisplaySize("mine") * 0.76;
  const square = scene.add.rectangle(0, 0, size, size, color);
  square.setStrokeStyle(4, OUTLINE_COLOR);
  if (owner === null) {
    return [square];
  }
  const top = -TILE * 0.46;
  const pole = scene.add.rectangle(0, top + TILE * 0.2, 4, TILE * 0.44, FLAG_POLE_COLOR);
  const flag = scene.add.triangle(
    TILE * 0.13,
    top + TILE * 0.09,
    0,
    0,
    0,
    TILE * 0.22,
    TILE * 0.26,
    TILE * 0.11,
    playerColor(owner),
  );
  flag.setStrokeStyle(2, OUTLINE_COLOR);
  return [square, pole, flag];
}

/** Охранник: фигура нейтрального цвета с буквой существа. Числа на ней нет. */
function guardParts(scene: Phaser.Scene, letter: string): Phaser.GameObjects.GameObject[] {
  const size = mapObjectDisplaySize("guard") * 0.7;
  const body = scene.add.rectangle(0, 0, size, size, GUARD_COLOR).setAngle(45);
  body.setStrokeStyle(4, GUARD_OUTLINE_COLOR);
  const text = scene.add.text(0, 0, letter, LETTER_STYLE).setOrigin(0.5);
  return [body, text];
}

/** Заглушка объекта карты; `creatureName` — название существа охранника. */
export function createObjectStub(
  scene: Phaser.Scene,
  object: ObjectState,
  creatureName: string,
  style: ResourceStyle = "classic",
): Phaser.GameObjects.Container {
  const styledKey =
    object.type === "pile" && style !== "classic" ? resourceStyleKey(style, object.resource) : null;
  const key =
    styledKey !== null && scene.textures.exists(styledKey) ? styledKey : objectAsset(object);
  const shadow = groundShadow(scene, object);
  if (scene.textures.exists(key)) {
    const size = mapObjectDisplaySize(object.type);
    const scale = size / TILE;
    const image = scene.add.image(0, 0, key).setDisplaySize(size, size);
    if ((object.type === "town" || object.type === "mine") && object.owner !== null) {
      const badge = scene.add
        .circle(TILE * 0.31 * scale, -TILE * 0.3 * scale, TILE * 0.16, playerColor(object.owner))
        .setStrokeStyle(2, TOWN_OUTLINE_COLOR);
      const label = scene.add
        .text(TILE * 0.31 * scale, -TILE * 0.3 * scale, String(object.owner + 1), {
          ...LETTER_STYLE,
          fontSize: `${TILE * 0.22}px`,
        })
        .setOrigin(0.5);
      return scene.add.container(0, 0, [shadow, image, badge, label]);
    }
    return scene.add.container(0, 0, [shadow, image]);
  }
  if (object.type === "pile") {
    return scene.add.container(0, 0, [
      shadow,
      ...pileParts(scene, RESOURCE_COLORS[object.resource]),
    ]);
  }
  if (object.type === "guard") {
    return scene.add.container(0, 0, [
      shadow,
      ...guardParts(scene, creatureName.slice(0, 1).toUpperCase()),
    ]);
  }
  if (object.type === "town") {
    return scene.add.container(0, 0, [shadow, ...townParts(scene, object.owner)]);
  }
  const color = RESOURCE_COLORS[MINE_INCOME[object.kind].resource];
  return scene.add.container(0, 0, [shadow, ...mineParts(scene, color, object.owner)]);
}
