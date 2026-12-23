# SPEC 12 — Rendimiento de los juegos

> **Estado:** Implemented · **Depende de:** SPEC 05, SPEC 07, SPEC 08, SPEC 09, SPEC 10, `game-jam/frogger/01-frogger-core.md` · **Fecha:** 2026-12-22
> **Objetivo:** Conseguir que los 5 juegos con motor mantengan 60 FPS estables en escritorio y móvil con la CPU ralentizada 4×, reduciendo el coste de sombras, efectos de página y actualizaciones del HUD sin cambiar el aspecto de los juegos.

## Scope

**Incluye:**

- **Brillos precalculados en los 5 motores** (`asteroids`, `bloque-buster`, `caida`, `serpentina`, `ranaria`): el resplandor se dibuja una vez en un canvas auxiliar y se reutiliza con `drawImage`, en lugar de recalcular `shadowBlur` en cada frame.
- **Módulo compartido para esos brillos** en `lib/games/`, usado por los 5 motores.
- **Regeneración al cambiar de skin:** los brillos guardados corresponden siempre a la paleta activa y se liberan en `destroy()`.
- **Rejilla del fondo detenida en el player:** `.av-bg::before` no se anima en `/games/[id]/play`. Se sigue viendo, quieta. En el resto del sitio no cambia.
- **Scanlines del CRT sin `mix-blend-mode`:** se quita `multiply` de `.crt-screen::after`. Sus franjas son negras, así que el resultado visual es el mismo.
- **HUD aislado en `components/game-player.tsx`:** un cambio de puntuación, vidas o nivel solo vuelve a renderizar el HUD, no el canvas, el selector de skins ni el mando táctil.
- **Mediciones antes y después** de los 5 juegos con las 3 skins, en escritorio y móvil emulado, anotadas en la propia spec.
- **`platform-contract.md` actualizado** (`.claude/skills/add-game/`): los juegos nuevos usan el módulo de brillos y no aplican `shadowBlur` en cada frame.

**Fuera de alcance (para futuros specs):**

- Cambios en reglas, velocidades, controles o puntuación de los juegos.
- Cambios en el contrato `GameFactory` / `GameInstance` / `GameCallbacks`.
- Reducir o rediseñar los brillos, las paletas o las skins.
- Alcanzar la frecuencia de monitores de más de 60 Hz.
- Cambiar la resolución interna del canvas (800×600) o migrar a WebGL u `OffscreenCanvas` en un worker.
- Optimizar otras páginas (home, catálogo, leaderboard).
- Opción de "modo rendimiento" para el jugador.
- Reducir el coste propio de React y Next en `npm run dev`.
- Tests de rendimiento automatizados o en CI.

## Data model

No hay cambios en Supabase, en `localStorage` ni en `lib/games/types.ts`. Solo aparecen estructuras en memoria.

### Caché de brillos: `lib/games/glow-cache.ts` (nuevo)

```ts
/** Tamaño del dibujo sin contar el margen del resplandor, en px del canvas. */
export type GlowSpriteSpec = {
  key: string; // p. ej. "block:cyan", "frog:#00ff88"
  w: number;
  h: number;
  color: string; // color del resplandor
  blur: number; // px, ya multiplicado por `palette.glow`
};

export type GlowCache = {
  /** Dibuja el sprite con su esquina en (x, y). Si no existe, lo crea con `paint`. */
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

export function createGlowCache(): GlowCache;
```

Convenciones:

- Cada instancia de motor crea su propia caché. No hay estado global.
- `paint` dibuja la figura con origen en (0, 0). La caché aplica la sombra y añade el margen necesario para que el resplandor no se corte.
- La clave identifica todo lo que cambia el dibujo: figura, color, tamaño y fase. La posición y la rotación no forman parte de ella, porque se aplican al dibujar.
- Al superar `MAX_GLOW_SPRITES` se descarta el sprite que lleva más tiempo sin usarse.
- Con `blur` 0 (skin `retro`) se pinta directamente, sin crear sprite.

Ampliaciones hechas al implementar (pasos 7 y 10):

- `drawGlowText(glows, ctx, text, x, y)`: textos con brillo compartidos por los 5 motores. Solo guarda el sprite con la fuente ya cargada.
- `glowColor` en los textos: resplandor de distinto color que las letras (`asteroids`).
- `glowOnly`: el sprite guarda solo el resplandor y la figura se pinta en vivo encima. Lo usa `asteroids`, porque sus líneas finas giradas como imagen salían borrosas.

### Figuras que no son fijas

| Figura                          | Tratamiento                                                                 |
| ------------------------------- | --------------------------------------------------------------------------- |
| Asteroides (polígono aleatorio) | Un sprite por asteroide, girado al dibujar                                  |
| Explosiones de `bloque-buster`  | Un sprite por color y fase (4 fases)                                        |
| Patas de la rana en el salto    | Estiramiento redondeado a 4 pasos, un sprite por paso                       |
| Barra de tiempo de `ranaria`    | Un sprite por color, dibujado en 3 trozos: extremos fijos y centro estirado |
| Latido del power-up             | Tamaño redondeado a cuartos de px, un sprite por tamaño                     |
| Llama del propulsor             | Largo redondeado a px enteros, un sprite por largo                          |
| Textos con brillo               | Un sprite por texto, tamaño y color                                         |

