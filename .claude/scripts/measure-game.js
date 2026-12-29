/* eslint-disable @typescript-eslint/no-unused-expressions -- la evalúa Playwright */
// Mide el rendimiento de un juego en partida, con las condiciones de la SPEC 12.
// Lo usa el subagente `game-optimizer` con `browser_run_code_unsafe` (parámetro
// `filename`). No admite argumentos: los lee de la URL abierta en la página.
//
//   1. browser_navigate → http://localhost:3001/games/<id>/play?device=mobile&skins=neon
//   2. browser_run_code_unsafe → filename: .claude/scripts/measure-game.js
//
// Parámetros: `device` (desktop | mobile), `skins` (separadas por comas),
// `seconds` (en partida por skin, 10), `cpu` (ralentización, 4), `keys` (códigos
// de tecla del juego) y `shots` (carpeta donde guardar una captura por skin).
// Playwright MCP corta a los ~60 s: como mucho 2 skins de 10 s por llamada.
//
// La función no puede acabar en `;`: Playwright la evalúa como expresión.
// prettier-ignore
async (page) => {
  const url = page.url();
  const param = (name, fallback) => {
    const match = url.match(new RegExp(`[?&]${name}=([^&#]+)`));
    return match ? decodeURIComponent(match[1]) : fallback;
  };
  const gameId = (url.match(/\/games\/([^/?#]+)\/play/) ?? [])[1];
  if (!gameId) throw new Error("Abre antes /games/<id>/play");
  const device = param("device", "desktop");
  const skins = param("skins", "classic").split(",");
  const seconds = Number(param("seconds", "10"));
  const cpu = Number(param("cpu", "4"));
  const keys = param("keys", "ArrowLeft,ArrowRight,ArrowUp,ArrowDown,Space").split(",");
  const shots = param("shots", "");
  const target = url.split("?")[0];

  const results = [];
  for (const skin of skins) {
    const context = await page.context().browser().newContext(
      device === "mobile"
        ? { viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }
        : { viewport: { width: 1440, height: 900 } },
    );
    try {
      // Ninguna prueba puede guardar puntuaciones
      await context.route("**/rest/v1/scores*", (route) =>
        route.request().method() === "POST" ? route.abort() : route.continue(),
      );
      await context.addInitScript(
        ({ gameId, skin }) => {
          localStorage.setItem(`arcade-vault:skin:${gameId}`, skin);
          const perf = (window.__perf = { shadows: 0, canvases: 0, js: 0 });
          const proto = CanvasRenderingContext2D.prototype;
          const blur = Object.getOwnPropertyDescriptor(proto, "shadowBlur");
          Object.defineProperty(proto, "shadowBlur", {
            ...blur,
            set(value) {
              if (value > 0) perf.shadows += 1;
              blur.set.call(this, value);
            },
          });
          const createElement = Document.prototype.createElement;
          Document.prototype.createElement = function (tag, ...rest) {
            if (String(tag).toLowerCase() === "canvas") perf.canvases += 1;
            return createElement.call(this, tag, ...rest);
          };
          // Tiempo de JS de los callbacks de animación (lógica + órdenes de dibujo)
          const raf = window.requestAnimationFrame.bind(window);
          perf.raf = raf;
          window.requestAnimationFrame = (callback) =>
            raf((time) => {
              const start = performance.now();
              callback(time);
              perf.js += performance.now() - start;
            });
        },
        { gameId, skin },
      );

      const tab = await context.newPage();
      const errors = [];
      tab.on("pageerror", (error) => errors.push(error.message));
      tab.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
      await tab.goto(target);
      await tab.waitForSelector(".game-canvas");
      await tab.evaluate(() => document.fonts.ready);
      const cdp = await context.newCDPSession(tab);
      const heapMB = async () => {
        await cdp.send("HeapProfiler.collectGarbage");
        const { usedSize } = await cdp.send("Runtime.getHeapUsage");
        return usedSize / 1048576;
      };
      const heapBefore = await heapMB();
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });

      const sample = await tab.evaluate(
        ({ seconds, keys }) =>
          new Promise((resolve) => {
            const perf = window.__perf;
            const fire = (type, code) =>
              window.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true, cancelable: true }));
            const tap = (code) => {
              fire("keydown", code);
              setTimeout(() => fire("keyup", code), 90);
            };
            const modal = () => document.querySelector(".modal");
            const stats = document.querySelector(".hud-stats");
            const hudText = () => stats.textContent;

            const frames = [];
            const js = [];
            let shadows = 0;
            let canvases = 0;
            let hudChanges = 0;
            let games = 1;
            let played = 0;
            let lastHud = -Infinity;
            let hud = hudText();
            let restarting = false;
            const levels = new Set();

            const observer = new MutationObserver(() => {
              if (hudText() === hud) return;
              hud = hudText();
              levels.add(document.querySelector(".hud-stat.level .v").textContent);
              if (modal() || restarting) return;
              hudChanges += 1;
              lastHud = performance.now();
            });
            observer.observe(stats, { childList: true, characterData: true, subtree: true });

            const input = setInterval(() => {
              if (modal()) {
                if (restarting) return;
                restarting = true;
                games += 1;
                const again = [...document.querySelectorAll(".modal button")].find((b) =>
                  b.textContent.includes("JUGAR DE NUEVO"),
                );
                setTimeout(() => {
                  again.click();
                  setTimeout(() => {
                    tap("Space");
                    setTimeout(() => (restarting = false), 300);
                  }, 150);
                }, 100);
              } else if (!restarting) {
                tap(keys[Math.floor(Math.random() * keys.length)]);
              }
            }, 140);

            tap("Space");
            const limit = performance.now() + seconds * 2000 + 4000;
            let last = 0;
            let before = { ...perf };
            const step = (time) => {
              const active = !modal() && !restarting;
              if (last && active) {
                const ms = time - last;
                frames.push({ ms, hud: performance.now() - lastHud <= 60 });
                js.push(perf.js - before.js);
                shadows += perf.shadows - before.shadows;
                canvases += perf.canvases - before.canvases;
                played += ms;
              }
              // Al volver del modal se descarta el primer intervalo
              last = active ? time : 0;
              before = { ...perf };
              if (played < seconds * 1000 && performance.now() < limit) {
                perf.raf(step);
                return;
              }
              clearInterval(input);
              observer.disconnect();
              resolve({ frames, js, shadows, canvases, hudChanges, games, played, levels: [...levels] });
            };
            // Deja pasar el arranque de la partida
            setTimeout(() => perf.raf(step), 500);
          }),
        { seconds, keys },
      );

      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
      if (shots) {
        await tab.screenshot({ path: `${shots}/${gameId}-${device}-${skin}.png` });
      }
      const heapAfter = await heapMB();

      const round = (n, digits = 1) => Number(n.toFixed(digits));
      const at = (list, q) =>
        [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * q))] ?? 0;
      const share = (list, limit) =>
        list.length ? round((list.filter((n) => n <= limit).length / list.length) * 100) : null;
      const all = sample.frames.map((f) => f.ms);
      const near = sample.frames.filter((f) => f.hud).map((f) => f.ms);
      results.push({
        gameId, device, skin, cpu,
        segundosEnPartida: round(sample.played / 1000),
        partidas: sample.games,
        fpsMedios: Math.round((all.length * 1000) / sample.played),
        frameTipicoMs: round(at(all, 0.5)),
        p95Ms: round(at(all, 0.95)),
        peorMs: round(Math.max(...all)),
        pctHasta16_7: share(all, 16.7),
        pctHasta17_5: share(all, 17.5),
        cambiosHud: sample.hudChanges,
        framesJuntoHud: near.length,
        pctHudHasta16_7: share(near, 16.7),
        pctHudHasta17_5: share(near, 17.5),
        jsMedioMs: round(sample.js.reduce((a, b) => a + b, 0) / sample.js.length, 2),
        jsP95Ms: round(at(sample.js, 0.95), 2),
        sombrasPorFrame: round(sample.shadows / all.length, 2),
        canvasCreados: sample.canvases,
        nivelesVistos: sample.levels,
        memoriaMB: `${round(heapBefore)} → ${round(heapAfter)}`,
        errores: errors.slice(0, 5),
      });
    } finally {
      await context.close();
    }
  }
  return results;
}
