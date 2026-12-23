import type { SkinId } from "../types";

// Espacio lógico del canvas (lo fija GameCanvas) y campo de juego de 16×14
// celdas de 40 px (640×560) centrado en horizontal. La franja superior de 40 px
// queda para la barra de tiempo.
export const W = 800;
export const H = 600;
export const CELL = 40;
export const COLS = 16;
export const ROWS = 14;
export const FIELD_W = COLS * CELL; // 640
export const FIELD_H = ROWS * CELL; // 560
export const OX = (W - FIELD_W) / 2; // 80
export const OY = H - FIELD_H; // 40

// Zonas (índice de fila, 0 = arriba).
export const ROW_GOALS = 0;
export const ROW_RIVER_TOP = 1;
export const ROW_RIVER_BOT = 6;
export const ROW_SAFE_MID = 7;
export const ROW_ROAD_TOP = 8;
export const ROW_ROAD_BOT = 12;
export const ROW_START = 13;

// Cinco nidos de 2 columnas, separados por orilla.
export const BAY_COLS: readonly number[] = [1, 4, 7, 10, 13];
export const BAY_WIDTH = 2;

// Reglas.
export const INITIAL_LIVES = 3;
export const START_COL = 8;
export const JUMP_DURATION = 0.12; // s
export const DEAD_DURATION = 0.8; // s
export const BASE_TIME = 25; // s por rana en el nivel 1
export const TIME_STEP = 1; // s menos por nivel
export const MIN_TIME = 12; // s
export const LEVEL_SPEED_FACTOR = 1.15; // +15 % por nivel
export const MAX_SPEED_FACTOR = 2.5;
export const POINTS_PER_ROW = 10;
export const POINTS_PER_BAY = 50;
export const POINTS_PER_SECOND_LEFT = 10;
export const POINTS_PER_ROUND = 200;
export const MAX_SCORE = 10_000_000; // check de scores.score
export const MAX_DT = 0.05; // s

// Nenúfares que se hunden: visibles 3 s (los últimos 0,6 s avisan) y 1,5 s bajo el agua.
export const DIVE_VISIBLE = 3;
export const DIVE_HIDDEN = 1.5;
export const DIVE_WARNING = 0.6;

export type EntityType = "car" | "truck" | "log" | "pad";

export type LaneDef = {
  readonly row: number;
  readonly kind: "road" | "river";
  /** Celdas por segundo en el nivel 1. */
  readonly speed: number;
  readonly dir: 1 | -1;
  readonly type: EntityType;
  readonly width: number;
  /** Columna inicial de cada entidad dentro del periodo del carril. */
  readonly xs: readonly number[];
  /** Índices de `xs` que se hunden (solo nenúfares). */
  readonly dives?: readonly number[];
};

// Los carriles dan la vuelta cada LANE_PERIOD celdas: 16 visibles + 4 ocultas,
// así una entidad de hasta 4 celdas reaparece ya fuera de la vista.
export const LANE_PERIOD = 20;

export const LANES: readonly LaneDef[] = [
  // Río (la rana viaja con la plataforma)
  {
    row: 1,
    kind: "river",
    speed: 1.5,
    dir: -1,
    type: "log",
    width: 3,
    xs: [2, 8, 14],
  },
  {
    row: 2,
    kind: "river",
    speed: 1.2,
    dir: 1,
    type: "log",
    width: 2,
    xs: [0, 5, 10, 15],
  },
  {
    row: 3,
    kind: "river",
    speed: 1.5,
    dir: -1,
    type: "pad",
    width: 2,
    xs: [0, 4, 8, 12, 16],
    dives: [1, 3],
  },
  {
    row: 4,
    kind: "river",
    speed: 1.8,
    dir: 1,
    type: "log",
    width: 4,
    xs: [1, 11],
  },
  {
    row: 5,
    kind: "river",
    speed: 1.0,
    dir: 1,
    type: "log",
    width: 3,
    xs: [0, 6, 13],
  },
  {
    row: 6,
    kind: "river",
    speed: 1.3,
    dir: -1,
    type: "pad",
    width: 3,
    xs: [0, 5, 10, 15],
    dives: [1, 3],
  },
  // Carretera
  {
    row: 8,
    kind: "road",
    speed: 1.6,
    dir: -1,
    type: "truck",
    width: 3,
    xs: [3, 12],
  },
  {
    row: 9,
    kind: "road",
    speed: 2.0,
    dir: 1,
    type: "car",
    width: 2,
    xs: [0, 7, 13],
  },
  {
    row: 10,
    kind: "road",
    speed: 2.6,
    dir: -1,
    type: "car",
    width: 1,
    xs: [2, 9, 14],
  },
  {
    row: 11,
    kind: "road",
    speed: 1.3,
    dir: 1,
    type: "truck",
    width: 3,
    xs: [0, 10],
  },
  {
    row: 12,
    kind: "road",
    speed: 1.8,
    dir: -1,
    type: "car",
    width: 1,
    xs: [0, 5, 10, 15],
  },
];