### Componentes del player

| Componente      | Archivo                                | Se vuelve a renderizar cuando cambia                        |
| --------------- | -------------------------------------- | ----------------------------------------------------------- |
| `PlayerHud`     | `components/player-hud.tsx` (nuevo)    | Nombre, puntuación, vidas, nivel, pausa o pantalla completa |
| `SkinPicker`    | `components/skin-picker.tsx` (nuevo)   | Skin                                                        |
| `GameCanvas`    | `components/game-canvas.tsx` (memo)    | Motor o modo táctil                                         |
| `TouchControls` | `components/touch-controls.tsx` (memo) | Mapeo del mando o fin de partida                            |

El estado (`score`, `lives`, `engineLevel`…) sigue en `GamePlayer`, porque el modal y el guardado también lo usan. Los componentes se aíslan con `memo` y callbacks estables.

## Implementation plan

Cada paso deja los 5 juegos jugables y se puede commitear por separado.

1. **Medición inicial.** Con `npm run build` y `npm run start -- -p 3001`, se miden con Playwright los 5 juegos × 3 skins × escritorio (1440×900) y móvil emulado (412×915, táctil), con la CPU ralentizada 4×. Cada muestra dura al menos 10 s en partida, sin contar la aparición del modal de fin. Se anotan los FPS medios, el percentil 95, el frame más lento y el % de frames de más de 17 ms. Se repite en dev solo con la skin clásica. Los resultados van a la sección "Mediciones" de esta spec, y se guardan capturas de referencia en `.playwright-screenshots/spec-12/antes/`.
2. **Efectos de la página.** En `app/globals.css`, la animación de `.av-bg::before` se detiene cuando la página contiene `.av-player`, y se quita `mix-blend-mode: multiply` de `.crt-screen::after`. Prueba manual: la rejilla está quieta en `/games/ranaria/play` y se mueve en `/games`.
3. **Extraer `PlayerHud` y `SkinPicker`.** Se mueve su marcado desde `components/game-player.tsx` a sus archivos, sin cambiar clases ni textos. Prueba manual: HUD, pausa, FIN, SALIR, pantalla completa y cambio de skin funcionan igual.
4. **Aislar los renderizados.** Se aplica `memo` a `PlayerHud`, `SkinPicker`, `GameCanvas` y `TouchControls`, con callbacks estables en `GamePlayer`. Se comprueba con React DevTools Profiler que un cambio de puntuación solo renderiza `GamePlayer` y `PlayerHud`.
5. **Comprobar los tirones del HUD.** Se repite en `ranaria` y `bloque-buster` la medición de los frames cercanos a un cambio del HUD. El resultado se anota y se continúa con los brillos aunque no mejoren, porque la medición inicial apunta a que las sombras influyen en esos tirones.
6. **Crear `lib/games/glow-cache.ts`** con la API del modelo de datos, y usarla primero en los bloques vivos de `bloque-buster`, el caso más costoso. Prueba manual: el nivel 1 se ve igual que en la captura de referencia con las 3 skins.
7. **Completar `bloque-buster`:** pala, pelota, explosiones y textos. `setSkin` y `destroy` llaman a `clear()`. Se repite la medición del paso 5 en `bloque-buster`: si los tirones siguen, se busca la causa con una traza de Chrome y se consulta al usuario antes de ampliar el alcance.
8. **Migrar `ranaria`:** coches, rana, nidos ocupados, barra de tiempo y textos.
9. **Migrar `caida`:** raíles del pozo y textos.
10. **Migrar `asteroids`:** asteroides, nave, propulsor, balas, power-ups y textos.
11. **Migrar `serpentina`:** cabeza, fruta de respaldo y textos.
12. **Actualizar `.claude/skills/add-game/platform-contract.md`:** los motores dibujan los brillos con `createGlowCache` y no usan `shadowBlur` en cada frame.
13. **Medición final y cierre.** Se repiten las mediciones y capturas del paso 1 en las mismas condiciones, con las capturas en `.playwright-screenshots/spec-12/despues/`. El usuario hace la prueba en un móvil real. Se completa la sección "Mediciones", se ejecutan `npm run lint` y `npm run build`, y la spec pasa a `Implemented`.

## Acceptance criteria

**Rendimiento** (build de producción; salvo en el móvil real, CPU ralentizada 4× y muestras de al menos 10 s en partida)

- [x] En escritorio (1440×900), los 5 juegos con las 3 skins mantienen una media de 60 FPS o más.
- [x] En móvil emulado (412×915), los 5 juegos con las 3 skins mantienen una media de 60 FPS o más.
- [x] En todas esas combinaciones, al menos el 95 % de los frames dura 16,7 ms o menos.
- [x] En `ranaria` y `bloque-buster`, al menos el 95 % de los frames en los 60 ms posteriores a un cambio de puntuación, vidas o nivel dura 16,7 ms o menos.
- [x] En dev, con la skin clásica, ningún juego tiene peor percentil 95 que en la medición inicial.
- [ ] En un móvil real, con el build de producción abierto desde la red local, el usuario juega 2 minutos a `ranaria` y 2 a `bloque-buster` y confirma que no ve tirones. Se anotan modelo y navegador en "Mediciones". **Pendiente:** el usuario decidió cerrar la spec sin esta prueba.

