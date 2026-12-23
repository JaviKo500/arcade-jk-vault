---
name: ranaria-mobile-review
description: Revisión móvil de ranaria (2026-12-22), qué falló, qué se corrigió y qué quedó pendiente en el player táctil común
metadata:
  type: project
---

Revisión del 2026-12-22 de `/games/ranaria/play`. Layout y mando correctos en los 6 viewports desde el principio.

**Corregido**

- Canvas en táctil: la pista decía "FLECHAS O WASD PARA SALTAR" y los textos quedaban en 4,6–6,4 px reales a 390 px. Ahora "CRUCETA PARA SALTAR" y tamaños mayores solo con `options.touch` (`lib/games/ranaria/engine.ts`).
- Modal de fin (`app/globals.css`, `.is-touch .modal`, afecta a todos los juegos con mando): en vertical GUARDAR PUNTUACIÓN se salía de la pantalla; en horizontal con 340–360 px de alto el modal se cortaba; input a 16 px por el zoom de iOS.

**Pendiente**

- 4 toques a ~80 ms dan 3 o 4 saltos: es el búfer de 1 salto + 120 ms de animación del motor (lógica del juego, no se toca).
- Botones del HUD (30–33 px) y de skins (24–26 px) por debajo de 44 px: player común, afecta a todos los juegos.
- `serpentina` conserva "FLECHAS O WASD PARA GIRAR" a 10 px en táctil.

Método en [[touch-emulation]].
