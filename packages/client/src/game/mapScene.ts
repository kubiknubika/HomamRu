/**
 * Сцена карты приключений. Только показывает состояние и передаёт касания
 * в партию; правил игры здесь нет (догма 5).
 */
import type {
  GameEvent,
  GameState,
  HeroObservation,
  ObjectObservation,
  Position,
} from "@homamru/core";
import * as Phaser from "phaser";
import { createAudio, preloadAudio } from "../audio/audio.ts";
import { gameEffect } from "../audio/cues.ts";
import { installCameraControl } from "./cameraControl.ts";
import { creatureName } from "./captions.ts";
import type { FrameMeter } from "./frameMeter.ts";
import { cellAt, cellCenter, TILE } from "./geometry.ts";
import { markerTargets, syncHeroMarker } from "./heroMarker.ts";
import { drawMapSelection } from "./mapPathArt.ts";
import { navigateCameraToCell, viewportFromCamera } from "./mapNavigation.ts";
import type { MapNavigator } from "./mapNavigation.ts";
import { preloadMapAssets } from "./mapAssets.ts";
import { MapTerrainView } from "./mapTerrainView.ts";
import { getResourceStyle, subscribeResourceStyle } from "./resourceStyle.ts";
import { createObjectStub, objectStubKey } from "./objectStubs.ts";
import { stubActions } from "./stubSync.ts";
import type { Session } from "./session.ts";
import { activeHero, battleSideOf, computerToMove, humanOf, mapPresentation } from "./view.ts";
import type { Selection } from "./view.ts";
import { createHeroStub } from "./stubs.ts";

const STEP_DURATION_MS = 90;
const OBJECT_DEPTH = 1;
const PATH_DEPTH = 2;
const HERO_DEPTH = 3;
/** Пауза между приходом героя в зону охранника и экраном боя: игрок видит, где герой встал. */
const BATTLE_PAUSE_MS = 350;
/** Пауза между действиями противника, которые не видны на карте (стройка, наём). */
const OPPONENT_PAUSE_MS = 120;

interface ObjectStub {
  readonly key: string;
  readonly current: boolean;
  readonly node: Phaser.GameObjects.Container;
}

export class MapScene extends Phaser.Scene {
  private readonly session: Session;
  private readonly frameMeter: FrameMeter;
  private readonly navigation: MapNavigator;
  private readonly terrainView: MapTerrainView;
  private readonly heroes = new Map<string, Phaser.GameObjects.Container>();
  private readonly heroOwners = new Map<string, number>();
  private readonly objects = new Map<string, ObjectStub>();
  private pathGraphics: Phaser.GameObjects.Graphics | undefined;
  private heroMarker: Phaser.GameObjects.Rectangle | undefined;
  private markerHeroId: string | undefined;
  private audio: ReturnType<typeof createAudio> | undefined;
  /** Герой идёт по клеткам: пока идёт, касания карты не принимаются. */
  private walking = false;
  /** Следующее действие противника уже заказано: второй раз не заказывается. */
  private stepPending = false;

  constructor(session: Session, frameMeter: FrameMeter, navigation: MapNavigator) {
    super("map");
    this.session = session;
    this.frameMeter = frameMeter;
    this.navigation = navigation;
    this.terrainView = new MapTerrainView(this);
  }

  override update(_time: number, delta: number): void {
    this.frameMeter.add(delta);
  }

  preload(): void {
    preloadMapAssets(this);
    preloadAudio(this, ["map", "town"]);
  }

  create(): void {
    const { state } = this.session.getSnapshot();
    this.terrainView.create(state);
    this.heroMarker = this.add
      .rectangle(0, 0, TILE - 4, TILE - 4, 0xffe083, 0.23)
      .setStrokeStyle(3, 0xffe083, 0.95)
      .setDepth(0.5)
      .setVisible(false);
    this.audio = createAudio(this);
    this.audio.setMusic(this.session.getSnapshot().townId === null ? "map" : "town");
    this.pathGraphics = this.add.graphics().setDepth(PATH_DEPTH);
    this.settle();

    installCameraControl(this, {
      worldWidth: state.map.width * TILE,
      worldHeight: state.map.height * TILE,
      onTap: (worldX, worldY) => {
        this.onTap(worldX, worldY);
      },
      onHold: (worldX, worldY) => {
        const cell = cellAt(worldX, worldY, state.map.width, state.map.height);
        if (cell !== null && !this.walking) {
          this.session.inspectCell(cell);
        }
      },
      onViewportChange: () => this.publishViewport(),
    });
    const hero = activeHero(state);
    if (hero !== undefined) {
      const center = cellCenter(hero);
      this.cameras.main.centerOn(center.x, center.y);
    }
    const disconnectNavigation = this.navigation.connect(
      state.map.id,
      state.map.width,
      state.map.height,
      (cell) => this.navigateTo(cell),
    );
    this.publishViewport();

    const unsubscribe = this.session.subscribe((snapshot, events) => {
      this.audio?.setMusic(snapshot.townId === null ? "map" : "town");
      this.onChange(events);
    });
    const unsubscribeStyle = subscribeResourceStyle(() => {
      const { state: current } = this.session.getSnapshot();
      for (const { object } of mapPresentation(current).objects) {
        if (object.type === "pile") {
          this.objects.get(object.id)?.node.destroy();
          this.objects.delete(object.id);
        }
      }
      this.syncObjects(mapPresentation(current).objects);
    });
    // Phaser, который уничтожают целиком, о закрытии сцены не сообщает — только об уничтожении.
    const cleanup = () => {
      unsubscribe();
      unsubscribeStyle();
      disconnectNavigation();
      this.audio?.destroy();
      this.audio = undefined;
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup);
  }

