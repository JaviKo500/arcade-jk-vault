---
name: serpentina
description: Revisión de serpentina (2026-12-28) - el coste crecía con el largo de la serpiente; ahora solo se dibuja cuando algo cambia
metadata:
  type: project
---

Revisado el 2026-12-28. Con entrada aleatoria ya cumplía la SPEC 12 en las 6 combinaciones; con serpiente larga, no.

**Why:** el motor repintaba rejilla y serpiente entera en cada frame, aunque el tablero solo cambia en cada paso (8-20/s). Con 600 segmentos (escritorio, clásica, CPU 4x): 75 FPS y 87 % de frames en 16,7 ms; después, 141 FPS y 99,9 %. JS medio 8,6 -> 1,2 ms. Con 200 segmentos ya cumplía antes.

**How to apply:** `draw()` sale sin pintar salvo `dirty` (`invalidate()`), cambio de fase o de destello; "ready" y "waiting" se pintan siempre porque están animadas. Si se añade algo animado durante "playing" (partículas, brillo pulsante), hay que incluirlo en esa condición o quedará congelado.

Pendiente: móvil real; 600 segmentos solo se midió en escritorio con la skin clásica. Método: [[medir-estados-avanzados]].
