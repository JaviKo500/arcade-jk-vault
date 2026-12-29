---
name: spec-impl-game
description: Implementa la spec de un juego con /spec-impl y después lanza, en secuencia, los agentes skin-designer, mobile-porter y game-optimizer sobre ese juego. Úsalo cuando se invoque /spec-impl-game o se pida implementar la spec de un juego con skins, revisión móvil y rendimiento incluidos.
argument-hint: <ruta o número de la spec del juego> (p. ej. specs/12-frogger-game.md)
---

# /spec-impl-game — Implementar la spec de un juego + skins + móvil + rendimiento

Spec a implementar: `$ARGUMENTS`

Esta skill es `/spec-impl` con un cierre específico para juegos. Son **cuatro fases estrictamente secuenciales**: no empieces una hasta que la anterior haya terminado.

## Fase 0 — Resolver la spec y el juego

1. Si `$ARGUMENTS` está vacío, no adivines: pide la ruta o el número de la spec y termina.
2. Localiza la spec (`specs/NN-<id>-game.md` o `specs/game-jam/<game-id>/NN-<id>-game.md`) y léela.
3. Extrae el **`id` del juego** (el de `lib/games/<id>/` y la clave en `lib/games/registry.ts`). Lo necesitan las fases 2, 3 y 4.
4. Si la spec no es de un juego (no crea ni modifica un motor en `lib/games/<id>/`), avisa de que esta skill no aplica y sugiere usar `/spec-impl` directamente. Termina.

## Fase 1 — Implementación (`/spec-impl`)

Invoca la skill `spec-impl-local` con la herramienta Skill, pasándole `$ARGUMENTS` tal cual, y sigue sus instrucciones al pie de la letra: mismos lineamientos, mismas verificaciones, mismo criterio de "terminado" (incluido marcar la spec como `Implemented`).

- `spec-impl-local` (`.claude/skills/spec-impl-local/`) es una copia de proyecto de `/spec-impl` (fernando-skills) sin `disable-model-invocation`: la global solo puede invocarla el usuario, así que esta skill usa la copia. Si se actualiza fernando-skills, vuelve a copiar su `SKILL.md` cambiando solo `name` y quitando ese flag.
- No reimplementes ni resumas `/spec-impl` aquí: la fuente de verdad es esa skill.
- Si la invocación de `spec-impl-local` falla, lee `.claude/skills/spec-impl-local/SKILL.md` con Read y sigue sus instrucciones como si se hubiera invocado. Si tampoco existe, dilo y detente. No uses la `spec-impl` global como sustituto ni las copias dentro de `references/`.

**Puerta de salida:** la implementación solo se considera terminada si `npm run lint` y `npm run build` pasan y el juego está registrado en `lib/games/registry.ts`. Si la implementación queda incompleta, bloqueada o con errores, **no lances ningún agente**: informa de lo que falta y termina.

## Fase 2 — Agente `skin-designer`

Con la Fase 1 terminada, lanza el subagente `skin-designer` (herramienta Agent, `subagent_type: "skin-designer"`) con un prompt que incluya:

- El `id` del juego (obligatorio para el agente).
- Que el juego acaba de implementarse desde la spec `<ruta>` y qué archivos se crearon o tocaron.

**Espera a que termine** y lee su informe antes de continuar. No lances `mobile-porter` en el mismo mensaje ni en paralelo: revisa el móvil después de las skins porque el selector de skins y las paletas cambian lo que se ve en pantalla.

## Fase 3 — Agente `mobile-porter`

Solo cuando `skin-designer` haya terminado, lanza el subagente `mobile-porter` (`subagent_type: "mobile-porter"`) con un prompt que incluya:

- El `id` del juego (un solo objetivo por ejecución).
- Que el juego se acaba de implementar desde la spec `<ruta>` y que `skin-designer` ya pasó, con un resumen de lo que cambió (skins añadidas, selector, archivos tocados).

Espera a que termine y lee su informe.

Si `skin-designer` falla o deja lint/build rotos, intenta dejar el proyecto compilando antes de seguir; si no es posible, no lances `mobile-porter` y repórtalo.

## Fase 4 — Agente `game-optimizer`

Solo cuando `mobile-porter` haya terminado, lanza el subagente `game-optimizer` (`subagent_type: "game-optimizer"`) con un prompt que incluya:

- El `id` del juego.
- Que el juego se acaba de implementar desde la spec `<ruta>`, con un resumen de lo que cambiaron `skin-designer` y `mobile-porter`.

Va el último porque las skins y los textos táctiles cambian lo que se dibuja en cada frame. No ejecutes nada más mientras mide: falsearía los resultados. Espera a que termine y lee su informe.

Si `mobile-porter` deja lint o build rotos, intenta arreglarlos antes; si no es posible, no lances `game-optimizer` y repórtalo.

## Cierre

1. Ejecuta `npm run lint` y `npm run build` una última vez sobre el resultado final.
2. Entrega un resumen único en español:
   - **Implementación:** qué se construyó y estado de la spec.
   - **Skins:** qué informó `skin-designer` (skins existentes/añadidas, contraste).
   - **Móvil:** qué informó `mobile-porter` (qué falló, qué corrigió, capturas).
   - **Rendimiento:** qué informó `game-optimizer` (medidas antes y después, problemas corregidos y pendientes).
   - **Verificación:** resultado real de lint y build, y cualquier cosa pendiente.
3. No hagas commit ni push salvo que se pida.
