import type * as Phaser from "phaser";
import { describe, expect, it, vi } from "vitest";
import { showShot, showSpell } from "./battleEffects.ts";
import { createDamageText, SPELL_GOOD_COLOR } from "./battleStubs.ts";
import type { StackStub } from "./battleStubs.ts";

interface FakeNode {
  destroyed: number;
  setAlpha: (value: number) => FakeNode;
  setDepth: (value: number) => FakeNode;
  setOrigin: (value: number) => FakeNode;
  setPosition: (x: number, y: number) => FakeNode;
  setStrokeStyle: (width: number, color: number, alpha: number) => FakeNode;
  destroy: () => void;
}

interface FakeObject {
  readonly args: unknown[];
  readonly node: FakeNode;
}

interface FakeTween {
  readonly targets?: unknown;
  readonly onComplete?: () => void;
}

function makeNode(): FakeNode {
  const node: FakeNode = {
    destroyed: 0,
    setAlpha: () => node,
    setDepth: () => node,
    setOrigin: () => node,
    setPosition: () => node,
    setStrokeStyle: () => node,
    destroy: () => {
      node.destroyed += 1;
    },
  };
  return node;
}

function makeScene() {
  const circles: FakeObject[] = [];
  const texts: FakeObject[] = [];
  const tweens: FakeTween[] = [];
  const scene = {
    add: {
      circle: vi.fn<(...args: unknown[]) => FakeNode>((...args: unknown[]) => {
        const node = makeNode();
        circles.push({ args, node });
        return node;
      }),
      text: vi.fn<(...args: unknown[]) => FakeNode>((...args: unknown[]) => {
        const node = makeNode();
        texts.push({ args, node });
        return node;
      }),
    },
    tweens: {
      add: vi.fn<(config: unknown) => void>((config) => {
        tweens.push(config as FakeTween);
      }),
    },
  } as unknown as Phaser.Scene;
  return { scene, circles, texts, tweens };
}

describe("материальные боевые эффекты", () => {
  it("сопровождает снаряд мягким ореолом и удаляет оба слоя после полёта", () => {
    const fake = makeScene();
    const done = vi.fn<() => void>();
    const from = { x: 14, y: 27 };
    const to = { x: 82, y: 39 };

    showShot(fake.scene, from, to, 40, done);

    expect(fake.circles.map(({ args }) => args)).toEqual([
      [from.x, from.y, 40 * 0.18, 0xffcf78, 0.22],
      [from.x, from.y, 40 * 0.1, expect.any(Number)],
    ]);
    expect(fake.tweens).toHaveLength(1);
    const tween = fake.tweens[0];
    expect(tween?.targets).toEqual(fake.circles.map(({ node }) => node));
    tween?.onComplete?.();
    expect(fake.circles.every(({ node }) => node.destroyed === 1)).toBe(true);
    expect(done).toHaveBeenCalledOnce();
  });

  it("пульсирует внешним ореолом вокруг прежней цветовой вспышки", () => {
    const fake = makeScene();
    const visible = vi.fn<(value: boolean) => void>();
    const setText = vi.fn<(value: string) => void>();
    const stub = {
      container: { x: 50, y: 60, setVisible: visible },
      count: { setText },
    } as unknown as StackStub;
    const done = vi.fn<() => void>();

    showSpell(fake.scene, stub, 40, { bySelf: true, outcome: { kind: "effect" } }, done);

    expect(fake.circles.map(({ args }) => args)).toEqual([
      [50, 56, 40 * 0.72, SPELL_GOOD_COLOR, 0.18],
      [50, 56, 40 * 0.5, SPELL_GOOD_COLOR, 0.75],
    ]);
    const tween = fake.tweens[0];
    expect(tween?.targets).toEqual(fake.circles.map(({ node }) => node));
    tween?.onComplete?.();
    expect(fake.circles.every(({ node }) => node.destroyed === 1)).toBe(true);
    expect(visible).toHaveBeenCalledExactlyOnceWith(true);
    expect(done).toHaveBeenCalledOnce();
    expect(setText).not.toHaveBeenCalled();
  });

  it("удерживает летящий урон читаемым золотистым контуром и тенью", () => {
    const fake = makeScene();

    createDamageText(fake.scene, "−12!", 20);

    const style = fake.texts[0]?.args[3] as {
      color?: string;
      shadow?: { offsetY?: number; blur?: number; fill?: boolean; stroke?: boolean };
      stroke?: string;
      strokeThickness?: number;
    };
    expect(style).toMatchObject({
      color: "#fff0bf",
      stroke: "#22150c",
      strokeThickness: 4,
      shadow: { offsetY: 2, blur: 3, fill: true, stroke: true },
    });
  });
});
