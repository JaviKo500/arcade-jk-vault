---
name: ranaria-skins
description: Auditoría 2026-12-22 de RANARIA (cruce de carretera y río): 0→3 skins con el contrato de asteroids, ratios por fondo y límites aceptados
metadata:
  type: project
---

**2026-12-22 · `ranaria` (RANARIA)**: no tenía skins; añadidas `classic` (exacta), `neon`, `retro` con el contrato de [[asteroids-skins]] sin tocarlo.

- Peor ratio contra su propio fondo (tronco vs agua): classic 3.78, neon 4.20, retro 3.19.
- Rana sobre nenúfar: classic 3.08 (nenúfar oscurecido a `#128f52` a petición del usuario el 2026-12-22; antes 1.80), neon 3.29, retro 3.08.
- **Why:** hay varios fondos; en neon/retro la rana es muy clara (amarilla / lima) y las plataformas de luminancia media para llegar a 3:1 en rana/plataforma y plataforma/agua a la vez.
- **How to apply:** si se retocan `pad`, `log` o `water`, recalcular ambos pares. El nenúfar a punto de hundirse (alfa 0.7) baja a 2.44 en retro: aviso deliberado de la mecánica, aceptado.
- El usuario no ha opinado aún sobre estas decisiones.
