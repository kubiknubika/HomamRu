import { TILE } from "./geometry.ts";
import { TERRAIN_VARIANT_COUNT } from "./terrainTiles.ts";

export interface RoughTerrainShade {
  readonly x: number;
  readonly y: number;
  readonly innerRadius: number;
  readonly outerRadius: number;
}

export interface RoughTerrainBush {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly angle: number;
  readonly tone: "deep" | "moss";
}

/** Мягкая вариантная тень растворяет трудную местность в соседнем лугу. */
export function roughTerrainShade(
  variant: number,
  origin: { readonly x: number; readonly y: number },
): RoughTerrainShade {
  const stableVariant =
    ((variant % TERRAIN_VARIANT_COUNT) + TERRAIN_VARIANT_COUNT) % TERRAIN_VARIANT_COUNT;
  return {
    x: origin.x + TILE * (0.41 + (stableVariant % 4) * 0.06),
    y: origin.y + TILE * (0.4 + Math.floor(stableVariant / 4) * 0.05),
    innerRadius: TILE * 0.08,
    outerRadius: TILE * 0.62,
  };
}

/** Детерминированные кусты различают трудную местность без сплошной заливки клетки. */
export function roughTerrainBushes(
  variant: number,
  origin: { readonly x: number; readonly y: number },
): RoughTerrainBush[] {
  let seed = (Math.imul(variant + 1, 0x2c1b3c6d) + 0x142c74b9) | 0;
  const next = () => {
    seed = (Math.imul(seed ^ (seed >>> 15), 1 | seed) + 0x6d2b79f5) | 0;
    return ((seed ^ (seed >>> 14)) >>> 0) / 4294967296;
  };
  return Array.from({ length: 5 }, (_bush, index) => ({
    x: origin.x + 8 + next() * (TILE - 16),
    y: origin.y + 10 + next() * (TILE - 20),
    radius: 4.2 + next() * 2,
    angle: (next() - 0.5) * 0.8,
    tone: index % 2 === 0 ? "deep" : "moss",
  }));
}

export function drawRoughTerrainShade(
  context: CanvasRenderingContext2D,
  variant: number,
  origin: { readonly x: number; readonly y: number },
): void {
  const shade = roughTerrainShade(variant, origin);
  const gradient = context.createRadialGradient(
    shade.x,
    shade.y,
    shade.innerRadius,
    shade.x,
    shade.y,
    shade.outerRadius,
  );
  gradient.addColorStop(0, "rgba(38,47,30,0.24)");
  gradient.addColorStop(0.58, "rgba(47,57,35,0.11)");
  gradient.addColorStop(1, "rgba(47,57,35,0)");
  context.fillStyle = gradient;
  context.fillRect(origin.x, origin.y, TILE, TILE);
}

export function drawRoughTerrainBushes(
  context: CanvasRenderingContext2D,
  variant: number,
  origin: { readonly x: number; readonly y: number },
): void {
  context.save();
  context.beginPath();
  context.rect(origin.x, origin.y, TILE, TILE);
  context.clip();
  for (const bush of roughTerrainBushes(variant, origin)) {
    const deep = bush.tone === "deep";
    context.fillStyle = deep ? "rgba(28,43,28,0.36)" : "rgba(91,81,45,0.32)";
    context.beginPath();
    context.ellipse(bush.x, bush.y, bush.radius, bush.radius * 0.58, bush.angle, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = deep ? "rgba(101,123,62,0.26)" : "rgba(177,152,76,0.28)";
    context.beginPath();
    context.ellipse(
      bush.x - bush.radius * 0.14,
      bush.y - bush.radius * 0.18,
      bush.radius * 0.44,
      bush.radius * 0.24,
      bush.angle,
      0,
      Math.PI * 2,
    );
    context.fill();
    context.strokeStyle = deep ? "rgba(24,37,24,0.45)" : "rgba(128,109,54,0.32)";
    context.lineWidth = 0.95;
    context.beginPath();
    context.moveTo(bush.x - bush.radius * 0.82, bush.y + bush.radius * 0.2);
    context.lineTo(bush.x - bush.radius * 0.32, bush.y - bush.radius * 0.6);
    context.moveTo(bush.x, bush.y + bush.radius * 0.22);
    context.lineTo(bush.x + bush.radius * 0.08, bush.y - bush.radius * 0.82);
    context.moveTo(bush.x + bush.radius * 0.58, bush.y + bush.radius * 0.2);
    context.lineTo(bush.x + bush.radius * 0.84, bush.y - bush.radius * 0.48);
    context.stroke();
  }
  context.restore();
}
