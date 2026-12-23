import type { GlowCache } from "../glow-cache";
import {
  BALL_SIZE,
  BASE_BALL_VX,
  BASE_BALL_VY,
  BLOCK_H,
  BLOCK_W,
  BLOCKS_ORIGIN_X,
  BLOCKS_ORIGIN_Y,
  type BloqueBusterPalette,
  EXPLOSION_DURATION,
} from "./constants";
import type { BlockColor, Level } from "./levels";

export type Rect = { x: number; y: number; w: number; h: number };
export type Block = Rect & { color: BlockColor; alive: boolean };
export type Ball = Rect & { vx: number; vy: number }; // px/s
export type Explosion = Rect & { color: BlockColor; elapsed: number }; // elapsed en segundos

export function buildBlocks(level: Level): Block[] {
  return level.blocks.map((b) => ({
    x: BLOCKS_ORIGIN_X + b.col * BLOCK_W,
    y: BLOCKS_ORIGIN_Y + b.row * BLOCK_H,
    w: BLOCK_W,
    h: BLOCK_H,
    color: b.color,
    alive: true,
  }));
}

// Coloca la pelota centrada sobre la pala con la velocidad base × `speed`.
export function resetBall(ball: Ball, paddle: Rect, speed: number): void {
  ball.w = BALL_SIZE;
  ball.h = BALL_SIZE;
  ball.x = paddle.x + (paddle.w - ball.w) / 2;
  ball.y = paddle.y - ball.h;
  ball.vx = BASE_BALL_VX * speed;
  ball.vy = BASE_BALL_VY * speed;
}

export function collideAABB(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
  );
}

// Estética "tubo de neón": interior oscuro teñido, contorno luminoso con
// resplandor y un filo de brillo arriba. Todo con primitivas, sin imágenes.

export function drawPaddle(
  ctx: CanvasRenderingContext2D,
  paddle: Rect,
  colors: BloqueBusterPalette,
  glows: GlowCache,
): void {
  const { x, y, w, h } = paddle;
  const r = h / 2;
  const color = colors.paddle;
  glows.draw(
    ctx,
    { key: `paddle:${color}`, w, h, color, blur: 18 * colors.glow },
    x,
    y,
    (g) => {
      g.fillStyle = color;
      g.beginPath();
      g.roundRect(0, 0, w, h, r);
      g.fill();
    },
  );

  // Línea central incandescente
  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = colors.paddleCore;
  ctx.fillRect(x + r, y + h / 2 - 1, w - r * 2, 2);
  ctx.restore();
}

export function drawBall(
  ctx: CanvasRenderingContext2D,
  ball: Rect,
  colors: BloqueBusterPalette,
  glows: GlowCache,
): void {
  const cx = ball.x + ball.w / 2;
  const cy = ball.y + ball.h / 2;
  const r = ball.w / 2;
  const color = colors.ballGlow;
  glows.draw(
    ctx,
    {
      key: `ball:${colors.ball}:${color}`,
      w: ball.w,
      h: ball.h,
      color,
      blur: 14 * colors.glow,
    },
    ball.x,
    ball.y,
    (g) => {
      g.fillStyle = colors.ball;
      g.beginPath();
      g.arc(r, r, r - 1, 0, Math.PI * 2);
      g.fill();
    },
  );

  // Reflejo
  ctx.fillStyle = colors.highlight;
  ctx.beginPath();
  ctx.arc(cx - r * 0.3, cy - r * 0.3, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
}

// Un bloque roto deja su hueco: un contorno discontinuo casi invisible que
// mantiene legible el patrón del nivel.
export function drawBlock(
  ctx: CanvasRenderingContext2D,
  block: Block,
  colors: BloqueBusterPalette,
  glows: GlowCache,
): void {
  const color = colors.blocks[block.color];
  const x = block.x + 3;
  const y = block.y + 3;
  const w = block.w - 6;
  const h = block.h - 6;

  ctx.save();
  if (!block.alive) {
    ctx.globalAlpha = 0.22;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 4]);
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.restore();
    return;
  }

  // Interior teñido
  ctx.globalAlpha = colors.blockFill;
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  ctx.restore();

  // Tubo luminoso: lo único del bloque con resplandor
  glows.draw(
    ctx,
    { key: `block:${color}`, w, h, color, blur: 10 * colors.glow },
    x,
    y,
    (g) => {
      g.strokeStyle = color;
      g.lineWidth = 2;
      g.strokeRect(1, 1, w - 2, h - 2);
    },
  );

  // Filo de brillo superior
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = colors.highlight;
  ctx.fillRect(x + 4, y + 4, w - 8, 1);
  ctx.restore();
}

