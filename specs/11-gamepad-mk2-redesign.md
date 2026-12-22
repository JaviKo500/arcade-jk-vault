# SPEC 11 — Rediseño visual del mando táctil (Gamepad MK-II)

> **Estado:** Implemented · **Depende de:** SPEC 10 (`10-touch-controls-mobile.md` — componente `TouchControls`, contrato `TouchLayout`, layout del player en táctil) · **Fecha:** 2026-12-21
> **Objetivo:** Dar al mando virtual táctil el aspecto del Gamepad MK-II de `references/gamepad-assets/gamepad.html` (carcasa en vertical, cruceta de teclas separadas con gema central, A magenta y B cian sin rótulos) sin cambiar su comportamiento ni el contrato táctil.

## Scope

**Incluye:**

- **Rediseño visual de `components/touch-controls.tsx`** tomando como referencia `references/gamepad-assets/gamepad.html` y `gamepad-neon.png`, hecho con `/frontend-design`:
  - **Carcasa** alrededor de cruceta y A/B, solo en vertical: fondo en degradado oscuro, borde cian tenue, segundo borde interior, trama de puntos y resplandor cian inferior.
  - **Cruceta** de 4 teclas separadas con relieve 3D y flecha SVG, en lugar de la cruz unida con chevrons CSS.
  - **Centro de la cruceta** con gema cian en rombo y pulso continuo. Sustituye al punto que se desplazaba hacia la dirección pulsada.
  - **A y B** esféricos, alineados a la misma altura, `B` a la izquierda en cian y `A` a la derecha en magenta, con anillo discontinuo al pulsar.
  - **Estado pulsado** (`.on`) como en la referencia: la tecla se hunde y se ilumina en cian, y A/B se hunden y aumentan el resplandor.
  - **Estado apagado** (`.off`) adaptado al estilo nuevo: tecla o botón sin brillo, atenuado y sin reacción al pulsar. La referencia no lo define.
- **Sin rótulos visibles** bajo A/B. `TouchBinding.label` se conserva en el contrato y se sigue usando en el `aria-label` del botón ("A: FUEGO").
- **Tamaños de la referencia** en vertical: cruceta de 156 px con teclas de 50 px y A/B de 74 px. Por debajo de 620 px de ancho: cruceta de 144 px con teclas de 46 px y A/B de 64 px.
- **Horizontal:** cruceta a la izquierda del canvas y A/B a la derecha, como en la SPEC 10, con el estilo nuevo de teclas y botones pero sin carcasa. Los tamaños se ajustan lo necesario para que el canvas no pierda altura.
- **Movimiento reducido:** con `prefers-reduced-motion: reduce` la gema queda fija y no hay transiciones.
- **Reglas CSS** bajo el prefijo `.tc-*` existente en `app/globals.css`. Se reescriben las reglas actuales y no se renombra el prefijo.
- **Corrección en la SPEC 10:** las menciones a "SPEC 11" como responsive del resto del sitio pasan a "una spec futura".

**Fuera de alcance (para futuros specs):**

- Cambios de comportamiento del mando: teclas sintéticas, repetición de la cruceta, multitáctil, `disabled` y suelta de teclas quedan como en la SPEC 10.
- Cambios en `lib/games/types.ts`, en `lib/games/registry.ts` o en los motores.
- Mando visible en escritorio, o botones que se iluminan con el teclado físico como en la página de referencia.
- Pista de controles en el canvas ("A CAER · B ROTAR") para compensar la falta de rótulos.
- Carcasa en horizontal, sea única o en dos mitades.
- Copiar la página de referencia tal cual: su fondo `.page`, sus fuentes de Google Fonts y su script no se usan.
- Cambios en el HUD, el canvas o el resto del layout del player.
- Responsive del resto del sitio.
- Tests automatizados.

## Data model

Esta spec no introduce estructuras de datos nuevas ni guarda nada. `TouchButton`, `TouchBinding`, `TouchLayout` y `GameEngine.touch` (SPEC 10) quedan intactos, igual que las props de `TouchControls` (`layout`, `disabled`).

Lo que cambia es el marcado del componente y sus variables CSS.

### Marcado de `components/touch-controls.tsx`

