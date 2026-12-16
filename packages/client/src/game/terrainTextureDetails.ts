import { terrainLightOrigin } from "./terrainTiles.ts";
import type { TerrainTileKind } from "./terrainTiles.ts";
import { TILE } from "./geometry.ts";

/** Неброская фактура один раз создаётся в атласе и не меняет читаемость клеток. */
export function drawTerrainDetails(
  context: CanvasRenderingContext2D,
  origin: { readonly x: number; readonly y: number },
  variant: number,
  kind: TerrainTileKind,
): void {
  const offset = origin.x;
  const top = origin.y;
  const obstacle = kind === "obstacle";
  if (kind === "unknown") {
    context.fillStyle = variant % 2 === 0 ? "rgba(18,25,33,0.18)" : "rgba(31,39,48,0.16)";
    context.fillRect(offset, top, TILE, TILE);
    const mist = context.createRadialGradient(
      offset + TILE * (0.25 + (variant % 3) * 0.2),
      top + TILE * (0.3 + (variant % 4) * 0.14),
      TILE * 0.04,
      offset + TILE * 0.5,
      top + TILE * 0.5,
      TILE * 0.85,
    );
    mist.addColorStop(0, "rgba(123,137,150,0.12)");
    mist.addColorStop(1, "rgba(6,12,18,0.42)");
    context.fillStyle = mist;
    context.fillRect(offset, top, TILE, TILE);
    return;
  }
  let seed =
    Math.imul(variant + 1, 0x9e3779b1) +
    (obstacle
      ? 0x51ed270b
      : kind === "road"
        ? 0x7332a1c5
        : kind === "rough"
          ? 0x142c74b9
          : 0x2c1b3c6d);
  const next = () => {
    seed = (Math.imul(seed ^ (seed >>> 15), 1 | seed) + 0x6d2b79f5) | 0;
    return ((seed ^ (seed >>> 14)) >>> 0) / 4294967296;
  };

  context.fillStyle = obstacle
    ? variant % 2 === 0
      ? "rgba(16,31,29,0.035)"
      : "rgba(201,191,153,0.04)"
    : variant % 2 === 0
      ? "rgba(218,197,113,0.035)"
      : "rgba(32,55,31,0.035)";
  context.fillRect(offset, top, TILE, TILE);

  const light = terrainLightOrigin(variant);
  const glow = context.createRadialGradient(
    offset + light.x,
    top + light.y,
    TILE * 0.04,
    offset + light.x,
    top + light.y,
    TILE * 0.92,
  );
  glow.addColorStop(0, obstacle ? "rgba(226,218,192,0.11)" : "rgba(241,220,144,0.1)");
  glow.addColorStop(1, obstacle ? "rgba(12,19,17,0.045)" : "rgba(16,35,22,0.015)");
  context.fillStyle = glow;
  context.fillRect(offset, top, TILE, TILE);

  for (let fleck = 0; fleck < 13; fleck += 1) {
    const x = offset + 4 + next() * (TILE - 8);
    const y = top + 4 + next() * (TILE - 8);
    const radiusX = 1.3 + next() * (obstacle ? 2.4 : 4);
    const radiusY = 1 + next() * (obstacle ? 2 : 3.2);
    context.fillStyle = obstacle
      ? next() > 0.52
        ? "rgba(17,27,24,0.11)"
        : "rgba(207,198,151,0.12)"
      : next() > 0.5
        ? "rgba(28,55,30,0.12)"
        : "rgba(221,203,111,0.12)";
    context.beginPath();
    context.ellipse(x, y, radiusX, radiusY, next() * Math.PI, 0, Math.PI * 2);
    context.fill();
  }

  context.lineCap = "round";
  if (obstacle) {
    for (let fracture = 0; fracture < 2; fracture += 1) {
      const x = offset + 12 + next() * (TILE - 24);
      const y = top + 9 + next() * (TILE - 18);
      const endX = x + (next() - 0.5) * 12;
      const endY = y + (next() - 0.5) * 10;
      context.strokeStyle = fracture % 2 === 0 ? "rgba(17,27,24,0.14)" : "rgba(236,225,194,0.12)";
      context.lineWidth = 0.7;
      context.beginPath();
      context.moveTo(x, y);
      context.quadraticCurveTo(
        (x + endX) / 2 + (next() - 0.5) * 4,
        (y + endY) / 2 + (next() - 0.5) * 4,
        endX,
        endY,
      );
      context.stroke();
    }
    return;
  }

  for (let sweep = 0; sweep < 2; sweep += 1) {
    const x = offset + 13 + next() * (TILE - 26);
    const y = top + 10 + next() * (TILE - 20);
    const span = 6 + next() * 8;
    const bend = (next() - 0.5) * 5;
    context.strokeStyle = sweep % 2 === 0 ? "rgba(232,216,151,0.12)" : "rgba(24,48,27,0.1)";
    context.lineWidth = 0.55;
    context.beginPath();
    context.moveTo(x - span / 2, y);
    context.quadraticCurveTo(x, y + bend, x + span / 2, y + bend * 0.2);
    context.stroke();
  }

  for (let tuft = 0; tuft < 4; tuft += 1) {
    const x = offset + 5 + next() * (TILE - 10);
    const y = top + 5 + next() * (TILE - 14);
    const height = 2 + next() * 3.5;
    const lean = (next() - 0.5) * 4;
    context.strokeStyle = tuft % 2 === 0 ? "rgba(29,54,27,0.16)" : "rgba(190,173,87,0.16)";
    context.lineWidth = 0.7;
    for (let blade = -1; blade <= 1; blade += 1) {
      const spread = blade * 1.2;
      context.beginPath();
      context.moveTo(x + spread * 0.35, y);
      context.quadraticCurveTo(
        x + spread * 0.7 + lean * 0.25,
        y - height * 0.55,
        x + spread + lean,
        y - height,
      );
      context.stroke();
    }
  }

  if (kind === "road") {
    const bend = ((variant % 5) - 2) * 1.3;
    context.save();
    context.beginPath();
    context.rect(offset, top, TILE, TILE);
    context.clip();
    context.lineCap = "round";
    context.lineJoin = "round";
    context.strokeStyle = "rgba(39,35,26,0.34)";
    context.lineWidth = 14;
    context.beginPath();
    context.moveTo(offset - 5, top + TILE * 0.55 + bend);
    context.quadraticCurveTo(
      offset + TILE / 2,
      top + TILE * 0.45 - bend,
      offset + TILE + 5,
      top + TILE * 0.52,
    );
    context.stroke();
    context.strokeStyle = "rgba(166,133,82,0.48)";
    context.lineWidth = 9;
    context.beginPath();
    context.moveTo(offset - 5, top + TILE * 0.55 + bend);
    context.quadraticCurveTo(
      offset + TILE / 2,
      top + TILE * 0.45 - bend,
      offset + TILE + 5,
      top + TILE * 0.52,
    );
    context.stroke();
    context.restore();
  } else if (kind === "rough") {
    context.save();
    context.beginPath();
    context.rect(offset, top, TILE, TILE);
    context.clip();
    for (let bush = 0; bush < 5; bush += 1) {
      const x = offset + 7 + next() * (TILE - 14);
      const y = top + 8 + next() * (TILE - 16);
      const radius = 3 + next() * 2;
      context.fillStyle = bush % 2 === 0 ? "rgba(37,47,31,0.3)" : "rgba(116,101,55,0.26)";
      context.beginPath();
      context.ellipse(x, y, radius, radius * 0.55, next() * 0.5, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = bush % 2 === 0 ? "rgba(30,43,26,0.3)" : "rgba(191,164,83,0.22)";
      context.lineWidth = 0.8;
      context.beginPath();
      context.moveTo(x - radius, y + 1);
      context.lineTo(x - radius * 0.4, y - radius * 0.8);
      context.moveTo(x, y + 1);
      context.lineTo(x + radius * 0.1, y - radius);
      context.moveTo(x + radius * 0.7, y + 1);
      context.lineTo(x + radius, y - radius * 0.6);
      context.stroke();
    }
    context.restore();
  }
}
