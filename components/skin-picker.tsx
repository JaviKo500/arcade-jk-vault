"use client";

import { memo } from "react";
import type { SkinId } from "@/lib/games/types";

const SKIN_LABELS: Record<SkinId, string> = {
  classic: "CLÁSICO",
  neon: "NEÓN",
  retro: "RETRO",
};

type SkinPickerProps = {
  /** Skins que ofrece el motor, en el orden en que se muestran. */
  skins: readonly SkinId[];
  value: SkinId;
  onChange: (skin: SkinId) => void;
};

/** Selector de skin del player. */
export const SkinPicker = memo(function SkinPicker({
  skins,
  value,
  onChange,
}: SkinPickerProps) {
  return (
    <div className="skin-picker" role="radiogroup" aria-label="Skin">
      <span className="skin-picker-label">SKIN</span>
      {skins.map((id) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={value === id}
          className={`skin-option skin-${id}${value === id ? " active" : ""}`}
          onClick={(event) => {
            onChange(id);
            // Sin foco, Espacio sigue disparando en el juego
            event.currentTarget.blur();
          }}
        >
          <span className="skin-swatch" aria-hidden="true" />
          {SKIN_LABELS[id]}
        </button>
      ))}
    </div>
  );
});