| Elemento                 | Antes (SPEC 10)                            | Después                                                     |
| ------------------------ | ------------------------------------------ | ----------------------------------------------------------- |
| `.touch-controls`        | Franja con borde y dos degradados          | Carcasa MK-II (en horizontal sigue con `display: contents`) |
| `.tc-arm`                | Brazo de la cruz unida                     | Tecla independiente con relieve                             |
| Flecha                   | `<span class="tc-chevron">` con bordes CSS | `<svg class="tc-arrow">` de 24×24 con `fill="currentColor"` |
| `.tc-hub`                | Celda con LED `::after` que se desplaza    | Celda con `<span class="tc-gem">` en rombo y pulso          |
| `data-lit` en `.tc-dpad` | Dirección pulsada, para mover el LED       | Se elimina, junto con la constante `lit`                    |
| `.tc-push`               | Disco plano con aro interior `::before`    | Esfera con `<span class="tc-ring">` discontinuo             |
| `.tc-cap`                | Letra del color del botón                  | Letra blanca con resplandor del color del botón             |
| `.tc-cell`, `.tc-label`  | Envoltorio y rótulo bajo A/B               | Se eliminan: los `.tc-push` cuelgan directos de `.tc-face`  |

El `aria-label` de A/B no cambia: `"A: FUEGO"` si el binding tiene `label`, `"A"` si no.

### Variables CSS en `.touch-controls` (`app/globals.css`)

| Variable    | ≥ 620 px | < 620 px | < 380 px | Uso                             |
| ----------- | -------- | -------- | -------- | ------------------------------- |
| `--tc-key`  | 50px     | 46px     | 40px     | Lado de cada tecla y del centro |
| `--tc-gap`  | 3px      | 3px      | 3px      | Separación entre teclas         |
| `--tc-push` | 74px     | 64px     | 56px     | Diámetro de A/B                 |

- La cruceta mide `3 × --tc-key + 2 × --tc-gap`: 156 px, 144 px y 126 px.
- `--tc-key` sustituye a `--tc-arm`.
- La columna "< 380 px" no viene de la referencia. Se añade porque en un móvil de 360 px de ancho la cruceta de 144 px y dos botones de 64 px no caben dentro de la carcasa. Sus valores son de partida y se ajustan con Playwright en 360×800.

### Colores

- Teclas y gema: `var(--cyan)`.
- `A`: `var(--magenta)`. `B`: `var(--cyan)`. Deja de usarse `var(--yellow)` en el mando.
- Se usan los tokens ya definidos en `app/globals.css`. No se copian los `:root` de la referencia.
- La letra de A/B usa Press Start 2P, que ya carga el layout con `next/font`.

## Implementation plan

Antes de empezar se carga `/frontend-design` y se abre `references/gamepad-assets/gamepad.html` como referencia visual. Cada paso deja el mando jugable en vertical y en horizontal.