  /** Обзорная карта двигает только камеру; состояние партии и выбранная клетка не меняются. */
  private navigateTo(cell: Position): void {
    navigateCameraToCell(this.cameras.main, cell);
    this.publishViewport();
  }

  private publishViewport(): void {
    const { state } = this.session.getSnapshot();
    this.navigation.setViewport(viewportFromCamera(state.map, this.cameras.main));
  }

  private onTap(worldX: number, worldY: number): void {
    if (this.walking) {
      return;
    }
    const { map } = this.session.getSnapshot().state;
    const cell = cellAt(worldX, worldY, map.width, map.height);
    if (cell !== null) {
      this.audio?.effect("map-select");
      this.session.tapCell(cell);
    }
  }

  private onChange(events: readonly GameEvent[]): void {
    const steps = events.filter((event) => event.type === "heroStepped");
    const moverId = steps[0]?.heroId;
    const { state: snapshotState } = this.session.getSnapshot();
    if (moverId !== undefined && this.heroOwners.get(moverId) !== humanOf(snapshotState)) {
      // Скрытые действия компьютера не анимируются по настоящему пути.
      this.settle();
      return;
    }
    const stub = this.heroes.get(moverId ?? "");
    if (stub === undefined) {
      for (const event of events) this.audio?.effect(gameEffect(event));
      if (!this.walking) {
        this.settle();
      }
      return;
    }
    // Подсветка движется вместе с героем, только если идёт герой игрока.
    const targets = markerTargets<Phaser.GameObjects.GameObject>(
      stub,
      this.heroMarker,
      this.markerHeroId,
      steps[0]?.heroId,
    );
    this.walking = true;
    this.pathGraphics?.clear();
    this.tweens.chain({
      targets,
      tweens: steps.map((step) => ({
        ...cellCenter(step.to),
        duration: STEP_DURATION_MS,
        onStart: () => this.audio?.effect("hero-step"),
      })),
      onComplete: () => {
        this.walking = false;
        for (const event of events) this.audio?.effect(gameEffect(event));
        this.settle();
        const { state: latestState } = this.session.getSnapshot();
        const walker = latestState.heroes.find((hero) => hero.id === steps[0]?.heroId);
        if (walker?.owner === humanOf(latestState)) {
          // Герой игрока встал на свой город — открывается экран города.
          this.session.heroArrived();
        }
      },
    });
  }

  /** Показывает состояние как есть: герой дошёл или ничего не двигалось. */
  private settle(): void {
    const { state, selection, battle } = this.session.getSnapshot();
    const presentation = mapPresentation(state);
    this.terrainView.update(state);
    this.placeHeroes(presentation.heroes);
    this.markerHeroId = syncHeroMarker(this.heroMarker, activeHero(state));
    this.syncObjects(presentation.objects);
    this.drawSelection(selection, state);
    if (state.battle !== null && battle === null && battleSideOf(state) !== null) {
      this.time.delayedCall(BATTLE_PAUSE_MS, () => {
        this.session.enterBattle();
      });
    } else if (computerToMove(state) && battle === null && !this.stepPending) {
      // Ход противника: карта показала предыдущее действие — просит следующее.
      this.stepPending = true;
      this.time.delayedCall(OPPONENT_PAUSE_MS, () => {
        this.stepPending = false;
        this.session.opponentStep();
      });
    }
  }

  /** Приводит заглушки объектов к состоянию: подобранное и побеждённое исчезает, флажки меняются. */
  private syncObjects(observations: readonly ObjectObservation[]): void {
    const objects = observations.map(({ object }) => object);
    const keys = new Map([...this.objects].map(([id, stub]) => [id, stub.key]));
    for (const action of stubActions(objects, keys)) {
      if (action.kind === "remove") {
        this.objects.get(action.id)?.node.destroy();
        this.objects.delete(action.id);
      }
    }
    for (const observation of observations) {
      const { object, current } = observation;
      const key = objectStubKey(object);
      const existing = this.objects.get(object.id);
      if (existing?.key === key && existing.current === current) {
        continue;
      }
      existing?.node.destroy();
      const name =
        object.type === "guard"
          ? creatureName(this.session.getSnapshot().state, object.creature)
          : "";
      const center = cellCenter(object);
      const node = createObjectStub(this, object, name, getResourceStyle())
        .setPosition(center.x, center.y)
        .setDepth(OBJECT_DEPTH)
        .setAlpha(current ? 1 : 0.48);
      this.objects.set(object.id, { key, current, node });
    }
  }

  /** Показывает свои и замеченные ранее чужие отряды; старые отметки приглушены. */
  private placeHeroes(observations: readonly HeroObservation[]): void {
    const present = new Set(observations.map(({ hero }) => hero.id));
    for (const [id, stub] of this.heroes) {
      if (!present.has(id)) {
        stub.destroy();
        this.heroes.delete(id);
        this.heroOwners.delete(id);
      }
    }
    for (const { hero, current } of observations) {
      const center = cellCenter(hero);
      const stub =
        this.heroes.get(hero.id) ??
        createHeroStub(this, hero.id, hero.owner, hero.kind).setDepth(HERO_DEPTH);
      this.heroOwners.set(hero.id, hero.owner);
      this.heroes.set(hero.id, stub.setPosition(center.x, center.y).setAlpha(current ? 1 : 0.48));
    }
  }

  private drawSelection(selection: Selection | null, state: GameState): void {
    const graphics = this.pathGraphics;
    if (graphics !== undefined) {
      drawMapSelection(graphics, selection, state, activeHero(state));
    }
  }
}
