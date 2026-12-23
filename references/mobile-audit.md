# Revisión móvil — Arcade Vault

Estado de cada juego y cada ruta en el navegador móvil (vertical y horizontal) y control de regresión en escritorio. La referencia del comportamiento táctil del player es la SPEC 10 (`specs/10-touch-controls-mobile.md`).

Lo mantiene el subagente `mobile-porter` (`.claude/agents/mobile-porter.md`). Capturas en `.playwright-screenshots/mobile-porter/`.

Leyenda: ✅ revisado y correcto · ⚠️ revisado con problemas pendientes · ❌ falla · — sin revisar por `mobile-porter`

Viewports: vertical 390×844 y 412×915 · horizontal 844×390 y 915×412 · tablet 768×1024 · escritorio 1280×800.

## Juegos (player táctil, `/games/<id>/play`)

| ID              | Título        | Vertical | Horizontal | Tablet | Escritorio | Última revisión | Notas                                                 |
| --------------- | ------------- | -------- | ---------- | ------ | ---------- | --------------- | ----------------------------------------------------- |
| `asteroids`     | ASTEROIDS     | —        | —          | —      | —          | —               | Implementado por SPEC 10                              |
| `bloque-buster` | BLOQUE BUSTER | —        | —          | —      | —          | —               | Implementado por SPEC 10                              |
| `caida`         | CAÍDA         | —        | —          | —      | —          | —               | Implementado por SPEC 10                              |
| `serpentina`    | SERPENTINA    | —        | —          | —      | —          | —               | Implementado por SPEC 10                              |
| `ranaria`       | RANARIA       | ✅       | ✅         | ✅     | ✅         | 2026-12-22      | Textos del canvas en táctil y modal de fin corregidos |

## Rutas (responsive del sitio)

| Ruta           | Vertical | Horizontal | Tablet | Escritorio | Última revisión | Notas |
| -------------- | -------- | ---------- | ------ | ---------- | --------------- | ----- |
| `/`            | —        | —          | —      | —          | —               |       |
| `/games`       | —        | —          | —      | —          | —               |       |
| `/games/[id]`  | —        | —          | —      | —          | —               |       |
| `/leaderboard` | —        | —          | —      | —          | —               |       |
| `/about`       | —        | —          | —      | —          | —               |       |
| `/auth`        | —        | —          | —      | —          | —               |       |

## Notas (2026-12-22)

- `ranaria`: revisado solo con emulación de Chromium, no en dispositivo real ni en iOS Safari.
- El arreglo del modal "FIN DEL JUEGO" (`.is-touch .modal`) es común a todos los juegos con mando.
- Pendiente en el player táctil común: los botones del HUD (30–33 px de alto) y del selector de skins (24–26 px) quedan por debajo de 44 px.
- Pendiente en `serpentina`: en táctil sigue mostrando "FLECHAS O WASD PARA GIRAR" a 10 px lógicos.

## Notas (2026-12-21)

- Se crea `mobile-porter`. Los 4 juegos con motor ya cumplen la SPEC 10 según su verificación de cierre, pero aún no han pasado por el agente.
- El responsive del resto del sitio quedó fuera de la SPEC 10 (pendiente de "SPEC 11"); `mobile-porter` lo revisa ruta a ruta.
- Para revisar un objetivo: invocar `mobile-porter` con el `id`/nombre de un juego o una ruta.