1. **Corrección en la SPEC 10.** En `specs/10-touch-controls-mobile.md`, las menciones a "SPEC 11" como responsive del resto del sitio pasan a "una spec futura". No toca código.
2. **Quitar los rótulos.** En `components/touch-controls.tsx` se eliminan los envoltorios `.tc-cell` y el `<span class="tc-label">`, y los `.tc-push` pasan a ser hijos directos de `.tc-face`. El `aria-label` no cambia. En `app/globals.css` se borran `.tc-cell`, `.tc-cell-b` y `.tc-label`, y `.tc-face` alinea A/B a la misma altura. Prueba manual: A y B alineados, sin texto debajo, y `B` sigue rotando en `caida`.
3. **Cruceta de teclas separadas.** El `<span class="tc-chevron">` se sustituye por un `<svg class="tc-arrow">` con el path de la referencia para cada dirección. En CSS, `--tc-arm` pasa a `--tc-key` y se añade `--tc-gap`. `.tc-arm` toma el relieve de `.dp` de la referencia, con sus cuatro esquinas redondeadas, y su estado `.on` (hundida, borde y resplandor cian). Se borran las reglas `.tc-chevron`. Prueba manual: mantener ← en `caida` sigue repitiendo el movimiento.
4. **Centro con gema.** `.tc-hub` recibe un `<span class="tc-gem">` y el estilo de `.dp-hub` y `.dp-hub-gem`, con la animación de pulso. Se eliminan `data-lit`, la constante `lit` y las reglas `.tc-dpad[data-lit…]` y `.tc-hub::after`.
5. **A/B esféricos.** `.tc-push` toma el estilo de `.ab` de la referencia: degradado radial, sombra inferior, letra blanca con resplandor y estado `.on`. Se añade `<span class="tc-ring">`, visible solo con `.on`. `.tc-push.tc-b` pasa de `var(--yellow)` a `var(--cyan)`. Se borra `.tc-push::before`.
6. **Estado apagado.** `.tc-arm.off` y `.tc-push.off` se redefinen sobre el estilo nuevo: sin resplandor, sin relieve, color `var(--ink-faint)` y sin reacción visual al pulsar. Prueba manual: en `bloque-buster` ↑, ↓ y `B` se ven apagados y distintos de los activos.
7. **Carcasa en vertical.** `.touch-controls` toma el estilo de `.gp`: degradado, borde, radio, sombras y los dos pseudo-elementos (borde interior y trama de puntos). Se mantienen `margin-top: 26px` y `.disabled` con `opacity: 0.35`. Prueba manual en 412×915: la carcasa queda bajo el canvas sin scroll horizontal.
8. **Tamaños por ancho.** Las variables `--tc-key`, `--tc-gap` y `--tc-push` toman los valores de la tabla del modelo de datos con `@media (max-width: 619px)` y `@media (max-width: 379px)`, este último sustituyendo al bloque actual. Los valores de "< 380 px" se ajustan con Playwright en 360×800 hasta que el mando quepa en la carcasa.
9. **Horizontal.** Se comprueba que `display: contents` sigue ocultando la carcasa y sus pseudo-elementos. Se recalcula la reserva del canvas (`calc(100cqw - 340px)`) con el ancho real del mando nuevo. Se parte de los tamaños de vertical: solo si en 915×412 la cruceta no cabe en la altura disponible, se reducen `--tc-key` y `--tc-push` dentro de `@media (orientation: landscape)`. Prueba manual: los 4 juegos en 915×412 sin scroll vertical.
10. **Movimiento reducido.** El bloque `@media (prefers-reduced-motion: reduce)` pasa a cubrir `.tc-arm`, `.tc-push`, `.tc-ring` y `.tc-gem`: sin transiciones y con la gema fija.
11. **Verificación y cierre.**
    - Capturas de Playwright en `.playwright-screenshots/spec-11/`: vertical 412×915 y 360×800, y horizontal 915×412, con un botón pulsado y con botones apagados.
    - Comparación visual de la captura vertical con `references/gamepad-assets/gamepad-neon.png`.
    - `npm run lint` y `npm run build`.
    - `.claude/skills/add-game/platform-contract.md`: si describe los rótulos como visibles bajo A/B, se corrige a "solo en el `aria-label`".
    - La spec pasa a `Implemented`.

## Acceptance criteria

**Aspecto**

- [ ] En vertical (412×915), cruceta y A/B están dentro de una carcasa con borde cian tenue, borde interior, trama de puntos y resplandor inferior.
- [ ] La cruceta son 4 teclas separadas entre sí, cada una con sus cuatro esquinas redondeadas y una flecha SVG.
- [ ] El centro de la cruceta muestra una gema cian en rombo que pulsa de forma continua.
- [ ] `A` es magenta y está a la derecha. `B` es cian y está a la izquierda. Los dos están alineados a la misma altura.
- [ ] No hay ningún texto visible bajo A/B en ninguno de los 4 juegos.
- [ ] En `app/globals.css` no queda ninguna regla `.tc-label`, `.tc-cell`, `.tc-chevron` ni `[data-lit]`, y el mando no usa `var(--yellow)`.

**Estados**

- [ ] Al pulsar una tecla de la cruceta, se hunde y se ilumina en cian. Al soltarla, vuelve a su estado normal.
- [ ] Al pulsar `A` o `B`, el botón se hunde, aumenta su resplandor y aparece el anillo discontinuo. Al soltarlo, el anillo desaparece.
- [ ] En `bloque-buster`, ↑, ↓ y `B` se ven apagados (sin resplandor, atenuados) y no cambian de aspecto al pulsarlos.
- [ ] Con el modal "FIN DEL JUEGO" abierto, el mando se ve atenuado y ningún botón reacciona.
- [ ] Con `prefers-reduced-motion: reduce`, la gema no pulsa y los botones cambian de estado sin transición.

