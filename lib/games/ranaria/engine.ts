import type {
  GameCallbacks,
  GameFactory,
  GameInstance,
  GameOptions,
  SkinId,
} from "../types";
import { createGlowCache, drawGlowText } from "../glow-cache";
import {
  BASE_TIME,
  BAY_COLS,
  COLS,
  DEAD_DURATION,
  DEFAULT_SKIN,
  FIELD_H,
  FIELD_W,
  H,
  INITIAL_LIVES,
  JUMP_DURATION,
  MAX_DT,
  MAX_SCORE,
  MIN_TIME,
  OX,
  OY,
  POINTS_PER_BAY,
  POINTS_PER_ROUND,
  POINTS_PER_ROW,
  POINTS_PER_SECOND_LEFT,
  ROW_GOALS,
  ROW_START,
  SKINS,
  TIME_STEP,
  W,
} from "./constants";
import {
  type Direction,
  type Frog,
  type Lane,
  advanceLanes,
  bayAt,
  buildLanes,
  checkRoadCollision,
  clipField,
  drawField,
  drawFrog,
  drawLanes,
  drawTimeFill,
  getSupport,
  initialFrog,
  isRiverRow,
  jumpTarget,
} from "./entities";

// Motor de RANARIA: una rana cruza 5 carriles de tráfico y 6 de río a saltos de
// una celda hasta llenar 5 nidos, con tiempo por rana y 3 vidas. Todo el
// estado vive en la instancia.

type Phase = "ready" | "playing" | "dead" | "gameover";
// "ready": pantalla de inicio; el tráfico y el río ya se mueven
// "playing": la rana salta y el tiempo corre (la pausa es un flag aparte)
// "dead": 0,8 s de parpadeo en el sitio de la muerte; la vida ya se restó
// "gameover": sin vidas o llamada a end(). Ya se llamó a onGameOver

type EngineState = {
  phase: Phase;
  paused: boolean;
  inputEnabled: boolean;
  lanes: Lane[];
  frog: Frog;
  pendingDir: Direction | null; // búfer de 1 salto
  bays: boolean[];
  timeLimit: number; // s por rana en este nivel
  timeLeft: number;
  deadTimer: number;
  bestRow: number; // fila más alta ya puntuada en este viaje
  score: number;
  lives: number;
  level: number;
};

function timeLimitFor(level: number): number {
  return Math.max(BASE_TIME - (level - 1) * TIME_STEP, MIN_TIME);
}

/** Pila de fuentes de la plataforma, con `monospace` de respaldo. */
function resolveFontFamily(canvas: HTMLCanvasElement): string {
  const family = getComputedStyle(canvas)
    .getPropertyValue("--font-press-start-2p")
    .trim();
  return family ? `${family}, monospace` : "monospace";
}

