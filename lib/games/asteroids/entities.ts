import { type GlowCache, drawGlowText } from "../glow-cache";
import {
  type AsteroidSize,
  type AsteroidsPalette,
  H,
  POWERUP_TTL,
  RADII,
  SPEEDS,
  TRIPLE_SPREAD,
  W,
} from "./constants";

// Port de las clases de references/02-asteroids/game.js. Misma lógica; el
// contexto, el input y la paleta llegan como parámetros en lugar de globales.

export type Palette = AsteroidsPalette;

/** Teclas mantenidas, indexadas por `KeyboardEvent.code`. */
export type InputState = {
  keys: Record<string, boolean>;
};

type Point = { x: number; y: number };

// ── Utils ─────────────────────────────────────────────────────────────────────
export const wrap = (v: number, max: number) => ((v % max) + max) % max;
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const rand = (min: number, max: number) =>
  min + Math.random() * (max - min);
export const randInt = (min: number, max: number) =>
  Math.floor(rand(min, max + 1));

// ── Bullet ────────────────────────────────────────────────────────────────────
export class Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ttl = 1.1;
  radius = 2;
  dead = false;

  constructor(x: number, y: number, angle: number) {
    const SPEED = 520;
    this.x = x;
    this.y = y;
    this.vx = Math.cos(angle) * SPEED;
    this.vy = Math.sin(angle) * SPEED;
  }

  update(dt: number) {
    this.x = wrap(this.x + this.vx * dt, W);
    this.y = wrap(this.y + this.vy * dt, H);
    this.ttl -= dt;
    if (this.ttl <= 0) this.dead = true;
  }

  draw(ctx: CanvasRenderingContext2D, colors: Palette, glows: GlowCache) {
    const color = colors.bullet;
    const r = this.radius;
    glows.draw(
      ctx,
      {
        key: `bullet:${color}`,
        w: r * 2,
        h: r * 2,
        color,
        blur: 6 * colors.glow,
        glowOnly: true,
      },
      this.x - r,
      this.y - r,
      (g) => {
        g.fillStyle = color;
        g.beginPath();
        g.arc(r, r, r, 0, Math.PI * 2);
        g.fill();
      },
    );
  }
}

// ── Asteroid ──────────────────────────────────────────────────────────────────
export class Asteroid {
  x: number;
  y: number;
  size: AsteroidSize;
  radius: number;
  dead = false;
  vx: number;
  vy: number;
  rotSpeed: number;
  rot: number;
  verts: [number, number][];
  /** Identifica su sprite: cada asteroide tiene un polígono distinto. */
  readonly shapeKey: string;

  constructor(x: number, y: number, size: AsteroidSize = 3) {
    this.x = x;
    this.y = y;
    this.size = size;
    this.radius = RADII[size];

    const angle = rand(0, Math.PI * 2);
    const speed = SPEEDS[size] + rand(-15, 15);
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.rotSpeed = rand(-1.2, 1.2);
    this.rot = rand(0, Math.PI * 2);

    // Polígono irregular
    const n = randInt(8, 13);
    this.verts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = this.radius * rand(0.6, 1.0);
      this.verts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    this.shapeKey = this.verts.join("|");
  }

  update(dt: number) {
    this.x = wrap(this.x + this.vx * dt, W);
    this.y = wrap(this.y + this.vy * dt, H);
    this.rot += this.rotSpeed * dt;
  }

  split(): Asteroid[] {
    if (this.size <= 1) return [];
    const next = (this.size - 1) as AsteroidSize;
    return [
      new Asteroid(this.x, this.y, next),
      new Asteroid(this.x, this.y, next),
    ];
  }