**Brillos**

- [x] En `lib/games/`, `shadowBlur` solo se asigna dentro de `glow-cache.ts`.
- [x] Durante 10 s de partida en `bloque-buster`, el número de asignaciones de `shadowBlur` no crece con cada frame: solo aumenta al crear sprites nuevos.
- [x] Al cambiar de skin en partida, todos los brillos pasan a la paleta nueva en el siguiente frame, sin reiniciar la partida ni cambiar la puntuación.
- [x] La caché de cada motor nunca supera `MAX_GLOW_SPRITES` sprites.

**Aspecto**

- [x] En las capturas de antes y después de los 5 juegos con las 3 skins, los elementos conservan color, tamaño, posición y resplandor.
- [x] Ningún resplandor aparece cortado en línea recta por el borde de su sprite.
- [x] Las scanlines del CRT se siguen viendo sobre el canvas.
- [x] En `/games/[id]/play` la rejilla del fondo se ve y está quieta.
- [x] En `/`, `/games` y `/leaderboard` la rejilla sigue animada, también al volver desde el player.

**Player**

- [x] En React DevTools Profiler, un cambio de puntuación no vuelve a renderizar `GameCanvas`, `SkinPicker` ni `TouchControls`.
- [ ] Puntuación, vidas y nivel se actualizan en el HUD en los juegos que los muestran. **Nivel sin comprobar:** se vieron cambiar la puntuación y las vidas, pero ninguna prueba subió de nivel.
- [x] PAUSA, REANUDAR, FIN, SALIR, REGRESAR y PANTALLA COMPLETA funcionan igual que antes.
- [x] La skin elegida se conserva al recargar la página.
- [ ] El modal "FIN DEL JUEGO" muestra la puntuación final y la guarda en Supabase. **Pendiente de comprobar el guardado real:** el modal funciona, pero el envío se probó con una respuesta simulada para no crear puntuaciones falsas.
- [x] "JUGAR DE NUEVO" empieza una partida con puntuación 0.

**Calidad y cierre**

- [x] `git diff` no muestra cambios en `lib/games/types.ts` ni en `lib/games/registry.ts`.
- [x] La sección "Mediciones" contiene los datos de antes y después de las 30 combinaciones.
- [x] `platform-contract.md` indica que los brillos se dibujan con `createGlowCache`.
- [x] No aparecen errores nuevos en la consola en ninguno de los 5 juegos.
- [x] `npm run lint` y `npm run build` terminan sin errores.

## Decisions

- **Sí:** una sola spec para los 5 juegos. Las causas medidas (sombras, efectos de página y HUD) son compartidas.
- **No:** limitarla a Frogger. El peor resultado medido es el de `bloque-buster`, con 84 FPS frente a 135 de `ranaria`.
- **Sí:** brillos precalculados como sprites. Conservan el aspecto neón y evitan recalcular el desenfoque en cada frame.
- **No:** reducir o quitar el brillo. Es más simple, pero pierde la estética de la plataforma.
- **No:** optimizar primero la lógica de los motores. Con CPU normal gasta entre 0,2 y 1 ms por frame.
- **Sí:** módulo compartido `lib/games/glow-cache.ts`, con una caché por instancia de motor. Evita repetir el código 5 veces y no deja estado global.
- **Sí:** límite de 128 sprites, descartando el que lleva más tiempo sin usarse. Los asteroides y los textos variables generan sprites nuevos durante la partida.
- **Sí:** redondear a 4 pasos el estiramiento de la rana. El salto dura 120 ms y la diferencia apenas se percibe.
- **Sí:** detener la rejilla del fondo solo en el player. Compite con el juego en cada frame, y en el resto del sitio forma parte del diseño.
- **No:** quitar la rejilla del player. Quieta conserva el aspecto sin el coste de la animación.
- **Sí:** quitar `mix-blend-mode: multiply` de las scanlines del CRT. Con franjas negras, la mezcla normal da el mismo resultado.
- **Sí:** aislar el HUD con `memo` y callbacks estables, con el estado en `GamePlayer`. Es el cambio más pequeño, y el modal y el guardado usan ese mismo estado.
- **No:** almacén de estado aparte para la puntuación. Solo se valorará si el paso 7 muestra que `memo` y los brillos precalculados no bastan.
- **Sí:** medir los tirones tras aislar el HUD, con el punto de control en el paso 7 (ajuste acordado tras la medición inicial). En `bloque-buster` de escritorio la skin `retro`, sin sombras, no tiene tirones junto a los cambios del HUD, y `classic` y `neon` sí.
- **Sí:** objetivo de 60 FPS con la CPU ralentizada 4×. Representa equipos modestos.
- **No:** exigir la frecuencia de monitores de 144 Hz. Es más estricto y no lo necesita ningún juego del catálogo.
- **Sí:** exigir el objetivo en el build de producción y usar dev solo para comparar antes y después. Dev añade un coste de React y Next que los jugadores no sufren.
- **Sí:** prueba manual en un móvil real. La emulación usa la GPU del PC y no representa la de un teléfono.
- **Sí:** guardar las mediciones en esta spec. Quedan junto al objetivo que justifican.
- **No:** tests de rendimiento automatizados. El proyecto no tiene infraestructura de tests, y los FPS varían según la máquina.
- **Sí:** actualizar `platform-contract.md`. Sin ello, los próximos juegos volverían a usar `shadowBlur` en cada frame.

