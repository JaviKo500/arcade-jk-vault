import type {
  GameCallbacks,
  GameFactory,
  GameInstance,
  GameOptions,
  SkinId,
} from "../types";
import { createGlowCache, drawGlowText } from "../glow-cache";
import {
  BLOCK,
  BOARD_X,
  BOARD_Y,
  COLS,
  DEFAULT_SKIN,
  H,
  KICKS,
  LINE_SCORES,
  MAX_DT,
  MAX_SCORE,
  ROWS,
  SKINS,
  W,
} from "./constants";
import {
  type Board,
  type Piece,
  clearFullRows,
  collide,
  createBoard,
  drawBlock,
  ghostY,
  merge,
  randomPiece,
  rotateCW,
} from "./entities";

// Motor de CAÍDA: port del loop, la caída, las líneas y la puntuación de
// references/03-tetris/game.js. Todo el estado vive en la instancia.

type Phase = "ready" | "playing" | "gameover";
// "ready": pantalla "PULSA ESPACIO PARA EMPEZAR", con el tablero vacío
// "playing": partida en curso (la pausa es un flag aparte)
// "gameover": la pieza nueva colisionó al aparecer, o se llamó a end(); ya se llamó a onGameOver

type EngineState = {
  phase: Phase;
  paused: boolean;
  inputEnabled: boolean;
  board: Board;
  current: Piece;
  next: Piece;
  score: number;
  lines: number;
  level: number;
  dropAccum: number; // s
  dropInterval: number; // s
};

/** Intervalo de caída en segundos: el `max(100, 1000 − (nivel − 1) × 90)` ms del original. */
function dropIntervalFor(level: number): number {
  return Math.max(0.1, 1 - (level - 1) * 0.09);
}

/** Pila de fuentes de la plataforma, con `monospace` de respaldo. */
function resolveFontFamily(canvas: HTMLCanvasElement): string {
  const family = getComputedStyle(canvas)
    .getPropertyValue("--font-press-start-2p")
    .trim();
  return family ? `${family}, monospace` : "monospace";
}