  draw(ctx: CanvasRenderingContext2D, colors: Palette, glows: GlowCache) {
    const r = this.radius;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rot);
    glows.draw(
      ctx,
      {
        key: `asteroid:${colors.asteroid}:${this.shapeKey}`,
        w: r * 2,
        h: r * 2,
        color: colors.asteroidGlow,
        blur: 8 * colors.glow,
        glowOnly: true,
      },
      -r,
      -r,
      (g) => {
        g.translate(r, r);
        g.strokeStyle = colors.asteroid;
        g.lineWidth = 1.5;
        g.lineJoin = "round";
        g.beginPath();
        g.moveTo(this.verts[0][0], this.verts[0][1]);
        for (let i = 1; i < this.verts.length; i++)
          g.lineTo(this.verts[i][0], this.verts[i][1]);
        g.closePath();
        g.stroke();
      },
    );
    ctx.restore();
  }
}

// ── PowerUp ───────────────────────────────────────────────────────────────────
export class PowerUp {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius = 12;
  ttl = POWERUP_TTL;
  dead = false;

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
    const angle = rand(0, Math.PI * 2);
    const speed = rand(20, 40);
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
  }

  update(dt: number) {
    this.x = wrap(this.x + this.vx * dt, W);
    this.y = wrap(this.y + this.vy * dt, H);
    this.ttl -= dt;
    if (this.ttl <= 0) this.dead = true;
  }

  /** `fontFamily` es la pila de fuentes con la que se rotula "3x". */
  draw(
    ctx: CanvasRenderingContext2D,
    colors: Palette,
    glows: GlowCache,
    fontFamily: string,
  ) {
    if (this.ttl < 2 && Math.floor(this.ttl * 8) % 2 === 0) return;
    const pulse = 0.85 + Math.sin(performance.now() / 150) * 0.15;
    // El latido se redondea a cuartos de px: un sprite por tamaño
    const r = Math.round(this.radius * pulse * 4) / 4;
    const box = this.radius + 1; // medio lado al máximo, con el trazo
    const color = colors.powerUp;
    const blur = 8 * colors.glow;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(Math.PI / 4);
    glows.draw(
      ctx,
      {
        key: `powerup:${r}:${color}`,
        w: box * 2,
        h: box * 2,
        color,
        blur,
        glowOnly: true,
      },
      -box,
      -box,
      (g) => {
        g.strokeStyle = color;
        g.lineWidth = 2;
        g.strokeRect(box - r, box - r, r * 2, r * 2);
      },
    );
    ctx.restore();
    drawGlowText(
      glows,
      ctx,
      {
        value: "3x",
        size: 8,
        fontFamily,
        color: colors.powerUpText,
        glowColor: color,
        blur,
        align: "center",
        baseline: "middle",
        glowOnly: true,
      },
      this.x,
      this.y,
    );
  }
}

// ── Ship ──────────────────────────────────────────────────────────────────────
export class Ship {
  x = W / 2;
  y = H / 2;
  angle = -Math.PI / 2;
  vx = 0;
  vy = 0;
  radius = 12;
  thrusting = false;
  invincible = 3;
  shootCooldown = 0;
  tripleShot = 0;
  dead = false;

  constructor() {
    this.reset();
  }

  reset() {
    this.x = W / 2;
    this.y = H / 2;
    this.angle = -Math.PI / 2;
    this.vx = 0;
    this.vy = 0;
    this.radius = 12;
    this.thrusting = false;
    this.invincible = 3;
    this.shootCooldown = 0;
    this.dead = false;
  }

  update(dt: number, input: InputState) {
    if (this.dead) return;
    if (this.invincible > 0) this.invincible -= dt;
    if (this.shootCooldown > 0) this.shootCooldown -= dt;
    if (this.tripleShot > 0) this.tripleShot -= dt;

    const ROT = 3.5; // rad/s
    const THRUST = 260; // px/s²
    const DRAG = 0.987;

    if (input.keys.ArrowLeft) this.angle -= ROT * dt;
    if (input.keys.ArrowRight) this.angle += ROT * dt;

    this.thrusting = !!input.keys.ArrowUp;
    if (this.thrusting) {
      this.vx += Math.cos(this.angle) * THRUST * dt;
      this.vy += Math.sin(this.angle) * THRUST * dt;
    }

    this.vx *= DRAG;
    this.vy *= DRAG;
    this.x = wrap(this.x + this.vx * dt, W);
    this.y = wrap(this.y + this.vy * dt, H);
  }