## Risks

| Riesgo                                                                                       | Mitigación                                                                                                                                                      |
| -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `memo` no elimina los tirones del HUD, porque su causa exacta no está aislada                | El paso 5 lo mide y el paso 7 lo repite con los brillos ya migrados en `bloque-buster`. Si no mejoran, se analiza una traza de Chrome y se consulta al usuario. |
| Un callback o una prop inestable anula el `memo` sin que nada falle a la vista               | Se comprueba con React DevTools Profiler, y hay un criterio de aceptación para ello.                                                                            |
| Los brillos no quedan idénticos a los de `shadowBlur` en vivo                                | Capturas de antes y después con las 3 skins. Se empieza por los bloques de `bloque-buster`, para detectarlo antes de migrar el resto.                           |
| El resplandor se corta en el borde del sprite                                                | La caché calcula el margen a partir de `blur`. Se revisa con la skin neón, que tiene el desenfoque mayor.                                                       |
| Las figuras se ven borrosas al dibujar los sprites en posiciones fraccionarias o girados     | Se comparan en movimiento con el original. Si se nota, el sprite guarda solo el resplandor y la figura se dibuja encima en vivo.                                |
| Un sprite conserva los colores de la skin anterior                                           | `setSkin` llama a `clear()`, y la clave incluye el color.                                                                                                       |
| Crear un sprite en mitad de la partida provoca un tirón                                      | Se comprueba en las mediciones. Si ocurre, los sprites de figuras fijas se crean al arrancar y al cambiar de skin.                                              |
| Los sprites ocupan demasiada memoria en móviles                                              | Límite de 128 sprites por motor, y `destroy()` vacía la caché.                                                                                                  |
| La fuente aún no ha cargado al crear un sprite de texto, que queda con la fuente de respaldo | Los textos no se guardan en la caché hasta que la fuente está disponible.                                                                                       |
| Las mediciones varían entre ejecuciones y confunden la comparación                           | Misma máquina y mismas condiciones, y muestras de al menos 10 s. Un resultado dudoso se repite 3 veces y se toma la mediana.                                    |
| El móvil real no llega a 60 FPS aunque la emulación sí                                       | Se anota el resultado, la spec no pasa a `Implemented` y se decide con el usuario cómo seguir.                                                                  |

## Mediciones

### Datos preliminares (2026-12-22)

Tomados al definir la spec, en `npm run dev`, con Chrome 159, pantalla de 144 Hz y GPU integrada AMD Radeon. Son muestras cortas y orientativas: **no sustituyen a la medición inicial del paso 1**.

Pantalla de inicio, 1440×900, skin clásica, CPU normal, muestras de 2 s:

| Juego           | FPS actual | FPS sin sombras | FPS sin sombras, rejilla animada ni mezclas | Sombras por frame |
| --------------- | ---------- | --------------- | ------------------------------------------- | ----------------- |
| `bloque-buster` | 84         | 142             | 144                                         | 64                |
| `ranaria`       | 135        | 144             | 144                                         | 12                |
| `caida`         | 141        | 144             | 144                                         | 7                 |
| `asteroids`     | 143        | 144             | 144                                         | 0 (sin partida)   |
| `serpentina`    | 144        | 144             | 144                                         | 0 (sin partida)   |

En partida, CPU ralentizada 4×, muestras de unos 5 s. "Junto al HUD" son los frames hasta 60 ms después de un cambio de puntuación, vidas o nivel. En `ranaria` incluyen la aparición del modal de fin:

| Caso                              | Frames > 17 ms junto al HUD | Frames > 17 ms en el resto | Peor frame junto al HUD |
| --------------------------------- | --------------------------- | -------------------------- | ----------------------- |
| `ranaria`, escritorio, clásica    | 14 %                        | 0 %                        | 42 ms                   |
| `ranaria`, escritorio, neón       | 24 %                        | 1 %                        | 42 ms                   |
| `ranaria`, móvil emulado, clásica | 24 %                        | 8 %                        | 84 ms                   |
| `ranaria`, móvil emulado, neón    | 20 %                        | 0 %                        | 56 ms                   |
| `bloque-buster`, escritorio, neón | 86 % (7 frames)             | 9 %                        | 132 ms                  |

### Medición inicial (paso 1)

Build de producción, CPU ralentizada 4×, pantalla de 144 Hz, 10 s en partida por muestra y una sola ejecución por combinación. No se cuentan los frames entre el fin de una partida y la siguiente. "Junto al HUD" son los frames hasta 60 ms después de un cambio de puntuación, vidas o nivel.

