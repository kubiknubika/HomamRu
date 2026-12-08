/**
 * Сцена боя. Только показывает состояние и передаёт касания в бой;
 * правил боя здесь нет (догма 5). Спецификация: docs/mechanics/16-battle-screen.md.
 */
import type { BattleEvent, BattleState, Cell, StackState } from "@homamru/core";
import * as Phaser from "phaser";
import { createAudio, preloadAudio } from "../audio/audio.ts";
import { battleEffect } from "../audio/cues.ts";
import type { FrameMeter } from "../game/frameMeter.ts";
import { preloadBattleAssets } from "./battleAssets.ts";
import { createBattleGround } from "./battleGround.ts";
import { showLabel, showSpell, showStrike, tracePath } from "./battleEffects.ts";
import { drawBattleField } from "./battleFieldView.ts";
import { ghostIds, highlightsOf } from "./battleHighlights.ts";
import { shownRoute } from "./battleRoute.ts";
import { cellAt, cellCenter, cellCorners, layoutOf } from "./battleGeometry.ts";
import type { BattleLayout } from "./battleGeometry.ts";
import type { BattleSession, BattleSnapshot } from "./battleSession.ts";
import { showSiegeEvent } from "./battleSiegeEffects.ts";
import { CELL_MARK_STYLES, createStackStub, RING_MARK_STYLES } from "./battleStubs.ts";
import type { StackStub } from "./battleStubs.ts";

/** Место снизу под журнал, очередь ходов и кнопки (см. styles.css). */
const BOTTOM_HEIGHT = 72;
const MARGIN = 6;

const MOVE_MS = 260;
/** Один шаг пешего отряда по пути. */
const STEP_MS = 110;
/** Пауза после показа событий, чтобы игрок успел увидеть, что произошло. */
const PAUSE_MS = 220;
const HOLD_MS = 500;
/** Сдвиг пальца, после которого касание уже не считается ни нажатием, ни удержанием. */
const HOLD_SLOP = 12;

const HIGHLIGHT_DEPTH = 1;
const STACK_DEPTH = 2;
const GHOST_DEPTH = 1.5;
const GHOST_ALPHA = 0.35;
const CLONE_ALPHA = 0.7;

export class BattleScene extends Phaser.Scene {
  private readonly session: BattleSession;
  private readonly frameMeter: FrameMeter;
  private readonly stubs = new Map<string, StackStub>();
  private layout: BattleLayout = layoutOf({ x: 0, y: 0, width: 1, height: 1 });
  private field: Phaser.GameObjects.Graphics | undefined;
  private audio: ReturnType<typeof createAudio> | undefined;
  private siegeArt: Phaser.GameObjects.Container | undefined;
  private grass: Phaser.GameObjects.Image | undefined;
  private highlights: Phaser.GameObjects.Graphics | undefined;
  /** События, которые ещё предстоит показать. */
  private pending: BattleEvent[] = [];
  private showing = false;
  /** Клетки пути отряда в показываемой команде. */
  private route: Cell[] = [];
  private hold: Phaser.Time.TimerEvent | undefined;
  private held = false;

  constructor(session: BattleSession, frameMeter: FrameMeter) {
    super("battle");
    this.session = session;
    this.frameMeter = frameMeter;
  }

  override update(_time: number, delta: number): void {
    this.frameMeter.add(delta);
  }

  preload(): void {
    preloadBattleAssets(this);
    preloadAudio(this, ["battle"]);
  }