**Layout**

- [ ] En 412×915 la carcasa queda bajo el canvas, con unos 26 px de separación, sin scroll horizontal.
- [ ] En 360×800 la cruceta y A/B caben dentro de la carcasa sin solaparse ni desbordarla, y sin scroll horizontal.
- [ ] En horizontal (915×412) no se ve ninguna carcasa: la cruceta queda a la izquierda del canvas y A/B a la derecha, con el estilo nuevo.
- [ ] En 915×412 los 4 juegos se juegan sin scroll vertical y el canvas no queda tapado por el mando.
- [ ] En vertical con 412 px de ancho, la cruceta mide 144 px de lado y A/B 64 px de diámetro.

**Comportamiento sin cambios**

- [ ] Cada botón produce en cada juego la misma acción que en la tabla de la SPEC 10. Por ejemplo, `B` rota en `caida` y `A` dispara en `asteroids`.
- [ ] Mantener pulsada ← en `caida` mueve la pieza varias columnas seguidas.
- [ ] Arrastrar el dedo fuera de un botón pulsado suelta la tecla.
- [ ] El `aria-label` de `A` en `asteroids` es `"A: FUEGO"`, y el de `B` es `"B"`.
- [ ] En escritorio (`pointer: fine`) el player no muestra el mando y se ve igual que antes de esta spec.
- [ ] `git diff` no muestra cambios en `lib/games/` ni en `components/game-player.tsx`.

**Calidad y cierre**

- [ ] `npm run lint` y `npm run build` terminan sin errores.
- [ ] Hay capturas en `.playwright-screenshots/spec-11/` para 412×915, 360×800 y 915×412.
- [ ] `specs/10-touch-controls-mobile.md` ya no menciona "SPEC 11".
- [ ] `.claude/skills/add-game/platform-contract.md` no describe los rótulos de A/B como texto visible.

## Decisions

- **Sí:** rediseño solo visual. La lógica del mando (teclas sintéticas, repetición, multitáctil, suelta de teclas) ya está probada en la SPEC 10 y la referencia no aporta nada mejor.
- **No:** usar el script de `gamepad.html`. Solo añade y quita la clase `.on`, y captura el puntero con `setPointerCapture`, que rompería la suelta al arrastrar el dedo fuera del botón.
- **Sí:** carcasa solo en vertical. En horizontal la cruceta y A/B van a los lados del canvas y un panel único no cabe.
- **No:** dos mini-carcasas en horizontal. Restan ancho al canvas, que en horizontal ya está limitado por la altura.
- **No:** quitar la carcasa en las dos orientaciones. Es el rasgo más reconocible de la referencia.
- **Sí:** la carcasa es el propio `.touch-controls`. En horizontal ya tiene `display: contents`, así que desaparece sin añadir marcado.
- **Sí:** quitar los rótulos visibles bajo A/B, para ser fiel a la referencia.
- **No:** mantenerlos restilizados dentro de la carcasa. Se valoró porque la acción de A/B cambia según el juego, y se descartó por fidelidad visual.
- **Sí:** aceptar que la acción de `B` se descubre pulsando. El estado apagado ya indica cuándo un botón no hace nada.
- **No:** pista de controles en el canvas ("A CAER · B ROTAR"). Toca los 4 motores y va en otra spec si hace falta.
- **Sí:** conservar `TouchBinding.label` y usarlo solo en el `aria-label`. No cambia el contrato ni el registro, y el lector de pantalla sigue anunciando la acción.
- **No:** eliminar `label` del tipo, del registro y de `platform-contract.md`. Rompería el contrato de la SPEC 10 a cambio de nada visible.
- **Sí:** mantener el estado apagado (`.off`) adaptado al estilo nuevo. La SPEC 10 decidió que el mando tiene la misma forma en todos los juegos, y la referencia no cubre este caso.
- **Sí:** `B` en cian y alineado con `A`, como en la referencia.
- **No:** `B` en amarillo y desplazado 30 px hacia abajo, como en la SPEC 10.
- **Sí:** gema central con pulso continuo.
- **No:** conservar el LED que se desplazaba hacia la dirección pulsada. La tecla ya se ilumina al pulsarla, así que la información era redundante.
- **Sí:** tamaños de la referencia (156/74 px, y 144/64 px por debajo de 620 px).
- **Sí:** un tercer tamaño por debajo de 380 px, que la referencia no tiene. En 360 px de ancho el mando de 144/64 px no cabe en la carcasa.
- **Sí:** en horizontal se parte de los tamaños de vertical y solo se reducen si no caben en 915×412. Evita fijar un número antes de medirlo.
- **Sí:** mantener el prefijo `.tc-*`. El componente y las reglas de horizontal ya lo usan, y renombrar no aporta nada.
- **No:** renombrar a `.gp-*`, `.dp` y `.ab`. Son nombres cortos y genéricos que pueden chocar con otras clases de `globals.css`.
- **Sí:** tokens de color de `app/globals.css` y Press Start 2P de `next/font`.
- **No:** copiar los `:root` de la referencia ni cargar Google Fonts. Duplicaría tokens y añadiría una petición externa.
- **Sí:** gema fija y sin transiciones con `prefers-reduced-motion: reduce`. El mando actual ya respeta esa preferencia y la gema es la única animación en bucle.
- **No:** mando visible en escritorio ni botones que se iluminan con el teclado físico. Cambia el layout de escritorio y va en su propia spec.
- **Sí:** capturas en `.playwright-screenshots/spec-11/`, separadas de las de la SPEC 10, que están en la raíz de esa carpeta.
- **Sí:** esta spec toma el número 11. La SPEC 10 lo reservaba para el responsive del resto del sitio, pero ese archivo no existe; la mención se corrige a "una spec futura".

