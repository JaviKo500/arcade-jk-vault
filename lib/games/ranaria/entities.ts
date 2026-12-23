import type { GlowCache } from "../glow-cache";
import {
  BAY_COLS,
  BAY_WIDTH,
  CELL,
  COLS,
  DIVE_HIDDEN,
  DIVE_VISIBLE,
  DIVE_WARNING,
  type EntityType,
  FIELD_H,
  FIELD_W,
  LANE_PERIOD,
  LANES,
  LEVEL_SPEED_FACTOR,
  MAX_SPEED_FACTOR,
  OX,
  OY,
  ROW_GOALS,
  ROW_RIVER_BOT,
  ROW_RIVER_TOP,
  ROW_ROAD_BOT,
  ROW_ROAD_TOP,
  ROW_SAFE_MID,
  ROW_START,
  type RanariaPalette,
  START_COL,
} from "./constants";

export type Direction = "up" | "down" | "left" | "right";

export type Entity = {
  /** Borde izquierdo en celdas (fraccionario). */
  x: number;
  width: number;
  type: EntityType;
  /** Nenúfar que se hunde periódicamente. */
  dives: boolean;
  /** s dentro del ciclo visible → hundido. */
  diveT: number;
  /** Variante de color (coches). */
  tint: number;
};

export type Lane = {
  row: number;
  kind: "road" | "river";
  /** Celdas por segundo, ya escaladas por nivel. */
  speed: number;
  dir: 1 | -1;
  entities: Entity[];
};

export type Frog = {
  /** Borde izquierdo en celdas. Entero fuera del río; fraccionario sobre una plataforma. */
  x: number;
  row: number;
  animating: boolean;
  animT: number;
  fromX: number;
  fromRow: number;
  toX: number;
  toRow: number;
  facing: Direction;
};

const DELTAS: Record<Direction, { dx: number; dy: number }> = {
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
};

const ANGLES: Record<Direction, number> = {
  up: 0,
  right: Math.PI / 2,
  down: Math.PI,
  left: -Math.PI / 2,
};

const DIVE_CYCLE = DIVE_VISIBLE + DIVE_HIDDEN;

export function speedFactor(level: number): number {
  return Math.min(LEVEL_SPEED_FACTOR ** (level - 1), MAX_SPEED_FACTOR);
}

export function isRiverRow(row: number): boolean {
  return row >= ROW_RIVER_TOP && row <= ROW_RIVER_BOT;
}

export function isRoadRow(row: number): boolean {
  return row >= ROW_ROAD_TOP && row <= ROW_ROAD_BOT;
}

export function buildLanes(level: number): Lane[] {
  const factor = speedFactor(level);
  return LANES.map((def) => ({
    row: def.row,
    kind: def.kind,
    speed: def.speed * factor,
    dir: def.dir,
    entities: def.xs.map((x, i) => ({
      x,
      width: def.width,
      type: def.type,
      dives: def.dives?.includes(i) ?? false,
      // Desfase por grupo: no se hunden todos a la vez
      diveT: (i * 1.7) % DIVE_CYCLE,
      tint: (def.row + i) % 3,
    })),
  }));
}

/** Mueve las entidades y avanza el ciclo de los nenúfares. */
export function advanceLanes(lanes: Lane[], dt: number) {
  for (const lane of lanes) {
    const dx = lane.speed * lane.dir * dt;
    for (const e of lane.entities) {
      e.x += dx;
      // Reaparece por el lado opuesto, ya fuera de la vista
      if (lane.dir === 1 && e.x >= COLS) e.x -= LANE_PERIOD;
      else if (lane.dir === -1 && e.x + e.width <= 0) e.x += LANE_PERIOD;
      if (e.dives) e.diveT = (e.diveT + dt) % DIVE_CYCLE;
    }
  }
}

export function isSubmerged(e: Entity): boolean {
  return e.dives && e.diveT >= DIVE_VISIBLE;
}

function isSinking(e: Entity): boolean {
  return e.dives && e.diveT >= DIVE_VISIBLE - DIVE_WARNING && !isSubmerged(e);
}

function laneAt(lanes: Lane[], row: number): Lane | undefined {
  return lanes.find((lane) => lane.row === row);
}

/** `true` si un vehículo solapa a la rana (con 0,15 celdas de margen por lado). */
export function checkRoadCollision(frog: Frog, lanes: Lane[]): boolean {
  const lane = laneAt(lanes, frog.row);
  if (!lane || lane.kind !== "road") return false;
  const left = frog.x + 0.15;
  const right = frog.x + 0.85;
  return lane.entities.some((e) => right > e.x && left < e.x + e.width);
}

