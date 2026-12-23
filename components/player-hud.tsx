"use client";

import { memo } from "react";

type PlayerHudProps = {
  name: string;
  score: number;
  lives: number;
  /** `false` en juegos sin vidas: se oculta "Vidas". */
  showLives: boolean;
  level: number;
  paused: boolean;
  /** Con mando táctil: añade REGRESAR y, si se puede, PANTALLA COMPLETA. */
  touchMode: boolean;
  fullscreenSupported: boolean;
  fullscreenActive: boolean;
  onBack: () => void;
  onTogglePause: () => void;
  onEnd: () => void;
  onExit: () => void;
  onToggleFullscreen: () => void;
};

/** Barra superior del player: estadísticas de la partida y botones. */
export const PlayerHud = memo(function PlayerHud({
  name,
  score,
  lives,
  showLives,
  level,
  paused,
  touchMode,
  fullscreenSupported,
  fullscreenActive,
  onBack,
  onTogglePause,
  onEnd,
  onExit,
  onToggleFullscreen,
}: PlayerHudProps) {
  return (
    <div className="player-hud">
      <div className="hud-stats">
        <div className="hud-stat">
          <div className="l">Jugador</div>
          <div className="v" style={{ color: "var(--ink)" }}>
            {name}
          </div>
        </div>
        <div className="hud-stat">
          <div className="l">Puntuación</div>
          <div className="v">{score.toLocaleString("es-ES")}</div>
        </div>
        {showLives && (
          <div className="hud-stat lives">
            <div className="l">Vidas</div>
            <div className="v">{"♥ ".repeat(lives).trim() || "—"}</div>
          </div>
        )}
        <div className="hud-stat level">
          <div className="l">Nivel</div>
          <div className="v">{String(level).padStart(2, "0")}</div>
        </div>
      </div>
      <div className="hud-actions">
        {touchMode && (
          <button className="btn ghost" onClick={onBack}>
            REGRESAR
          </button>
        )}
        <button className="btn yellow" onClick={onTogglePause}>
          {paused ? "REANUDAR" : "PAUSA"}
        </button>
        <button className="btn magenta" onClick={onEnd}>
          FIN
        </button>
        <button className="btn ghost" onClick={onExit}>
          SALIR
        </button>
        {touchMode && fullscreenSupported && (
          <button className="btn hud-fullscreen" onClick={onToggleFullscreen}>
            {fullscreenActive
              ? "SALIR DE PANTALLA COMPLETA"
              : "PANTALLA COMPLETA"}
          </button>
        )}
      </div>
    </div>
  );
});