export const createCaidaGame: GameFactory = (
  canvas: HTMLCanvasElement,
  callbacks: GameCallbacks,
  options?: GameOptions,
): GameInstance => {
  const ctxOrNull = canvas.getContext("2d");
  if (!ctxOrNull) throw new Error("Canvas 2D no disponible");
  const ctx: CanvasRenderingContext2D = ctxOrNull;
  const fontFamily = resolveFontFamily(canvas);
  // En táctil se arranca con el botón A del mando virtual
  const startText = options?.touch ? "PULSA A" : "PULSA ESPACIO";

  // Paleta activa; `setSkin` la cambia sin tocar el estado de la partida.
  let colors = SKINS[DEFAULT_SKIN];
  // Resplandores precalculados de la paleta activa
  const glows = createGlowCache();

  // ── Estado ──────────────────────────────────────────────────────────────────
  const state: EngineState = createInitialState();

  // Último valor notificado a la plataforma: los callbacks solo se llaman
  // cuando el valor cambia, nunca en cada frame. `onLives` no se usa: CAÍDA
  // no tiene vidas.
  const reported: {
    score: number | null;
    level: number | null;
    paused: boolean | null;
  } = { score: null, level: null, paused: null };

  function createInitialState(): EngineState {
    return {
      phase: "ready",
      paused: false,
      inputEnabled: true,
      board: createBoard(),
      current: randomPiece(),
      next: randomPiece(),
      score: 0,
      lines: 0,
      level: 1,
      dropAccum: 0,
      dropInterval: dropIntervalFor(1),
    };
  }

  function sync() {
    if (reported.score !== state.score) {
      reported.score = state.score;
      callbacks.onScore(state.score);
    }
    if (reported.level !== state.level) {
      reported.level = state.level;
      callbacks.onLevel(state.level);
    }
    if (reported.paused !== state.paused) {
      reported.paused = state.paused;
      callbacks.onPauseChange(state.paused);
    }
  }

  // ── Reglas ──────────────────────────────────────────────────────────────────
  // Único punto donde cambia la puntuación, con el tope de `scores.score`.
  function addScore(points: number) {
    state.score = Math.min(state.score + points, MAX_SCORE);
  }

  function gameOver() {
    state.phase = "gameover";
    sync();
    callbacks.onGameOver(state.score);
  }

  function spawn() {
    state.current = state.next;
    state.next = randomPiece();
    const { current } = state;
    if (collide(state.board, current.shape, current.x, current.y)) gameOver();
  }

  function clearLines() {
    const cleared = clearFullRows(state.board);
    if (!cleared) return;
    state.lines += cleared;
    // Puntos con el nivel previo a la jugada; el nivel se recalcula después
    addScore((LINE_SCORES[cleared] ?? 0) * state.level);
    state.level = Math.floor(state.lines / 10) + 1;
    state.dropInterval = dropIntervalFor(state.level);
  }

  function lockPiece() {
    merge(state.board, state.current);
    clearLines();
    spawn();
  }

  function softDrop() {
    const { current } = state;
    if (!collide(state.board, current.shape, current.x, current.y + 1)) {
      current.y++;
      addScore(1);
    } else {
      lockPiece();
    }
  }

  function hardDrop() {
    const { current } = state;
    const gy = ghostY(state.board, current);
    addScore((gy - current.y) * 2);
    current.y = gy;
    lockPiece();
  }

  function tryRotate() {
    const { current } = state;
    const rotated = rotateCW(current.shape);
    for (const kick of KICKS) {
      if (!collide(state.board, rotated, current.x + kick, current.y)) {
        current.shape = rotated;
        current.x += kick;
        return;
      }
    }
  }

  // ── Update ──────────────────────────────────────────────────────────────────
  function update(dt: number) {
    if (state.phase !== "playing") return;

    state.dropAccum += dt;
    if (state.dropAccum >= state.dropInterval) {
      // Como el original: se pone a 0, no se resta el intervalo
      state.dropAccum = 0;
      const { current } = state;
      if (!collide(state.board, current.shape, current.x, current.y + 1)) {
        current.y++;
      } else {
        lockPiece();
      }
    }
  }

  // ── Draw ────────────────────────────────────────────────────────────────────
  const BOARD_W = COLS * BLOCK;
  const BOARD_H = ROWS * BLOCK;
  const PANEL_PAD = 28;
  const RIGHT_X = BOARD_X + BOARD_W;
  const RIGHT_W = W - RIGHT_X;
  const RAIL_W = 2; // grosor de los raíles del pozo

  function text(
    value: string,
    x: number,
    y: number,
    size: number,
    color: string,
    align: CanvasTextAlign = "left",
    glow = 0,
  ) {
    drawGlowText(
      glows,
      ctx,
      {
        value,
        size,
        fontFamily,
        color,
        blur: glow * colors.glow,
        align,
        baseline: "top",
      },
      x,
      y,
    );
  }

  function drawPiece(piece: Piece, row: number, alpha = 1) {
    for (let r = 0; r < piece.shape.length; r++)
      for (let c = 0; c < piece.shape[r].length; c++)
        if (piece.shape[r][c] && row + r >= 0)
          drawBlock(
            ctx,
            colors,
            BOARD_X + (piece.x + c) * BLOCK,
            BOARD_Y + (row + r) * BLOCK,
            piece.shape[r][c],
            BLOCK,
            alpha,
          );
  }

  function drawBoard() {
    ctx.fillStyle = colors.well;
    ctx.fillRect(BOARD_X, BOARD_Y, BOARD_W, BOARD_H);

    // Rejilla tenue
    ctx.strokeStyle = colors.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 1; c < COLS; c++) {
      ctx.moveTo(BOARD_X + c * BLOCK + 0.5, BOARD_Y);
      ctx.lineTo(BOARD_X + c * BLOCK + 0.5, BOARD_Y + BOARD_H);
    }
    for (let r = 1; r < ROWS; r++) {
      ctx.moveTo(BOARD_X, BOARD_Y + r * BLOCK + 0.5);
      ctx.lineTo(BOARD_X + BOARD_W, BOARD_Y + r * BLOCK + 0.5);
    }
    ctx.stroke();

    const { board } = state;
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++)
        drawBlock(
          ctx,
          colors,
          BOARD_X + c * BLOCK,
          BOARD_Y + r * BLOCK,
          board[r][c],
          BLOCK,
        );

    if (state.phase !== "ready") {
      const { current } = state;
      if (state.phase === "playing")
        drawPiece(current, ghostY(state.board, current), colors.ghostAlpha);
      drawPiece(current, current.y);
    }

    // Raíles neón del pozo
    const color = colors.accent;
    const rail = {
      key: `rail:${color}`,
      w: RAIL_W,
      h: H,
      color,
      blur: 12 * colors.glow,
    };
    for (const x of [BOARD_X - RAIL_W, RIGHT_X])
      glows.draw(ctx, rail, x, 0, (g) => {
        g.fillStyle = color;
        g.fillRect(0, 0, RAIL_W, H);
      });
  }

  type Cap = { label?: string; arrow?: "left" | "right" | "up" | "down" };

  // Tecla con contorno; las flechas se dibujan como triángulos para no
  // depender de los glifos de la fuente.
  function drawKeycap(cap: Cap, x: number, y: number): number {
    const h = 24;
    const w = cap.label ? Math.max(h, cap.label.length * 8 + 14) : h;
    ctx.save();
    ctx.strokeStyle = colors.keycap;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, 4);
    ctx.stroke();
    ctx.restore();

    if (cap.label) {
      text(cap.label, x + w / 2, y + 8, 8, colors.text, "center");
    } else if (cap.arrow) {
      const cx = x + w / 2;
      const cy = y + h / 2;
      const s = 5;
      const pts: Record<NonNullable<Cap["arrow"]>, [number, number][]> = {
        left: [
          [cx - s, cy],
          [cx + s, cy - s],
          [cx + s, cy + s],
        ],
        right: [
          [cx + s, cy],
          [cx - s, cy - s],
          [cx - s, cy + s],
        ],
        up: [
          [cx, cy - s],
          [cx - s, cy + s],
          [cx + s, cy + s],
        ],
        down: [
          [cx, cy + s],
          [cx - s, cy - s],
          [cx + s, cy - s],
        ],
      };
      const [a, b, c] = pts[cap.arrow];
      ctx.fillStyle = colors.text;
      ctx.beginPath();
      ctx.moveTo(...a);
      ctx.lineTo(...b);
      ctx.lineTo(...c);
      ctx.closePath();
      ctx.fill();
    }
    return w;
  }

  const CONTROLS: { caps: Cap[]; action: string }[] = [
    { caps: [{ arrow: "left" }, { arrow: "right" }], action: "MOVER" },
    { caps: [{ arrow: "up" }, { label: "X" }], action: "GIRAR" },
    { caps: [{ arrow: "down" }], action: "BAJAR" },
    { caps: [{ label: "ESPACIO" }], action: "SOLTAR" },
    { caps: [{ label: "P" }, { label: "ESC" }], action: "PAUSA" },
  ];

  function drawControlsPanel() {
    text("CONTROLES", PANEL_PAD, 48, 10, colors.accent, "left", 8);
    CONTROLS.forEach((row, i) => {
      const y = 92 + i * 48;
      let x = PANEL_PAD;
      for (const cap of row.caps) x += drawKeycap(cap, x, y) + 6;
      text(row.action, 136, y + 8, 8, colors.textDim);
    });
  }

  function drawNextPanel() {
    const cx = RIGHT_X + RIGHT_W / 2;
    text("SIGUIENTE", cx, 48, 10, colors.accent, "center", 8);

    // Caja de 4×4 celdas, con la pieza centrada por sus celdas ocupadas
    const box = 4 * BLOCK;
    const boxX = cx - box / 2;
    const boxY = 84;
    ctx.save();
    ctx.strokeStyle = colors.keycap;
    ctx.lineWidth = 1;
    ctx.strokeRect(boxX - 8.5, boxY - 8.5, box + 17, box + 17);
    ctx.restore();

    const { shape } = state.next;
    let minR = Infinity,
      maxR = -1,
      minC = Infinity,
      maxC = -1;
    for (let r = 0; r < shape.length; r++)
      for (let c = 0; c < shape[r].length; c++)
        if (shape[r][c]) {
          minR = Math.min(minR, r);
          maxR = Math.max(maxR, r);
          minC = Math.min(minC, c);
          maxC = Math.max(maxC, c);
        }
    const offX = boxX + (box - (maxC - minC + 1) * BLOCK) / 2;
    const offY = boxY + (box - (maxR - minR + 1) * BLOCK) / 2;
    for (let r = minR; r <= maxR; r++)
      for (let c = minC; c <= maxC; c++)
        drawBlock(
          ctx,
          colors,
          offX + (c - minC) * BLOCK,
          offY + (r - minR) * BLOCK,
          shape[r][c],
          BLOCK,
        );

    text("LÍNEAS", cx, 260, 10, colors.accent, "center", 8);
    text(String(state.lines), cx, 292, 28, colors.text, "center", 10);
  }

  function drawStartScreen() {
    const cx = BOARD_X + BOARD_W / 2;
    text("CAÍDA", cx, H / 2 - 70, 28, colors.accent, "center", 14);
    // Parpadeo suave del texto, como en las máquinas arcade
    if (Math.floor(performance.now() / 500) % 2 === 1) return;
    text(startText, cx, H / 2 + 10, 14, colors.text, "center", 8);
    text("PARA EMPEZAR", cx, H / 2 + 34, 14, colors.text, "center", 8);
  }

  function draw() {
    ctx.fillStyle = colors.background;
    ctx.fillRect(0, 0, W, H);

    drawBoard();
    drawControlsPanel();
    drawNextPanel();
    if (state.phase === "ready") drawStartScreen();
  }

  // ── Loop principal ──────────────────────────────────────────────────────────
  let rafId: number | null = null;
  let lastTime: number | null = null;
  let destroyed = false;

  function loop(ts: number) {
    if (state.paused) {
      // Al reanudar, el primer dt vuelve a ser 0
      lastTime = null;
    } else {
      const dt =
        lastTime === null ? 0 : Math.min((ts - lastTime) / 1000, MAX_DT);
      lastTime = ts;
      update(dt);
    }
    sync();
    // Un callback pudo haber destruido la instancia durante este frame
    if (destroyed) return;
    draw();
    rafId = requestAnimationFrame(loop);
  }

  // ── Entrada ─────────────────────────────────────────────────────────────────
  // Teclas que la página no debe usar para hacer scroll (ni escribir) mientras se juega
  const GAME_KEYS = new Set([
    "ArrowLeft",
    "ArrowRight",
    "ArrowUp",
    "ArrowDown",
    "Space",
    "KeyX",
  ]);

  // Evita que la autorrepetición del Espacio que arrancó la partida haga
  // hard drop mientras sigue pulsado. Se limpia con la siguiente pulsación nueva.
  let swallowSpaceRepeat = false;

  function moveHorizontal(dx: number) {
    const { current } = state;
    if (!collide(state.board, current.shape, current.x + dx, current.y))
      current.x += dx;
  }

  // Se mantiene la autorrepetición del sistema operativo, como en el original.
  function onKeyDown(e: KeyboardEvent) {
    // Con la entrada desactivada (modal abierto) no se toca el evento, para
    // que el input de iniciales funcione con normalidad.
    if (!state.inputEnabled) return;

    if (e.code === "KeyP" || e.code === "Escape") {
      if (!e.repeat) togglePause();
      return;
    }

    if (!GAME_KEYS.has(e.code)) return;
    e.preventDefault();
    if (state.paused || state.phase === "gameover") return;

    if (e.code === "Space" && !e.repeat) swallowSpaceRepeat = false;

    if (state.phase === "ready") {
      // Arranca la partida y sale: esta pulsación no hace hard drop
      if (e.code === "Space" && !e.repeat) {
        state.phase = "playing";
        state.dropAccum = 0;
        swallowSpaceRepeat = true;
      }
      return;
    }

    switch (e.code) {
      case "ArrowLeft":
        moveHorizontal(-1);
        break;
      case "ArrowRight":
        moveHorizontal(1);
        break;
      case "ArrowDown":
        softDrop();
        break;
      case "ArrowUp":
      case "KeyX":
        tryRotate();
        break;
      case "Space":
        if (!swallowSpaceRepeat) hardDrop();
        break;
    }
    sync();
  }

  function onVisibilityChange() {
    if (document.hidden) pause();
  }

  // ── API de control ──────────────────────────────────────────────────────────
  function start() {
    if (destroyed || rafId !== null) return;
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("visibilitychange", onVisibilityChange);
    lastTime = null;
    sync();
    rafId = requestAnimationFrame(loop);
  }

  function pause() {
    if (state.phase === "gameover" || state.paused) return;
    state.paused = true;
    sync();
  }

  function resume() {
    if (state.phase === "gameover" || !state.paused) return;
    state.paused = false;
    lastTime = null;
    sync();
  }

  function togglePause() {
    if (state.paused) resume();
    else pause();
  }

  // Tablero vacío, score 0, líneas 0, nivel 1 y vuelta a la pantalla de inicio
  function restart() {
    const { inputEnabled } = state;
    Object.assign(state, createInitialState(), { inputEnabled });
    swallowSpaceRepeat = false;
    lastTime = null;
    sync();
  }

  function end() {
    if (state.phase === "gameover") return;
    state.paused = false;
    gameOver();
  }

  function setInputEnabled(enabled: boolean) {
    state.inputEnabled = enabled;
  }

  function destroy() {
    destroyed = true;
    glows.clear();
    if (rafId !== null) cancelAnimationFrame(rafId);
    rafId = null;
    window.removeEventListener("keydown", onKeyDown);
    document.removeEventListener("visibilitychange", onVisibilityChange);
  }

  // Solo cambia la paleta: no reinicia, no toca la puntuación ni dispara callbacks.
  function setSkin(skin: SkinId) {
    colors = SKINS[skin] ?? SKINS[DEFAULT_SKIN];
    glows.clear();
  }

  return {
    start,
    pause,
    resume,
    restart,
    end,
    setInputEnabled,
    destroy,
    setSkin,
  };
};
