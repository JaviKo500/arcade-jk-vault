// Brillos precalculados: `shadowBlur` es caro si se recalcula en cada frame, así
// que cada figura con resplandor se pinta una vez en un canvas auxiliar (sprite)
// y después solo se copia con `drawImage`.

/** Tamaño del dibujo sin contar el margen del resplandor, en px del canvas. */
export type GlowSpriteSpec = {
  /**
   * Todo lo que cambia el dibujo: figura, color, tamaño y fase. La posición y la
   * rotación no, porque se aplican al dibujar.
   */
  key: string;
  w: number;
  h: number;
  /** Color del resplandor. */
  color: string;
  /** px, ya multiplicado por `palette.glow`. Con 0 se pinta sin sprite. */
  blur: number;
  /**
   * El sprite guarda solo el resplandor y la figura se pinta en vivo encima.
   * Para líneas finas que giran: como imagen girada saldrían borrosas.
   */
  glowOnly?: boolean;
};

export type GlowCache = {
  /**
   * Dibuja el sprite con su esquina en (x, y). Si no existe, lo crea con
   * `paint`, que pinta la figura con origen en (0, 0) y la sombra ya aplicada.
   */
  draw: (
    ctx: CanvasRenderingContext2D,
    spec: GlowSpriteSpec,
    x: number,
    y: number,
    paint: (ctx: CanvasRenderingContext2D) => void,
  ) => void;
  /** Vacía la caché. Se llama en `setSkin` y en `destroy`. */
  clear: () => void;
};

export const MAX_GLOW_SPRITES = 128;

type Sprite = { canvas: HTMLCanvasElement; margin: number };

// El desenfoque del canvas es gaussiano con sigma = blur / 2 y se apaga a las
// 3 sigmas; 2 px más cubren el suavizado de los bordes.
function marginFor(blur: number): number {
  return Math.ceil(blur * 1.5) + 2;
}

function createSprite(
  { w, h, color, blur, glowOnly }: GlowSpriteSpec,
  paint: (ctx: CanvasRenderingContext2D) => void,
): Sprite | null {
  const margin = marginFor(blur);
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w) + margin * 2;
  canvas.height = Math.ceil(h) + margin * 2;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  // Solo resplandor: la figura queda fuera del canvas y su sombra, dentro
  const offset = glowOnly ? canvas.width : 0;
  ctx.translate(margin - offset, margin);
  ctx.shadowOffsetX = offset;
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  paint(ctx);
  return { canvas, margin };
}

/** Una caché por instancia de motor: no hay estado global. */
export function createGlowCache(): GlowCache {
  // `Map` conserva el orden de inserción: el primero es el que lleva más
  // tiempo sin usarse, porque cada uso lo vuelve a insertar al final.
  const sprites = new Map<string, Sprite>();

  return {
    draw(ctx, spec, x, y, paint) {
      let sprite: Sprite | null = null;
      if (spec.blur > 0) {
        sprite = sprites.get(spec.key) ?? createSprite(spec, paint);
        if (sprite) {
          sprites.delete(spec.key);
          sprites.set(spec.key, sprite);
          if (sprites.size > MAX_GLOW_SPRITES) {
            const oldest = sprites.keys().next();
            if (!oldest.done) sprites.delete(oldest.value);
          }
        }
      }
      if (sprite) {
        ctx.drawImage(sprite.canvas, x - sprite.margin, y - sprite.margin);
        if (!spec.glowOnly) return;
      }
      // Figura en vivo: `glowOnly`, sin resplandor o sin canvas auxiliar
      ctx.save();
      ctx.translate(x, y);
      paint(ctx);
      ctx.restore();
    },
    clear() {
      sprites.clear();
    },
  };
}

export type GlowTextSpec = {
  value: string;
  /** px. */
  size: number;
  /** Pila de fuentes ya resuelta, con la principal en primer lugar. */
  fontFamily: string;
  color: string;
  /** Color del resplandor; por defecto, el del texto. */
  glowColor?: string;
  /** px, ya multiplicado por `palette.glow`. Con 0 no hay resplandor. */
  blur: number;
  align: CanvasTextAlign;
  baseline: CanvasTextBaseline;
  /** Letras en vivo sobre el resplandor, para textos que se mueven. */
  glowOnly?: boolean;
};

// Se mira solo la fuente principal: las de respaldo pueden no cargarse nunca
function isFontReady({ size, fontFamily }: GlowTextSpec): boolean {
  return document.fonts.check(`${size}px ${fontFamily.split(",")[0]}`);
}

/**
 * Texto con resplandor anclado en (x, y), como `fillText`. Solo se guarda en la
 * caché con la fuente ya cargada, para no fijar un sprite con la de respaldo.
 */
export function drawGlowText(
  glows: GlowCache,
  ctx: CanvasRenderingContext2D,
  text: GlowTextSpec,
  x: number,
  y: number,
): void {
  const { value, size, fontFamily, color, blur, align, baseline } = text;
  const glowColor = text.glowColor ?? color;
  // Caja holgada: Press Start 2P ocupa `size` px por carácter. El ancla es un
  // número entero de px para que el texto caiga igual que con `fillText`.
  const w = (value.length + 2) * size;
  const h = size * 3;
  const anchorX =
    align === "center"
      ? Math.round(w / 2)
      : align === "right" || align === "end"
        ? w - size
        : size;
  const anchorY = size;
  const paint = (g: CanvasRenderingContext2D) => {
    if (g !== ctx) {
      // El canvas de la página hereda el `letter-spacing` del sitio; el auxiliar no
      const { letterSpacing } = getComputedStyle(ctx.canvas);
      g.letterSpacing = letterSpacing === "normal" ? "0px" : letterSpacing;
    }
    g.font = `${size}px ${fontFamily}`;
    g.textAlign = align;
    g.textBaseline = baseline;
    g.fillStyle = color;
    g.fillText(value, anchorX, anchorY);
  };

  if (blur > 0 && !isFontReady(text)) {
    ctx.save();
    ctx.translate(x - anchorX, y - anchorY);
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = blur;
    paint(ctx);
    ctx.restore();
    return;
  }
  const key = `text:${value}:${size}:${align}:${baseline}:${color}:${glowColor}:${blur}`;
  glows.draw(
    ctx,
    { key, w, h, color: glowColor, blur, glowOnly: text.glowOnly },
    x - anchorX,
    y - anchorY,
    paint,
  );
}