  create(): void {
    this.audio = createAudio(this);
    this.audio.setMusic("battle");
    this.field = this.add.graphics();
    this.siegeArt = this.add.container(0, 0);
    this.highlights = this.add.graphics().setDepth(HIGHLIGHT_DEPTH);
    this.rebuild();

    this.scale.on(Phaser.Scale.Events.RESIZE, this.rebuild, this);
    this.input.on(Phaser.Input.Events.POINTER_DOWN, this.onDown, this);
    this.input.on(Phaser.Input.Events.POINTER_UP, this.onUp, this);
    const unsubscribe = this.session.subscribe((snapshot, events, route) => {
      this.onChange(snapshot, events, route);
    });
    const release = (): void => {
      unsubscribe();
      this.audio?.destroy();
      this.audio = undefined;
      this.scale.off(Phaser.Scale.Events.RESIZE, this.rebuild, this);
    };
    // Phaser, который уничтожают целиком, о закрытии сцены не сообщает — только об уничтожении.
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, release);
    this.events.once(Phaser.Scenes.Events.DESTROY, release);
    // Поле показано: бой может начинаться.
    this.time.delayedCall(PAUSE_MS, () => {
      this.session.animationDone();
    });
  }

  /** Размер отряда на экране: по меньшей стороне клетки. */
  private stackSize(): number {
    return Math.min(this.layout.cellWidth, this.layout.radius * 1.9);
  }

  /** Пересчитывает размеры под экран и рисует всё заново. */
  private rebuild(): void {
    const { width, height } = this.scale;
    this.layout = layoutOf({
      x: MARGIN,
      y: MARGIN,
      width: Math.max(1, width - MARGIN * 2),
      height: Math.max(1, height - BOTTOM_HEIGHT - MARGIN * 2),
    });
    const { state } = this.session.getSnapshot();
    this.grass?.destroy();
    this.grass = createBattleGround(this, this.layout, state);
    this.drawField(state);
    for (const stub of this.stubs.values()) {
      stub.container.destroy();
    }
    this.stubs.clear();
    for (const stack of state.stacks) {
      this.addStub(stack);
    }
    this.placeStacks(state);
    this.drawHighlights(this.session.getSnapshot());
  }

  private addStub(stack: StackState): StackStub {
    const stub = createStackStub(this, stack, this.stackSize());
    stub.container.setDepth(STACK_DEPTH);
    this.stubs.set(stack.id, stub);
    return stub;
  }

  private drawField(state: BattleState): void {
    if (this.field !== undefined) {
      drawBattleField(
        this.field,
        this.layout,
        state,
        this.session.getSnapshot().playerSide,
        this.grass !== undefined,
        this.siegeArt,
      );
    }
  }

  /** Ставит отряды по состоянию: место, число существ; погибшие скрыты. */
  private placeStacks(state: BattleState): void {
    const ghosts = ghostIds(this.session.getSnapshot());
    for (const stack of state.stacks) {
      // Клон появляется посреди боя: значка у него ещё нет.
      const stub = this.stubs.get(stack.id) ?? this.addStub(stack);
      const center = cellCenter(this.layout, stack);
      const ghost = stack.count === 0 && ghosts.has(stack.id);
      // Погибший, которого можно поднять, виден бледным; клон — полупрозрачным с буквой «к».
      const alpha = ghost ? GHOST_ALPHA : stack.cloneOf === undefined ? 1 : CLONE_ALPHA;
      stub.container
        .setPosition(center.x, center.y)
        .setVisible(stack.count > 0 || ghost)
        .setDepth(ghost ? GHOST_DEPTH : STACK_DEPTH)
        .setAlpha(alpha);
      stub.count.setText(
        `${stack.side + 1}: ${stack.count}${stack.cloneOf === undefined ? "" : "к"}`,
      );
      stub.good.setVisible(stack.effects.some((effect) => !effect.negative));
      stub.bad.setVisible(stack.effects.some((effect) => effect.negative));
    }
  }

  /** Подсветка: клетки хода, выбор игрока, обводки отрядов (что именно — battleHighlights.ts). */
  private drawHighlights(snapshot: BattleSnapshot): void {
    const graphics = this.highlights;
    if (graphics === undefined) {
      return;
    }
    graphics.clear();
    if (this.showing) {
      return;
    }
    const highlights = highlightsOf(snapshot);
    for (const { cell, mark } of highlights.cells) {
      const style = CELL_MARK_STYLES[mark];
      graphics.fillStyle(style.color, style.alpha);
      tracePath(graphics, cellCorners(this.layout, cell));
      graphics.fillPath();
    }
    const size = this.stackSize();
    for (const { stack, mark } of highlights.rings) {
      const style = RING_MARK_STYLES[mark];
      const center = cellCenter(this.layout, stack);
      graphics.lineStyle(style.width, style.color, 1);
      graphics.strokeCircle(
        center.x,
        center.y - size * 0.1,
        size * (mark === "active" ? 0.42 : 0.5),
      );
    }
  }

  private onChange(
    snapshot: BattleSnapshot,
    events: readonly BattleEvent[],
    route: readonly Cell[],
  ): void {
    if (events.length === 0) {
      if (!this.showing) {
        // Выбор заклинания меняет и значки: погибшие, которых можно поднять, становятся видны.
        this.placeStacks(snapshot.state);
        this.drawHighlights(snapshot);
      }
      return;
    }
    this.pending.push(...events);
    this.route = [...route];
    if (!this.showing) {
      this.showing = true;
      this.highlights?.clear();
      this.showNext();
    }
  }

  /** Отряд идёт по клеткам пути одна за другой. */
  private walk(stub: StackStub, cells: readonly Cell[], onComplete: () => void): void {
    const [first, ...rest] = cells;
    if (first === undefined) {
      onComplete();
      return;
    }
    const to = cellCenter(this.layout, first);
    this.tweens.add({
      targets: stub.container,
      x: to.x,
      y: to.y,
      // Перелёт или один шаг — плавно; длинный путь пешком — быстрее на клетку.
      duration: this.route.length <= 1 ? MOVE_MS : STEP_MS,
      onComplete: () => {
        this.walk(stub, rest, onComplete);
      },
    });
  }

  /** Показывает события по одному: переезд, удар. Остальные видны в журнале. */
  private showNext(): void {
    const event = this.pending.shift();
    if (event === undefined) {
      this.showing = false;
      const snapshot = this.session.getSnapshot();
      this.drawField(snapshot.state);
      this.placeStacks(snapshot.state);
      this.drawHighlights(snapshot);
      this.time.delayedCall(PAUSE_MS, () => {
        this.session.animationDone();
      });
      return;
    }
    this.audio?.effect(battleEffect(event));
    const next = (): void => {
      this.showNext();
    };
    if (event.type === "stackMoved") {
      const stub = this.stubs.get(event.stackId);
      if (stub !== undefined) {
        // Путь известен — идём по нему; иначе сразу в конечную клетку.
        // Отряд мог не дойти: увяз в песках или погиб на ловушке — путь обрывается там, где он встал.
        this.walk(stub, shownRoute(this.route, event.to), next);
        return;
      }
    }
    if (event.type === "moraleTurn" || event.type === "stackFroze") {
      const stub = this.stubs.get(event.stackId);
      if (stub !== undefined) {
        const label = event.type === "moraleTurn" ? "Боевой дух: ещё ход!" : "Оцепенение";
        showLabel(this, stub, this.stackSize(), label, next);
        return;
      }
    }
    if (event.type === "strike") {
      const stub = this.stubs.get(event.targetId);
      if (stub !== undefined) {
        showStrike(this, stub, this.stackSize(), event, next);
        return;
      }
    }
    if (event.type === "spellCast") {
      const stub = this.stubs.get(event.targetId);
      if (stub !== undefined) {
        const cast = { outcome: event.outcome, bySelf: this.isAllyCast(event) };
        showSpell(this, stub, this.stackSize(), cast, next);
        return;
      }
    }
    const { state } = this.session.getSnapshot();
    const view = { layout: this.layout, stubs: this.stubs, size: this.stackSize(), state };
    const redraw = (): void => {
      this.drawField(state);
    };
    if (!showSiegeEvent(this, view, event, redraw, next)) {
      next();
    }
  }

  /** Заклинание наложено на отряд своей стороны — значит, оно полезное. */
  private isAllyCast(event: { readonly side: number; readonly targetId: string }): boolean {
    const { state } = this.session.getSnapshot();
    return state.stacks.find((stack) => stack.id === event.targetId)?.side === event.side;
  }

  private cellUnder(pointer: Phaser.Input.Pointer): Cell | null {
    return cellAt(this.layout, pointer.x, pointer.y);
  }

  private onDown(pointer: Phaser.Input.Pointer): void {
    this.held = false;
    this.hold?.remove();
    const cell = this.cellUnder(pointer);
    if (cell === null) {
      return;
    }
    this.hold = this.time.delayedCall(HOLD_MS, () => {
      if (pointer.isDown && pointer.getDistance() <= HOLD_SLOP) {
        this.held = true;
        this.session.inspectCell(cell);
      }
    });
  }

  private onUp(pointer: Phaser.Input.Pointer): void {
    this.hold?.remove();
    if (this.held || pointer.getDistance() > HOLD_SLOP) {
      return;
    }
    const cell = this.cellUnder(pointer);
    if (cell !== null) {
      this.audio?.effect("battle-select");
      this.session.tapCell(cell);
    }
  }
}