| Juego           | Dispositivo | Skin    | FPS medios | P95 (ms) | Peor (ms) | > 17 ms | ≤ 16,7 ms | ≤ 16,7 ms junto al HUD (frames) | Sombras/frame |
| --------------- | ----------- | ------- | ---------- | -------- | --------- | ------- | --------- | ------------------------------- | ------------- |
| `ranaria`       | escritorio  | clásica | 123        | 14       | 28        | 1 %     | 99 %      | 100 % (77)                      | 11,6          |
| `ranaria`       | escritorio  | neón    | 116        | 14,1     | 34,8      | 2 %     | 98 %      | 94,1 % (68)                     | 11,6          |
| `ranaria`       | escritorio  | retro   | 129        | 14       | 20,9      | 0,2 %   | 99,8 %    | 100 % (81)                      | 0             |
| `bloque-buster` | escritorio  | clásica | 111        | 14       | 69,3      | 1,2 %   | 98,8 %    | 47,4 % (19)                     | 65,8          |
| `bloque-buster` | escritorio  | neón    | 109        | 14       | 62,5      | 1,8 %   | 98,2 %    | 47,6 % (21)                     | 64,6          |
| `bloque-buster` | escritorio  | retro   | 143        | 7,3      | 20,7      | 0,1 %   | 99,9 %    | 100 % (65)                      | 0             |
| `caida`         | escritorio  | clásica | 137        | 13,7     | 14,3      | 0 %     | 100 %     | 100 % (51)                      | 5,5           |
| `caida`         | escritorio  | neón    | 142        | 7,2      | 14,3      | 0 %     | 100 %     | 100 % (62)                      | 5,5           |
| `caida`         | escritorio  | retro   | 143        | 7,2      | 14,4      | 0 %     | 100 %     | 100 % (67)                      | 0             |
| `asteroids`     | escritorio  | clásica | 138        | 7,4      | 20,8      | 0,1 %   | 99,9 %    | 97,7 % (88)                     | 12,2          |
| `asteroids`     | escritorio  | neón    | 128        | 14       | 34,8      | 1,3 %   | 98,7 %    | 91,7 % (84)                     | 11,2          |
| `asteroids`     | escritorio  | retro   | 137        | 7,2      | 55,6      | 0,1 %   | 99,9 %    | 98,8 % (85)                     | 0             |
| `serpentina`    | escritorio  | clásica | 140        | 7,2      | 27,7      | 0,2 %   | 99,8 %    | sin cambios                     | 1             |
| `serpentina`    | escritorio  | neón    | 141        | 7,1      | 20,7      | 0,1 %   | 99,9 %    | sin cambios                     | 1             |
| `serpentina`    | escritorio  | retro   | 142        | 7,1      | 20,7      | 0,1 %   | 99,9 %    | sin cambios                     | 0             |
| `ranaria`       | móvil       | clásica | 125        | 13,9     | 62,6      | 1,5 %   | 98,5 %    | 82,3 % (62)                     | 11,1          |
| `ranaria`       | móvil       | neón    | 129        | 13,9     | 97,1      | 1,1 %   | 98,9 %    | 82,6 % (46)                     | 11,6          |
| `ranaria`       | móvil       | retro   | 141        | 7,1      | 20,8      | 0,1 %   | 99,9 %    | 98,8 % (84)                     | 0             |
| `bloque-buster` | móvil       | clásica | 126        | 13,9     | 97,5      | 1,5 %   | 98,5 %    | 79,5 % (39)                     | 64,7          |
| `bloque-buster` | móvil       | neón    | 135        | 13,5     | 48,6      | 0,6 %   | 99,4 %    | 89,6 % (48)                     | 65,3          |
| `bloque-buster` | móvil       | retro   | 137        | 7,2      | 90,5      | 0,4 %   | 99,6 %    | 96,6 % (59)                     | 0             |
| `caida`         | móvil       | clásica | 143        | 7,1      | 14        | 0 %     | 100 %     | 100 % (66)                      | 5,5           |
| `caida`         | móvil       | neón    | 125        | 14       | 27,8      | 0,9 %   | 99,1 %    | 96,3 % (54)                     | 5,4           |
| `caida`         | móvil       | retro   | 137        | 7,4      | 34,6      | 0,3 %   | 99,7 %    | 95 % (60)                       | 0             |
| `asteroids`     | móvil       | clásica | 144        | 7,1      | 13,9      | 0 %     | 100 %     | 100 % (87)                      | 11,6          |
| `asteroids`     | móvil       | neón    | 144        | 7,1      | 13,9      | 0 %     | 100 %     | 100 % (86)                      | 11            |
| `asteroids`     | móvil       | retro   | 144        | 7,1      | 13,9      | 0 %     | 100 %     | 100 % (75)                      | 0             |
| `serpentina`    | móvil       | clásica | 143        | 7,1      | 14,1      | 0 %     | 100 %     | sin cambios                     | 1             |
| `serpentina`    | móvil       | neón    | 144        | 7,1      | 7,4       | 0 %     | 100 %     | sin cambios                     | 1             |
| `serpentina`    | móvil       | retro   | 144        | 7        | 7,3       | 0 %     | 100 %     | sin cambios                     | 0             |

**Comparación por skin** (FPS medios, escritorio / móvil emulado):