/**
 * Carril y plataforma que sostienen a la rana en el río, o `null` si está en
 * el agua. Un nenúfar hundido no sostiene.
 */
export function getSupport(
  frog: Frog,
  lanes: Lane[],
): { lane: Lane; entity: Entity } | null {
  const lane = laneAt(lanes, frog.row);
  if (!lane || lane.kind !== "river") return null;
  const center = frog.x + 0.5;
  for (const entity of lane.entities) {
    if (isSubmerged(entity)) continue;
    if (center >= entity.x - 0.1 && center <= entity.x + entity.width + 0.1)
      return { lane, entity };
  }
  return null;
}

/** Índice del nido bajo el centro de la rana, o -1 si cae en la orilla. */
export function bayAt(x: number): number {
  const center = x + 0.5;
  return BAY_COLS.findIndex((col) => center >= col && center < col + BAY_WIDTH);
}

export function initialFrog(): Frog {
  return {
    x: START_COL,
    row: ROW_START,
    animating: false,
    animT: 0,
    fromX: START_COL,
    fromRow: ROW_START,
    toX: START_COL,
    toRow: ROW_START,
    facing: "up",
  };
}

/**
 * Destino de un salto de una celda, o `null` si no hay movimiento (borde
 * lateral o fila de inicio hacia abajo).
 */
export function jumpTarget(
  frog: Frog,
  dir: Direction,
): { x: number; row: number } | null {
  const { dx, dy } = DELTAS[dir];
  const row = frog.row + dy;
  if (row > ROW_START || row < ROW_GOALS) return null;
  let x = Math.min(Math.max(frog.x + dx, 0), COLS - 1);
  // Fuera del río la rana vuelve a la rejilla
  if (!isRiverRow(row)) x = Math.round(x);
  if (x === frog.x && row === frog.row) return null;
  return { x, row };
}

// ── Dibujo ────────────────────────────────────────────────────────────────────
const px = (x: number) => OX + x * CELL;
const py = (row: number) => OY + row * CELL;

