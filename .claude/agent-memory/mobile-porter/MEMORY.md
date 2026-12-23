# Memoria del agente mobile-porter

Índice de revisiones móviles. Una línea por objetivo: fecha, juego (`id`) o ruta, resultado.

## Estado

- "Aplicación móvil" = la web en el navegador del teléfono/tablet (vertical y horizontal). No hay PWA ni app nativa. Decisión del usuario (2026-12-21).
- El agente corrige directamente en el código (sin spec), un objetivo por invocación (juego o ruta). Decisión del usuario (2026-12-21).
- Referencia obligatoria: `specs/10-touch-controls-mobile.md` (Implemented). El responsive del resto del sitio ("SPEC 11") no tiene spec todavía.

## Convenciones

- Viewports: 390×844, 412×915 (vertical), 844×390, 915×412 (horizontal), 768×1024 (tablet), 1280×800 (escritorio, control de regresión).
- Capturas en `.playwright-screenshots/mobile-porter/<objetivo>-<viewport>.png`.
- Si hay un dev server corriendo que no arrancó el agente: no `npm run build`, verificar con `npx tsc --noEmit` + `npx eslint <archivos>`.
- No editar `app/globals.css` con Edit/Write (el hook lo reformatea entero); insertar con Bash.

## Revisiones

- [ranaria](ranaria.md) — 2026-12-22, correcto tras corregir textos del canvas y modal de fin; pendientes del player común
- [Emulación táctil](touch-emulation.md) — contexto `hasTouch`/`isMobile`, límite de ~60 s por llamada, probar el modal