// ── Skins ─────────────────────────────────────────────────────────────────────
// Un campo por rol pintado en el canvas. `glow` escala todos los `shadowBlur`
// del motor (0 = sin glow). Ningún color del render vive fuera de `SKINS`.
export type RanariaPalette = {
  background: string;
  /** Marco del campo de juego. */
  frame: string;
  water: string;
  waterLine: string;
  road: string;
  roadLine: string;
  safe: string;
  safeDetail: string;
  bank: string;
  bay: string;
  bayBorder: string;
  /** Colores de coche, en rotación por carril. */
  cars: readonly [string, string, string];
  truck: string;
  truckCab: string;
  wheel: string;
  glass: string;
  log: string;
  logLine: string;
  pad: string;
  padDetail: string;
  frog: string;
  frogEye: string;
  frogPupil: string;
  /** Parpadeo de la rana al morir. */
  dead: string;
  timeHigh: string;
  timeMid: string;
  timeLow: string;
  timeTrack: string;
  /** Velo tras el texto de la pantalla de inicio (con alfa). */
  overlay: string;
  text: string;
  textDim: string;
  glow: number;
};

export const DEFAULT_SKIN: SkinId = "classic";

export const SKINS: Record<SkinId, RanariaPalette> = {
  // Paleta original: tokens neón de app/globals.css sobre zonas oscuras.
  classic: {
    background: "#0a0a0f",
    frame: "#2a2e4a",
    water: "#061a3a",
    waterLine: "rgba(0,245,255,0.16)",
    road: "#07070b",
    roadLine: "rgba(230,233,255,0.32)",
    safe: "#0c2a1c",
    safeDetail: "rgba(0,255,136,0.22)",
    bank: "#1c5a35",
    bay: "#04140c",
    bayBorder: "#f5c400",
    cars: ["#ff006e", "#f5ff00", "#00f5ff"],
    truck: "#9aa0c0",
    truckCab: "#ff8a00",
    wheel: "#1a1a24",
    glass: "#e6e9ff",
    log: "#a8662c",
    logLine: "#5e3413",
    pad: "#128f52",
    padDetail: "#06401f",
    frog: "#00ff88",
    frogEye: "#ffffff",
    frogPupil: "#0a0a0f",
    dead: "#ff006e",
    timeHigh: "#00ff88",
    timeMid: "#f5ff00",
    timeLow: "#ff006e",
    timeTrack: "#1a1c2e",
    overlay: "rgba(10,10,15,0.78)",
    text: "#e6e9ff",
    textDim: "#8a8fb5",
    glow: 1,
  },
  // Synthwave: rana amarilla, río índigo con troncos violeta, orilla y tierra
  // púrpura, y glow alto.
  neon: {
    background: "#07020f",
    frame: "#5a2a9a",
    water: "#0a0a3c",
    waterLine: "rgba(0,245,255,0.22)",
    road: "#07020f",
    roadLine: "rgba(255,43,214,0.4)",
    safe: "#1f0a3a",
    safeDetail: "rgba(255,43,214,0.35)",
    bank: "#35106a",
    bay: "#07020f",
    bayBorder: "#ff2bd6",
    cars: ["#ff2bd6", "#00f5ff", "#ff6b2c"],
    truck: "#8f7bff",
    truckCab: "#00ff88",
    wheel: "#2a1a44",
    glass: "#07020f",
    log: "#a63cff",
    logLine: "#4a1385",
    pad: "#009a6c",
    padDetail: "#00402d",
    frog: "#f5ff00",
    frogEye: "#07020f",
    frogPupil: "#00f5ff",
    dead: "#ff3b5c",
    timeHigh: "#00f5ff",
    timeMid: "#f5ff00",
    timeLow: "#ff2bd6",
    timeTrack: "#1f0a3a",
    overlay: "rgba(7,2,15,0.84)",
    text: "#f5ff00",
    textDim: "#b8a6ff",
    glow: 1.75,
  },
  // 8-bit: paleta PICO-8 (con su ampliación) sobre negro, plana y sin glow.
  retro: {
    background: "#000000",
    frame: "#5f574f",
    water: "#111d35",
    waterLine: "rgba(41,173,255,0.3)",
    road: "#000000",
    roadLine: "#5f574f",
    safe: "#291814",
    safeDetail: "#742f29",
    bank: "#422136",
    bay: "#000000",
    bayBorder: "#ffec27",
    cars: ["#ff004d", "#29adff", "#ff77a8"],
    truck: "#c2c3c7",
    truckCab: "#ffa300",
    wheel: "#5f574f",
    glass: "#1d2b53",
    log: "#ab5236",
    logLine: "#742f29",
    pad: "#008751",
    padDetail: "#125359",
    frog: "#a8e72e",
    frogEye: "#fff1e8",
    frogPupil: "#000000",
    dead: "#ff004d",
    timeHigh: "#a8e72e",
    timeMid: "#ffa300",
    timeLow: "#ff004d",
    timeTrack: "#1d2b53",
    overlay: "rgba(0,0,0,0.84)",
    text: "#fff1e8",
    textDim: "#c2c3c7",
    glow: 0,
  },
};
