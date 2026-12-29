# Memoria del agente game-optimizer

Índice de optimizaciones. Una línea por juego: fecha, `id`, resultado.

## Estado

- Referencia: `specs/12-game-performance.md` (Implemented). Los 5 juegos con motor ya usan `createGlowCache`.
- El agente corrige directamente en el código (sin spec), un juego por invocación.

## Revisiones

- [serpentina](serpentina.md) — 2026-12-28: corregido; solo dibuja cuando algo cambia

## Lecciones

- [Medir estados avanzados](medir-estados-avanzados.md) — teclas al azar insuficientes; comparar píxeles en CPU
