---
name: touch-emulation
description: Cómo emular táctil con Playwright MCP y comprobaciones que descubren fallos que las medidas de layout no ven
metadata:
  type: feedback
---

Emular táctil con un contexto nuevo dentro de `browser_run_code_unsafe`: `page.context().browser().newContext({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })`. `pointer: coarse` pasa a `true`. Escritorio, sin `hasTouch`.

**Why:** funcionó a la primera el 2026-12-22, sin CDP. Una sola llamada con los 6 viewports y partida completa supera el límite de tiempo (~60 s) y cierra el navegador.

**How to apply:**

- 1 o 2 viewports por llamada si hay partida. El script puede ir en un archivo dentro del repo (parámetro `filename`); borrarlo después.
- Toques con `page.touchscreen.tap`; pulsación mantenida con CDP `Input.dispatchTouchEvent`.
- Posición del jugador sin tocar el motor: envolver `CanvasRenderingContext2D.prototype.translate`/`fillText` con `addInitScript`.
- Abrir siempre el modal de fin y mirar la captura: probar también 844×340 y 740×360 (barra del navegador). Interceptar el POST a `**/rest/v1/scores*` para no guardar marcas.
- Tamaño real de texto = px lógicos × ancho del canvas / 800; a 390 px hacen falta unos 24 px lógicos para llegar a 11.