export function drawField(
  ctx: CanvasRenderingContext2D,
  c: RanariaPalette,
  glows: GlowCache,
  bays: readonly boolean[],
  timeMs: number,
  reducedMotion: boolean,
) {
  // Río
  ctx.fillStyle = c.water;
  ctx.fillRect(
    OX,
    py(ROW_RIVER_TOP),
    FIELD_W,
    (ROW_RIVER_BOT - ROW_RIVER_TOP + 1) * CELL,
  );
  ctx.fillStyle = c.waterLine;
  const drift = reducedMotion ? 0 : (timeMs / 60) % 80;
  for (let row = ROW_RIVER_TOP; row <= ROW_RIVER_BOT; row++) {
    const offset = (row % 2 === 0 ? drift : 80 - drift) - 80;
    for (let x = offset; x < FIELD_W; x += 80)
      ctx.fillRect(OX + x, py(row) + CELL - 6, 36, 2);
  }

  // Carretera con líneas discontinuas entre carriles
  ctx.fillStyle = c.road;
  ctx.fillRect(
    OX,
    py(ROW_ROAD_TOP),
    FIELD_W,
    (ROW_ROAD_BOT - ROW_ROAD_TOP + 1) * CELL,
  );
  ctx.fillStyle = c.roadLine;
  for (let row = ROW_ROAD_TOP + 1; row <= ROW_ROAD_BOT; row++)
    for (let x = 8; x < FIELD_W; x += 40)
      ctx.fillRect(OX + x, py(row) - 1, 24, 2);

  // Zonas seguras
  for (const row of [ROW_SAFE_MID, ROW_START]) {
    ctx.fillStyle = c.safe;
    ctx.fillRect(OX, py(row), FIELD_W, CELL);
    ctx.fillStyle = c.safeDetail;
    for (let col = 0; col < COLS; col++) {
      ctx.fillRect(px(col) + 8, py(row) + 10, 4, 4);
      ctx.fillRect(px(col) + 26, py(row) + 24, 4, 4);
    }
  }

  // Orilla y nidos
  ctx.fillStyle = c.bank;
  ctx.fillRect(OX, py(ROW_GOALS), FIELD_W, CELL);
  BAY_COLS.forEach((col, i) => {
    const x = px(col) + 2;
    const y = py(ROW_GOALS) + 3;
    const w = BAY_WIDTH * CELL - 4;
    const h = CELL - 3;
    ctx.fillStyle = c.bay;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = c.bayBorder;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    if (bays[i])
      drawFrogShape(
        ctx,
        c,
        glows,
        px(col + BAY_WIDTH / 2),
        py(ROW_GOALS) + CELL / 2 + 2,
        Math.PI,
        0,
        c.frog,
      );
  });
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function drawVehicle(
  ctx: CanvasRenderingContext2D,
  c: RanariaPalette,
  glows: GlowCache,
  e: Entity,
  row: number,
  dir: 1 | -1,
) {
  const x = px(e.x) + 3;
  const y = py(row) + 7;
  const w = e.width * CELL - 6;
  const h = CELL - 14;
  // Ruedas
  ctx.fillStyle = c.wheel;
  for (const wx of [x + 9, x + w - 9]) {
    ctx.beginPath();
    ctx.arc(wx, y, 5, 0, Math.PI * 2);
    ctx.arc(wx, y + h, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  const front = dir === 1 ? x + w : x;
  if (e.type === "truck") {
    ctx.fillStyle = c.truck;
    roundRect(ctx, x, y, w, h, 3);
    // Cabina en el lado hacia el que avanza
    ctx.fillStyle = c.truckCab;
    roundRect(ctx, dir === 1 ? front - 28 : front, y, 28, h, 4);
    ctx.fillStyle = c.glass;
    ctx.fillRect(dir === 1 ? front - 10 : front + 5, y + 4, 5, h - 8);
  } else {
    const color = c.cars[e.tint % c.cars.length];
    glows.draw(
      ctx,
      { key: `car:${w}:${color}`, w, h, color, blur: 8 * c.glow },
      x,
      y,
      (g) => {
        g.fillStyle = color;
        roundRect(g, 0, 0, w, h, 7);
      },
    );
    // Parabrisas hacia el frente
    ctx.fillStyle = c.glass;
    ctx.fillRect(dir === 1 ? front - 14 : front + 9, y + 5, 5, h - 10);
  }
}

function drawLog(
  ctx: CanvasRenderingContext2D,
  c: RanariaPalette,
  e: Entity,
  row: number,
) {
  const x = px(e.x) + 1;
  const y = py(row) + 6;
  const w = e.width * CELL - 2;
  const h = CELL - 12;
  ctx.fillStyle = c.log;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = c.logLine;
  for (let lx = x + 14; lx < x + w - 14; lx += 22) {
    ctx.fillRect(lx, y + 7, 12, 2);
    ctx.fillRect(lx + 6, y + h - 9, 12, 2);
  }
}

function drawPads(
  ctx: CanvasRenderingContext2D,
  c: RanariaPalette,
  e: Entity,
  row: number,
) {
  const submerged = isSubmerged(e);
  const sinking = isSinking(e);
  ctx.save();
  for (let i = 0; i < e.width; i++) {
    const cx = px(e.x + i) + CELL / 2;
    const cy = py(row) + CELL / 2;
    if (submerged) {
      // Solo queda la silueta bajo el agua
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = c.pad;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0, Math.PI * 2);
      ctx.stroke();
      continue;
    }
    const r = sinking ? 12 : 16;
    ctx.globalAlpha = sinking ? 0.7 : 1;
    ctx.fillStyle = c.pad;
    ctx.beginPath();
    // Hoja con una muesca
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, 0.35, Math.PI * 2 - 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = c.padDetail;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.55, 0.8, Math.PI * 2 - 0.8);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawLanes(
  ctx: CanvasRenderingContext2D,
  c: RanariaPalette,
  glows: GlowCache,
  lanes: readonly Lane[],
) {
  for (const lane of lanes) {
    for (const e of lane.entities) {
      if (e.x >= COLS || e.x + e.width <= 0) continue;
      if (e.type === "log") drawLog(ctx, c, e, lane.row);
      else if (e.type === "pad") drawPads(ctx, c, e, lane.row);
      else drawVehicle(ctx, c, glows, e, lane.row, lane.dir);
    }
  }
}

// Caja del cuerpo con las patas estiradas al máximo, centrada en la rana
const FROG_BOX = 32;
// El estiramiento se redondea a 4 pasos: un sprite por paso
const STRETCH_STEPS = 4;

/** Rana con centro en (cx, cy). `stretch` 0–1 estira las patas durante el salto. */
function drawFrogShape(
  ctx: CanvasRenderingContext2D,
  c: RanariaPalette,
  glows: GlowCache,
  cx: number,
  cy: number,
  angle: number,
  stretch: number,
  color: string,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  const step = Math.round(stretch * (STRETCH_STEPS - 1));
  glows.draw(
    ctx,
    {
      key: `frog:${step}:${color}`,
      w: FROG_BOX,
      h: FROG_BOX,
      color,
      blur: 10 * c.glow,
    },
    -FROG_BOX / 2,
    -FROG_BOX / 2,
    (g) => {
      g.translate(FROG_BOX / 2, FROG_BOX / 2);
      g.fillStyle = color;
      // Patas: traseras más largas al saltar
      const s = step / (STRETCH_STEPS - 1);
      const back = 6 + s * 6;
      const fore = 4 + s * 3;
      g.fillRect(-15, 4, 5, back);
      g.fillRect(10, 4, 5, back);
      g.fillRect(-14, -8 - fore, 4, fore + 2);
      g.fillRect(10, -8 - fore, 4, fore + 2);
      // Cuerpo 28×24
      g.beginPath();
      g.ellipse(0, 0, 12, 14, 0, 0, Math.PI * 2);
      g.fill();
    },
  );
  // Ojos
  for (const ex of [-6, 6]) {
    ctx.fillStyle = c.frogEye;
    ctx.beginPath();
    ctx.arc(ex, -9, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = c.frogPupil;
    ctx.beginPath();
    ctx.arc(ex, -10, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawFrog(
  ctx: CanvasRenderingContext2D,
  c: RanariaPalette,
  glows: GlowCache,
  frog: Frog,
  jumpProgress: number,
  color: string,
) {
  const t = frog.animating ? jumpProgress : 1;
  const x = frog.animating ? frog.fromX + (frog.toX - frog.fromX) * t : frog.x;
  const row = frog.animating
    ? frog.fromRow + (frog.toRow - frog.fromRow) * t
    : frog.row;
  const stretch = frog.animating ? Math.sin(t * Math.PI) : 0;
  drawFrogShape(
    ctx,
    c,
    glows,
    px(x) + CELL / 2,
    py(row) + CELL / 2,
    ANGLES[frog.facing],
    stretch,
    color,
  );
}

// Extremo de la barra de tiempo: más ancho que el resplandor de cualquier skin
const BAR_CAP = 32;
const BAR_SPRITE_W = BAR_CAP * 4;

/**
 * Relleno de la barra de tiempo. Su ancho cambia en cada frame, así que un único
 * sprite por color se dibuja en 3 trozos: extremos fijos y centro estirado. Los
 * cortes caen en px enteros para que no se note la unión.
 */
export function drawTimeFill(
  ctx: CanvasRenderingContext2D,
  c: RanariaPalette,
  glows: GlowCache,
  color: string,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  if (w <= 0) return;
  if (!c.glow) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
    return;
  }
  const spec = {
    key: `time:${color}`,
    w: BAR_SPRITE_W,
    h,
    color,
    blur: 8 * c.glow,
  };
  const paint = (g: CanvasRenderingContext2D) => {
    g.fillStyle = color;
    g.fillRect(0, 0, BAR_SPRITE_W, h);
  };
  const end = x + w;
  const middle = Math.round(x + w / 2);
  const cutLeft = Math.min(x + BAR_CAP, middle);
  const cutRight = Math.max(Math.floor(end - BAR_CAP), middle);
  const piece = (from: number, to: number, draw: () => void) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(from, y - BAR_CAP, to - from, h + BAR_CAP * 2);
    ctx.clip();
    draw();
    ctx.restore();
  };

  piece(x - BAR_CAP, cutLeft, () => glows.draw(ctx, spec, x, y, paint));
  if (cutRight > cutLeft)
    piece(cutLeft, cutRight, () => {
      ctx.translate(cutLeft, 0);
      ctx.scale((cutRight - cutLeft) / (BAR_SPRITE_W - BAR_CAP * 2), 1);
      glows.draw(ctx, spec, -BAR_CAP, y, paint);
    });
  piece(cutRight, Math.ceil(end) + BAR_CAP, () =>
    glows.draw(ctx, spec, end - BAR_SPRITE_W, y, paint),
  );
}

/** Recorta el dibujo al campo de juego: lo que sale por los lados no se ve. */
export function clipField(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  ctx.rect(OX, OY, FIELD_W, FIELD_H);
  ctx.clip();
}