// Direcciones fijas de las esquirlas (unitarias, aplanadas en vertical como el bloque).
const SHARDS: readonly [number, number][] = [
  [-1, -0.6],
  [0, -1],
  [1, -0.6],
  [1, 0.6],
  [0, 1],
  [-1, 0.6],
];

// Lo que sobresalen del bloque la onda y las esquirlas en su fase más lejana.
const EXPLOSION_OVERFLOW_X = 40;
const EXPLOSION_OVERFLOW_Y = 20;

// 4 fases en EXPLOSION_DURATION, como los 4 frames del original:
// 0 destello · 1 onda + esquirlas · 2 esquirlas lejos · 3 chispas.
export function drawExplosion(
  ctx: CanvasRenderingContext2D,
  explosion: Explosion,
  colors: BloqueBusterPalette,
  glows: GlowCache,
): void {
  const color = colors.blocks[explosion.color];
  const phase = Math.min(
    Math.floor((explosion.elapsed / EXPLOSION_DURATION) * 4),
    3,
  );
  const { w, h } = explosion;
  // Un sprite por color y fase, con sitio para lo que sale del bloque
  glows.draw(
    ctx,
    {
      key: `explosion:${phase}:${color}`,
      w: w + EXPLOSION_OVERFLOW_X * 2,
      h: h + EXPLOSION_OVERFLOW_Y * 2,
      color,
      blur: 16 * colors.glow,
    },
    explosion.x - EXPLOSION_OVERFLOW_X,
    explosion.y - EXPLOSION_OVERFLOW_Y,
    (g) => paintExplosion(g, phase, w, h, color, colors.highlight),
  );
}

function paintExplosion(
  g: CanvasRenderingContext2D,
  phase: number,
  w: number,
  h: number,
  color: string,
  highlight: string,
): void {
  const x = EXPLOSION_OVERFLOW_X;
  const y = EXPLOSION_OVERFLOW_Y;
  const cx = x + w / 2;
  const cy = y + h / 2;

  if (phase === 0) {
    // Destello: el bloque se enciende al blanco
    g.fillStyle = color;
    g.fillRect(x + 1, y + 1, w - 2, h - 2);
    g.globalAlpha = 0.8;
    g.fillStyle = highlight;
    g.fillRect(x + 6, y + 6, w - 12, h - 12);
    return;
  }

  // Onda: el contorno se expande y se apaga
  if (phase < 3) {
    const grow = phase * 5;
    g.globalAlpha = phase === 1 ? 0.8 : 0.35;
    g.strokeStyle = color;
    g.lineWidth = 2;
    g.strokeRect(x - grow, y - grow, w + grow * 2, h + grow * 2);
  }

  // Esquirlas que se alejan y se encogen hasta quedar en chispas
  const dist = [0, 14, 26, 36][phase];
  const size = [0, 6, 4, 3][phase];
  g.globalAlpha = [1, 1, 0.75, 0.5][phase];
  g.fillStyle = phase === 3 ? highlight : color;
  for (const [dx, dy] of SHARDS) {
    const sx = cx + dx * (w / 2 + dist);
    const sy = cy + dy * (h / 2 + dist * 0.5);
    g.fillRect(sx - size / 2, sy - size / 2, size, size);
  }
}
