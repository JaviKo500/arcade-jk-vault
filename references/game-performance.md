# Rendimiento de los juegos — Arcade Vault

Estado del rendimiento de cada juego con motor. La referencia es la SPEC 12 (`specs/12-game-performance.md`): 60 FPS de media y al menos el 95 % de los frames en 16,7 ms o menos, con el build de producción y la CPU ralentizada 4×.

Lo mantiene el subagente `game-optimizer` (`.claude/agents/game-optimizer.md`), que mide con `.claude/scripts/measure-game.js`. Capturas en `.playwright-screenshots/game-optimizer/`.

Leyenda: ✅ cumple con las 3 skins · ⚠️ con problemas pendientes · ❌ no cumple · — sin revisar por `game-optimizer`

| ID              | Título        | Escritorio | Móvil emulado | Funcionamiento | Última revisión | Notas                                     |
| --------------- | ------------- | ---------- | ------------- | -------------- | --------------- | ----------------------------------------- |
| `asteroids`     | ASTEROIDS     | —          | —             | —              | —               | Optimizado por SPEC 12                    |
| `bloque-buster` | BLOQUE BUSTER | —          | —             | —              | —               | Optimizado por SPEC 12                    |
| `caida`         | CAÍDA         | —          | —             | —              | —               | Optimizado por SPEC 12                    |
| `serpentina`    | SERPENTINA    | ✅         | ✅            | ✅             | 2026-12-28      | Solo dibuja cuando algo cambia; ver notas |
| `ranaria`       | RANARIA       | —          | —             | —              | —               | Optimizado por SPEC 12                    |

## Notas

- Ningún juego se ha probado en un móvil real: quedó pendiente en la SPEC 12.
- `serpentina`: con entrada aleatoria ya cumplía, pero el coste crecía con el largo de la serpiente. Con 600 segmentos (escritorio, clásica): 75 → 141 FPS y 87,2 → 99,9 % de frames en 16,7 ms. Con 600 segmentos no se midieron las otras skins ni el móvil emulado.