## Risks

| Riesgo                                                                                                    | Mitigación                                                                                                                                                   |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| En móviles de 360 px de ancho, cruceta y A/B no caben dentro de la carcasa                                | Tercer tamaño por debajo de 380 px, ajustado con Playwright en 360×800. Hay un criterio de aceptación para ese ancho.                                        |
| En horizontal el mando nuevo es más ancho y el canvas pierde tamaño o queda tapado                        | Se recalcula la reserva `calc(100cqw - 340px)` con el ancho real. Si no cabe en 915×412, se reducen `--tc-key` y `--tc-push` solo en horizontal.             |
| Los pseudo-elementos de la carcasa (`::before`, `::after`) siguen pintándose en horizontal                | Con `display: contents` el elemento no genera caja ni pseudo-elementos. Se comprueba en la captura de 915×412.                                               |
| La trama de puntos o el borde interior de la carcasa interceptan los toques                               | Los dos pseudo-elementos llevan `pointer-events: none`, y cruceta y A/B van por encima con `position: relative` y `z-index`.                                 |
| El hundimiento de la tecla (`translateY`) saca el dedo del botón y suelta la tecla en el borde            | La suelta compara con `getBoundingClientRect()`, que incluye el desplazamiento. El hundimiento es de 3–4 px. Se prueba pulsando en el borde inferior.        |
| Sin rótulos, un jugador nuevo no sabe que `B` rota en `caida`                                             | Riesgo aceptado. `B` apagado indica cuándo no hace nada, y la pista en el canvas queda anotada como spec futura.                                             |
| El botón apagado se confunde con uno activo, porque las teclas normales ya son oscuras en el estilo nuevo | El estado `.off` quita relieve y sombra y baja el color a `var(--ink-faint)`. Hay un criterio de aceptación que exige que se distingan en `bloque-buster`.   |
| Sombras, `filter: drop-shadow` y animación en bucle penalizan el rendimiento en móviles modestos          | La gema solo anima `opacity` y `transform`. El `drop-shadow` se aplica solo a la flecha de la tecla pulsada. Se prueba jugando `asteroids` en un móvil real. |

## What is **not** in this spec

- Cambios de comportamiento del mando, del contrato táctil, del registro o de los motores.
- Mando en escritorio y botones que reaccionan al teclado físico.
- Pista de controles en el canvas.
- Carcasa en horizontal.
- Cambios en el HUD, el canvas o el resto del player.
- Responsive del resto del sitio.
- Tests automatizados.

Cada uno de estos puntos, si llega, va en su propia spec.