export const createRanariaGame: GameFactory = (
  canvas: HTMLCanvasElement,
  callbacks: GameCallbacks,
  options?: GameOptions,
): GameInstance => {
  const ctxOrNull = canvas.getContext("2d");
  if (!ctxOrNull) throw new Error("Canvas 2D no disponible");
  const ctx: CanvasRenderingContext2D = ctxOrNull;
  const fontFamily = resolveFontFamily(canvas);
  // En táctil se arranca con el botón A del mando virtual y se salta con la
  // cruceta. Los textos son mayores: en un móvil vertical el canvas se ve a ~0,46×.
  const touch = options?.touch ?? false;
  const startText = touch
    ? "PULSA A PARA EMPEZAR"
    : "PULSA ESPACIO PARA EMPEZAR";
  const hintText = touch ? "CRUCETA PARA SALTAR" : "FLECHAS O WASD PARA SALTAR";
  const fontSizes = touch
    ? { start: 26, hint: 24, time: 24 }
    : { start: 14, hint: 10, time: 12 };
  // Ancho reservado al rótulo TIEMPO, a la izquierda de la barra
  const timeLabelW = touch ? 156 : 110;
  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  // ── Estado ──────────────────────────────────────────────────────────────────
  const state: EngineState = createInitialState();
  // Paleta activa; `setSkin` la cambia sin tocar el estado de la partida.
  let colors = SKINS[DEFAULT_SKIN];
  // Resplandores precalculados de la paleta activa
  const glows = createGlowCache();

  // Último valor notificado a la plataforma: los callbacks solo se llaman
  // cuando el valor cambia, nunca en cada frame.
  const reported: {
    score: number | null;
    lives: number | null;
    level: number | null;
    paused: boolean | null;
  } = { score: null, lives: null, level: null, paused: null };

  function createInitialState(): EngineState {
    return {
      phase: "ready",
      paused: false,
      inputEnabled: true,
      lanes: buildLanes(1),
      frog: initialFrog(),
      pendingDir: null,
      bays: BAY_COLS.map(() => false),
      timeLimit: timeLimitFor(1),
      timeLeft: timeLimitFor(1),
      deadTimer: 0,
      bestRow: ROW_START,
      score: 0,
      lives: INITIAL_LIVES,
      level: 1,
    };
  }

  function sync() {
    if (reported.score !== state.score) {
      reported.score = state.score;
      callbacks.onScore(state.score);
    }
    if (reported.lives !== state.lives) {
      reported.lives = state.lives;
      callbacks.onLives(state.lives);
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
  function addScore(points: number) {
    state.score = Math.min(state.score + points, MAX_SCORE);
  }

  function gameOver() {
    state.phase = "gameover";
    sync();
    callbacks.onGameOver(state.score);
  }

  // Rana de vuelta a la fila de inicio con el tiempo completo
  function resetFrog() {
    state.frog = initialFrog();
    state.pendingDir = null;
    state.timeLeft = state.timeLimit;
  }

  function killFrog() {
    state.pendingDir = null;
    state.frog.animating = false;
    state.lives--;
    if (state.lives <= 0) {
      state.lives = 0;
      gameOver();
    } else {
      state.phase = "dead";
      state.deadTimer = DEAD_DURATION;
    }
  }

  function completeRound() {
    addScore(POINTS_PER_ROUND);
    state.level++;
    state.bays = BAY_COLS.map(() => false);
    state.lanes = buildLanes(state.level);
    state.timeLimit = timeLimitFor(state.level);
  }

  // Nido libre: se ocupa y puntúa. Nido ocupado u orilla: muerte.
  function checkGoal() {
    const bay = bayAt(state.frog.x);
    if (bay < 0 || state.bays[bay]) {
      killFrog();
      return;
    }
    state.bays[bay] = true;
    addScore(
      POINTS_PER_BAY + Math.floor(state.timeLeft) * POINTS_PER_SECOND_LEFT,
    );
    if (state.bays.every(Boolean)) completeRound();
    state.bestRow = ROW_START;
    resetFrog();
  }

  function startJump(dir: Direction) {
    const { frog } = state;
    frog.facing = dir;
    const target = jumpTarget(frog, dir);
    if (!target) return;
    frog.animating = true;
    frog.animT = 0;
    frog.fromX = frog.x;
    frog.fromRow = frog.row;
    frog.toX = target.x;
    frog.toRow = target.row;
  }

  function land() {
    const { frog } = state;
    frog.x = frog.toX;
    frog.row = frog.toRow;
    frog.animating = false;
    // +10 por cada fila nueva hacia arriba en este viaje
    if (frog.row < state.bestRow) {
      addScore((state.bestRow - frog.row) * POINTS_PER_ROW);
      state.bestRow = frog.row;
    }
    if (frog.row === ROW_GOALS) checkGoal();
  }

  // ── Update ──────────────────────────────────────────────────────────────────
  function updateFrog(dt: number) {
    const { frog } = state;
    if (frog.animating) {
      frog.animT += dt;
      if (frog.animT < JUMP_DURATION) return;
      land();
      if (state.phase !== "playing") return;
    } else if (state.pendingDir) {
      const dir = state.pendingDir;
      state.pendingDir = null;
      startJump(dir);
      if (frog.animating) return;
    }

    // En reposo: la carretera mata, el río arrastra o ahoga
    if (checkRoadCollision(frog, state.lanes)) {
      killFrog();
      return;
    }
    if (isRiverRow(frog.row)) {
      const support = getSupport(frog, state.lanes);
      if (!support) {
        killFrog();
        return;
      }
      frog.x += support.lane.speed * support.lane.dir * dt;
      // Arrastrada fuera por un borde lateral
      const center = frog.x + 0.5;
      if (center < 0 || center > COLS) killFrog();
    }
  }

  function update(dt: number) {
    if (state.phase === "gameover") return;
    advanceLanes(state.lanes, dt);

    if (state.phase === "playing") {
      updateFrog(dt);
      if (state.phase !== "playing") return;
      state.timeLeft -= dt;
      if (state.timeLeft <= 0) {
        state.timeLeft = 0;
        killFrog();
      }
    } else if (state.phase === "dead") {
      state.deadTimer -= dt;
      if (state.deadTimer <= 0) {
        resetFrog();
        state.phase = "playing";
      }
    }
  }

  // ── Draw ────────────────────────────────────────────────────────────────────
  // Sin puntuación, vidas, nivel ni overlays de fin: eso lo muestra la
  // plataforma. La barra de tiempo es un indicador propio de la mecánica.
  function text(
    value: string,
    x: number,
    y: number,
    size: number,
    color: string,
    glow = 0,
    align: CanvasTextAlign = "center",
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
        baseline: "middle",
      },
      x,
      y,
    );
  }

  // Parpadeo de máquina arcade (on/off cada `periodMs`), salvo con movimiento reducido
  function blinkOn(periodMs: number): boolean {
    return reducedMotion || Math.floor(performance.now() / periodMs) % 2 === 0;
  }

  function drawTimeBar() {
    const ratio = Math.max(state.timeLeft / state.timeLimit, 0);
    const color =
      ratio > 0.5
        ? colors.timeHigh
        : ratio > 0.25
          ? colors.timeMid
          : colors.timeLow;
    const x = OX + timeLabelW;
    const w = FIELD_W - timeLabelW;
    text("TIEMPO", OX, OY / 2, fontSizes.time, colors.text, 0, "left");
    ctx.fillStyle = colors.timeTrack;
    ctx.fillRect(x, 12, w, 16);
    drawTimeFill(ctx, colors, glows, color, x, 12, w * ratio, 16);
  }

  function drawStartScreen() {
    const cx = W / 2;
    ctx.fillStyle = colors.overlay;
    ctx.fillRect(OX, 190, FIELD_W, 180);
    text("RANARIA", cx, 236, 32, colors.frog, 18);
    if (blinkOn(500)) text(startText, cx, 296, fontSizes.start, colors.text, 8);
    text(hintText, cx, 336, fontSizes.hint, colors.textDim);
  }

  function draw() {
    ctx.fillStyle = colors.background;
    ctx.fillRect(0, 0, W, H);
    drawTimeBar();

    ctx.save();
    clipField(ctx);
    drawField(ctx, colors, glows, state.bays, performance.now(), reducedMotion);
    drawLanes(ctx, colors, glows, state.lanes);
    // Tras morir, la rana alterna entre su color y el de muerte
    const flash =
      state.phase === "dead" &&
      (reducedMotion || Math.floor(state.deadTimer * 10) % 2 === 0);
    if (state.phase !== "gameover")
      drawFrog(
        ctx,
        colors,
        glows,
        state.frog,
        Math.min(state.frog.animT / JUMP_DURATION, 1),
        flash ? colors.dead : colors.frog,
      );
    ctx.restore();

    ctx.strokeStyle = colors.frame;
    ctx.lineWidth = 2;
    ctx.strokeRect(OX - 1, OY - 1, FIELD_W + 2, FIELD_H + 2);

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
  // Teclas que la página no debe usar para hacer scroll mientras se juega
  const SCROLL_KEYS = new Set([
    "ArrowUp",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
    "Space",
  ]);

  const DIRECTION_KEYS: Partial<Record<string, Direction>> = {
    ArrowUp: "up",
    KeyW: "up",
    ArrowDown: "down",
    KeyS: "down",
    ArrowLeft: "left",
    KeyA: "left",
    ArrowRight: "right",
    KeyD: "right",
  };

  function onKeyDown(e: KeyboardEvent) {
    // Con la entrada desactivada (modal abierto) no se toca el evento, para
    // que el input de iniciales funcione con normalidad.
    if (!state.inputEnabled) return;

    if (e.code === "KeyP" || e.code === "Escape") {
      const { phase } = state;
      // En "ready" no pausan, pero sí reanudan (p. ej. tras cambiar de pestaña)
      if (
        !e.repeat &&
        (state.paused || phase === "playing" || phase === "dead")
      )
        togglePause();
      return;
    }

    if (SCROLL_KEYS.has(e.code)) e.preventDefault();
    if (state.paused || state.phase === "gameover") return;

    if (e.code === "Space") {
      if (state.phase === "ready" && !e.repeat) {
        state.phase = "playing";
        lastTime = null;
      }
      return;
    }

    // Un salto por pulsación: mantener la tecla no encadena saltos
    const dir = DIRECTION_KEYS[e.code];
    if (dir && state.phase === "playing" && !e.repeat) state.pendingDir = dir;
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

  // Score 0, 3 vidas, nivel 1, nidos vacíos y vuelta a la pantalla de inicio.
  function restart() {
    const { inputEnabled } = state;
    Object.assign(state, createInitialState(), { inputEnabled });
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

  // El loop sigue dibujando en pausa, así que el cambio se ve en el siguiente frame.
  function setSkin(skin: SkinId) {
    colors = SKINS[skin] ?? SKINS[DEFAULT_SKIN];
    glows.clear();
  }

  function destroy() {
    destroyed = true;
    glows.clear();
    if (rafId !== null) cancelAnimationFrame(rafId);
    rafId = null;
    window.removeEventListener("keydown", onKeyDown);
    document.removeEventListener("visibilitychange", onVisibilityChange);
  }

  return {
    start,
    pause,
    resume,
    restart,
    end,
    setInputEnabled,
    setSkin,
    destroy,
  };
};