| Juego           | Clásica   | Neón      | Retro     |
| --------------- | --------- | --------- | --------- |
| `ranaria`       | 123 / 125 | 116 / 129 | 129 / 141 |
| `bloque-buster` | 111 / 126 | 109 / 135 | 143 / 137 |
| `caida`         | 137 / 143 | 142 / 125 | 143 / 137 |
| `asteroids`     | 138 / 144 | 128 / 144 | 137 / 144 |
| `serpentina`    | 140 / 143 | 141 / 144 | 142 / 144 |

**En dev**, solo skin clásica, en las mismas condiciones:

| Juego           | Dispositivo | Skin    | FPS medios | P95 (ms) | Peor (ms) | > 17 ms | ≤ 16,7 ms | ≤ 16,7 ms junto al HUD (frames) | Sombras/frame |
| --------------- | ----------- | ------- | ---------- | -------- | --------- | ------- | --------- | ------------------------------- | ------------- |
| `ranaria`       | escritorio  | clásica | 118        | 14,1     | 27,9      | 1,4 %   | 98,6 %    | 90,3 % (72)                     | 11,5          |
| `bloque-buster` | escritorio  | clásica | 111        | 14       | 76,5      | 1,7 %   | 98,3 %    | 51,9 % (27)                     | 66            |
| `caida`         | escritorio  | clásica | 129        | 14       | 41,5      | 0,7 %   | 99,3 %    | 89,7 % (58)                     | 5             |
| `asteroids`     | escritorio  | clásica | 134        | 13,9     | 48,7      | 0,5 %   | 99,5 %    | 90 % (50)                       | 9,9           |
| `serpentina`    | escritorio  | clásica | 133        | 13,9     | 20,8      | 0,1 %   | 99,9 %    | sin cambios                     | 1             |
| `ranaria`       | móvil       | clásica | 136        | 7,1      | 69,4      | 0,5 %   | 99,5 %    | 93,3 % (89)                     | 11,6          |
| `bloque-buster` | móvil       | clásica | 123        | 13,9     | 55,6      | 1,9 %   | 98,1 %    | 83 % (53)                       | 64,5          |
| `caida`         | móvil       | clásica | 142        | 7,1      | 20,9      | 0,4 %   | 99,6 %    | 91,2 % (68)                     | 5,5           |
| `asteroids`     | móvil       | clásica | 139        | 7,1      | 48,6      | 0,4 %   | 99,6 %    | 91,7 % (72)                     | 9,2           |
| `serpentina`    | móvil       | clásica | 139        | 7,3      | 21        | 0,1 %   | 99,9 %    | sin cambios                     | 1             |

### Tirones junto al HUD (paso 5)

Tras los pasos 2 a 4, en las mismas condiciones que la medición inicial. "Después" es la mediana de 3 ejecuciones; "antes" es la única ejecución del paso 1.

| Juego           | Dispositivo | Skin    | FPS medios | ≤ 16,7 ms junto al HUD | Peor de las 3 | Peor frame junto al HUD (ms) |
| --------------- | ----------- | ------- | ---------- | ---------------------- | ------------- | ---------------------------- |
| `ranaria`       | escritorio  | clásica | 123 → 142  | 100 % → 100 %          | 98,8 %        | 14,4 → 14                    |
| `ranaria`       | escritorio  | neón    | 116 → 138  | 94,1 % → 97,4 %        | 96,1 %        | 27,8 → 27,9                  |
| `bloque-buster` | escritorio  | clásica | 111 → 141  | 47,4 % → 99,1 %        | 98 %          | 69,3 → 20,8                  |
| `bloque-buster` | escritorio  | neón    | 109 → 142  | 47,6 % → 100 %         | 98,4 %        | 62,5 → 14                    |
| `ranaria`       | móvil       | clásica | 125 → 144  | 82,3 % → 100 %         | 99 %          | 62,6 → 13,9                  |
| `ranaria`       | móvil       | neón    | 129 → 143  | 82,6 % → 100 %         | 100 %         | 97,1 → 7,4                   |
| `bloque-buster` | móvil       | clásica | 126 → 132  | 79,5 % → 100 %         | 95,2 %        | 97,5 → 14                    |
| `bloque-buster` | móvil       | neón    | 135 → 140  | 89,6 % → 100 %         | 100 %         | 48,6 → 13,9                  |

La mejora corresponde a los pasos 2 a 4 en conjunto: no se midió cada uno por separado.

### `bloque-buster` con brillos precalculados (paso 7)

Mediana de 3 ejecuciones en cada caso: tras el paso 5 → tras el paso 7. Las sombras por frame se redondean a un decimal: solo se calculan al crear cada sprite.

| Dispositivo | Skin    | FPS medios | P95 (ms)   | ≤ 16,7 ms junto al HUD | Peor de las 3 | Sombras/frame |
| ----------- | ------- | ---------- | ---------- | ---------------------- | ------------- | ------------- |
| escritorio  | clásica | 141 → 143  | 7,1 → 7,1  | 99,1 % → 100 %         | 98,4 %        | 57,7 → 0      |
| escritorio  | neón    | 142 → 142  | 7,1 → 7,1  | 100 % → 100 %          | 98,4 %        | 65,6 → 0      |
| móvil       | clásica | 132 → 142  | 13,9 → 7,1 | 100 % → 98,4 %         | 96,9 %        | 65,8 → 0      |
| móvil       | neón    | 140 → 143  | 7,1 → 7,1  | 100 % → 100 %          | 98,5 %        | 65,7 → 0      |