  tryShoot(): Bullet[] {
    if (this.shootCooldown > 0 || this.dead) return [];
    this.shootCooldown = 0.2;
    const NOSE = 21;
    const ox = this.x + Math.cos(this.angle) * NOSE;
    const oy = this.y + Math.sin(this.angle) * NOSE;
    if (this.tripleShot > 0) {
      return [
        new Bullet(ox, oy, this.angle - TRIPLE_SPREAD),
        new Bullet(ox, oy, this.angle),
        new Bullet(ox, oy, this.angle + TRIPLE_SPREAD),
      ];
    }
    return [new Bullet(ox, oy, this.angle)];
  }

  /** `blink: false` dibuja la nave fija (pantalla de inicio, sin tiempo corriendo). */
  draw(
    ctx: CanvasRenderingContext2D,
    colors: Palette,
    glows: GlowCache,
    blink = true,
  ) {
    if (this.dead) return;
    // Parpadeo durante invencibilidad de reaparición
    if (
      blink &&
      this.invincible > 0 &&
      Math.floor(this.invincible * 8) % 2 === 0
    )
      return;

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);
    const blur = 8 * colors.glow;
    const { ship, thrust } = colors;

    // Silueta clásica: triángulo con muesca trasera
    glows.draw(
      ctx,
      { key: `ship:${ship}`, w: 36, h: 22, color: ship, blur, glowOnly: true },
      -14,
      -11,
      (g) => {
        g.translate(14, 11);
        g.strokeStyle = ship;
        g.lineWidth = 1.5;
        g.lineJoin = "round";
        g.beginPath();
        g.moveTo(20, 0); // nariz
        g.lineTo(-12, -9); // ala izquierda
        g.lineTo(-7, 0); // muesca trasera
        g.lineTo(-12, 9); // ala derecha
        g.closePath();
        g.stroke();
      },
    );

    // Llama del propulsor, de largo aleatorio en px enteros: un sprite por largo
    if (this.thrusting && Math.random() > 0.35) {
      const length = Math.round(rand(6, 14));
      glows.draw(
        ctx,
        {
          key: `thrust:${length}:${thrust}`,
          w: 18,
          h: 12,
          color: thrust,
          blur,
          glowOnly: true,
        },
        -24,
        -6,
        (g) => {
          g.translate(24, 6);
          g.strokeStyle = thrust;
          g.lineWidth = 1.5;
          g.lineJoin = "round";
          g.beginPath();
          g.moveTo(-8, -4);
          g.lineTo(-8 - length, 0);
          g.lineTo(-8, 4);
          g.stroke();
        },
      );
    }

    ctx.restore();
  }
}

// ── Partículas (explosión) ────────────────────────────────────────────────────
export class Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  ttl: number;
  dead = false;

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
    const angle = rand(0, Math.PI * 2);
    const speed = rand(30, 130);
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.life = rand(0.4, 1.1);
    this.ttl = this.life;
  }

  update(dt: number) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.ttl -= dt;
    if (this.ttl <= 0) this.dead = true;
  }

  draw(ctx: CanvasRenderingContext2D, colors: Palette) {
    const alpha = this.ttl / this.life;
    ctx.save();
    ctx.globalAlpha = Number(alpha.toFixed(2));
    ctx.strokeStyle = colors.particle;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(this.x, this.y);
    ctx.lineTo(this.x - this.vx * 0.05, this.y - this.vy * 0.05);
    ctx.stroke();
    ctx.restore();
  }
}
