---
name: medir-estados-avanzados
description: Lecciones para medir cualquier juego - las teclas al azar no llegan a estados avanzados, y leer píxeles de un canvas en GPU da diferencias falsas
metadata:
  type: feedback
---

**Regla 1:** si el coste depende del progreso (largo, número de entidades, nivel), medir también un estado avanzado. `measure-game.js` con teclas al azar apenas avanza.

**Why:** en [[serpentina]] daba 142 FPS con 3 segmentos y ocultaba 75 FPS con 600.

**How to apply:** en `addInitScript`, envolver `requestAnimationFrame` para llamar al bucle muchas veces con +50 ms ficticios y un piloto automático por `keydown`. Al volver al tiempo real, conservar el desfase acumulado: si no, el `dt` sale negativo y el juego se congela.

**Regla 2:** para comparar píxeles, crear el contexto con `willReadFrequently: true`.

**Why:** `getImageData` pasa el canvas de GPU a CPU y el redibujado siguiente difiere (hasta 227 por canal) sin que haya ningún error.

**Otros:** ESLint también revisa `.playwright-screenshots/`: no dejar scripts ahí al terminar. En el mando táctil, el botón A es `.tc-a` (`aria-label^="A"` coincide con "Arriba").