### Medición final (paso 13)

Mismas condiciones que la medición inicial, con una sola ejecución por combinación: inicial → final. Las diferencias pequeñas pueden ser ruido.

| Juego           | Dispositivo | Skin    | FPS medios | P95 (ms)    | Peor (ms)   | ≤ 16,7 ms       | ≤ 16,7 ms junto al HUD (frames) | Sombras/frame |
| --------------- | ----------- | ------- | ---------- | ----------- | ----------- | --------------- | ------------------------------- | ------------- |
| `ranaria`       | escritorio  | clásica | 123 → 140  | 14 → 7,2    | 28 → 21     | 99 % → 99,9 %   | 100 % → 98,7 % (76)             | 11,6 → 0      |
| `ranaria`       | escritorio  | neón    | 116 → 130  | 14,1 → 13,9 | 34,8 → 21,1 | 98 % → 99,3 %   | 94,1 % → 98,9 % (91)            | 11,6 → 0      |
| `ranaria`       | escritorio  | retro   | 129 → 144  | 14 → 7,3    | 20,9 → 14   | 99,8 % → 100 %  | 100 % → 100 % (87)              | 0 → 0         |
| `bloque-buster` | escritorio  | clásica | 111 → 140  | 14 → 7,5    | 69,3 → 27,8 | 98,8 % → 99,7 % | 47,4 % → 98,4 % (61)            | 65,8 → 0      |
| `bloque-buster` | escritorio  | neón    | 109 → 141  | 14 → 7,4    | 62,5 → 21,1 | 98,2 % → 99,6 % | 47,6 % → 96,7 % (61)            | 64,6 → 0      |
| `bloque-buster` | escritorio  | retro   | 143 → 142  | 7,3 → 7,3   | 20,7 → 34,7 | 99,9 % → 99,7 % | 100 % → 98,5 % (66)             | 0 → 0         |
| `caida`         | escritorio  | clásica | 137 → 143  | 13,7 → 7,3  | 14,3 → 14,3 | 100 % → 100 %   | 100 % → 100 % (67)              | 5,5 → 0       |
| `caida`         | escritorio  | neón    | 142 → 127  | 7,2 → 13,9  | 14,3 → 27,8 | 100 % → 99,7 %  | 100 % → 95,7 % (47)             | 5,5 → 0       |
| `caida`         | escritorio  | retro   | 143 → 143  | 7,2 → 7,2   | 14,4 → 21   | 100 % → 99,8 %  | 100 % → 98,5 % (65)             | 0 → 0         |
| `asteroids`     | escritorio  | clásica | 138 → 141  | 7,4 → 7,2   | 20,8 → 20,7 | 99,9 % → 99,8 % | 97,7 % → 100 % (87)             | 12,2 → 0      |
| `asteroids`     | escritorio  | neón    | 128 → 138  | 14 → 7,3    | 34,8 → 21   | 98,7 % → 99,9 % | 91,7 % → 100 % (85)             | 11,2 → 0      |
| `asteroids`     | escritorio  | retro   | 137 → 144  | 7,2 → 7,1   | 55,6 → 14,2 | 99,9 % → 100 %  | 98,8 % → 100 % (63)             | 0 → 0         |
| `serpentina`    | escritorio  | clásica | 140 → 144  | 7,2 → 7     | 27,7 → 14   | 99,8 % → 100 %  | sin cambios                     | 1 → 0         |
| `serpentina`    | escritorio  | neón    | 141 → 144  | 7,1 → 7     | 20,7 → 7,8  | 99,9 % → 100 %  | sin cambios                     | 1 → 0         |
| `serpentina`    | escritorio  | retro   | 142 → 144  | 7,1 → 7     | 20,7 → 7,5  | 99,9 % → 100 %  | sin cambios                     | 0 → 0         |
| `ranaria`       | móvil       | clásica | 125 → 138  | 13,9 → 7,1  | 62,6 → 27,8 | 98,5 % → 99,6 % | 82,3 % → 96,2 % (79)            | 11,1 → 0      |
| `ranaria`       | móvil       | neón    | 129 → 135  | 13,9 → 13,8 | 97,1 → 20,9 | 98,9 % → 99,9 % | 82,6 % → 98,8 % (81)            | 11,6 → 0      |
| `ranaria`       | móvil       | retro   | 141 → 142  | 7,1 → 7,1   | 20,8 → 20,8 | 99,9 % → 99,9 % | 98,8 % → 100 % (85)             | 0 → 0         |
| `bloque-buster` | móvil       | clásica | 126 → 142  | 13,9 → 7,1  | 97,5 → 20,9 | 98,5 % → 99,9 % | 79,5 % → 100 % (64)             | 64,7 → 0      |
| `bloque-buster` | móvil       | neón    | 135 → 135  | 13,5 → 13,8 | 48,6 → 27,7 | 99,4 % → 99,4 % | 89,6 % → 96,6 % (58)            | 65,3 → 0      |
| `bloque-buster` | móvil       | retro   | 137 → 143  | 7,2 → 7,1   | 90,5 → 20,9 | 99,6 % → 99,9 % | 96,6 % → 100 % (66)             | 0 → 0         |
| `caida`         | móvil       | clásica | 143 → 143  | 7,1 → 7,1   | 14 → 14     | 100 % → 100 %   | 100 % → 100 % (64)              | 5,5 → 0       |
| `caida`         | móvil       | neón    | 125 → 144  | 14 → 7,1    | 27,8 → 7,3  | 99,1 % → 100 %  | 96,3 % → 100 % (67)             | 5,4 → 0       |
| `caida`         | móvil       | retro   | 137 → 144  | 7,4 → 7,1   | 34,6 → 7,3  | 99,7 % → 100 %  | 95 % → 100 % (69)               | 0 → 0         |
| `asteroids`     | móvil       | clásica | 144 → 143  | 7,1 → 7,1   | 13,9 → 14,3 | 100 % → 100 %   | 100 % → 100 % (64)              | 11,6 → 0      |
| `asteroids`     | móvil       | neón    | 144 → 144  | 7,1 → 7,1   | 13,9 → 14   | 100 % → 100 %   | 100 % → 100 % (87)              | 11 → 0        |
| `asteroids`     | móvil       | retro   | 144 → 144  | 7,1 → 7,1   | 13,9 → 13,9 | 100 % → 100 %   | 100 % → 100 % (86)              | 0 → 0         |
| `serpentina`    | móvil       | clásica | 143 → 144  | 7,1 → 7,1   | 14,1 → 7,3  | 100 % → 100 %   | sin cambios                     | 1 → 0         |
| `serpentina`    | móvil       | neón    | 144 → 144  | 7,1 → 7,1   | 7,4 → 7,2   | 100 % → 100 %   | sin cambios                     | 1 → 0         |
| `serpentina`    | móvil       | retro   | 144 → 144  | 7 → 7,1     | 7,3 → 14,4  | 100 % → 100 %   | sin cambios                     | 0 → 0         |

**En dev**, solo skin clásica:

| Juego           | Dispositivo | Skin    | FPS medios | P95 (ms)   | Peor (ms)   | ≤ 16,7 ms       | ≤ 16,7 ms junto al HUD (frames) | Sombras/frame |
| --------------- | ----------- | ------- | ---------- | ---------- | ----------- | --------------- | ------------------------------- | ------------- |
| `ranaria`       | escritorio  | clásica | 118 → 143  | 14,1 → 7,1 | 27,9 → 20,8 | 98,6 % → 99,9 % | 90,3 % → 97,5 % (79)            | 11,5 → 0      |
| `bloque-buster` | escritorio  | clásica | 111 → 142  | 14 → 7,1   | 76,5 → 20,8 | 98,3 % → 99,9 % | 51,9 % → 98,5 % (68)            | 66 → 0        |
| `caida`         | escritorio  | clásica | 129 → 142  | 14 → 7,1   | 41,5 → 20,8 | 99,3 % → 99,8 % | 89,7 % → 97,1 % (68)            | 5 → 0         |
| `asteroids`     | escritorio  | clásica | 134 → 142  | 13,9 → 7,1 | 48,7 → 27,8 | 99,5 % → 99,9 % | 90 % → 97,9 % (96)              | 9,9 → 0       |
| `serpentina`    | escritorio  | clásica | 133 → 144  | 13,9 → 7   | 20,8 → 14   | 99,9 % → 100 %  | sin cambios                     | 1 → 0         |
| `ranaria`       | móvil       | clásica | 136 → 142  | 7,1 → 7,1  | 69,4 → 27,7 | 99,5 % → 99,9 % | 93,3 % → 99 % (99)              | 11,6 → 0      |
| `bloque-buster` | móvil       | clásica | 123 → 142  | 13,9 → 7,1 | 55,6 → 34,7 | 98,1 % → 99,9 % | 83 % → 98,5 % (66)              | 64,5 → 0      |
| `caida`         | móvil       | clásica | 142 → 143  | 7,1 → 7,1  | 20,9 → 27,8 | 99,6 % → 99,9 % | 91,2 % → 98,5 % (67)            | 5,5 → 0       |
| `asteroids`     | móvil       | clásica | 139 → 142  | 7,1 → 7,1  | 48,6 → 27,6 | 99,6 % → 99,9 % | 91,7 % → 97 % (66)              | 9,2 → 0       |
| `serpentina`    | móvil       | clásica | 139 → 144  | 7,3 → 7,1  | 21 → 7,3    | 99,9 % → 100 %  | sin cambios                     | 1 → 0         |

**Móvil real:** pendiente. El usuario decidió cerrar la spec sin esta prueba.

## What is **not** in this spec

- Cambios en reglas, velocidades, controles o puntuación de los juegos.
- Cambios en el contrato de los motores o en el registro.
- Rediseño de brillos, paletas o skins.
- Objetivos por encima de 60 FPS.
- Cambios de resolución del canvas, WebGL u `OffscreenCanvas` en un worker.
- Optimización de otras páginas.
- "Modo rendimiento" para el jugador.
- Tests de rendimiento automatizados o en CI.

Cada uno de estos puntos, si llega, va en su propia spec.
