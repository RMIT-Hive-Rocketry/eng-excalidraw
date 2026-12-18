import fs from "node:fs";

/**
 * Deterministic engineering performance scenarios for `scripts/stats/perf-eng.mjs`.
 *
 * Kept separate from upstream `scripts/stats/perf.mjs` so merges from
 * `upstream/master` remain conflict-free.
 */

/** Same desktop environment preset as `scripts/stats/perf.mjs`. */
export const PERF_ENVIRONMENT = {
  viewport: { width: 1440, height: 900 },
  network: { latencyMs: 40, downloadKbps: 10_240, uploadKbps: 10_240 },
};

/** LocalStorage keys (`STORAGE_KEYS` in `excalidraw-app/app_constants.ts`). */
export const STORAGE_KEYS = {
  elements: "excalidraw",
  appState: "excalidraw-state",
};

const LONG_FRAME_MS = 50;

const repeat = (count, step) => Array.from({ length: count }, () => step);

/** Same wheel sequence as upstream `oss-pan-zoom` for comparability. */
const PAN_ZOOM_STEPS = [
  ...repeat(30, { shiftKey: true, deltaY: 15 }),
  ...repeat(30, { shiftKey: true, deltaY: -15 }),
  ...repeat(40, { ctrlKey: true, deltaY: -2 }),
  ...repeat(20, null),
  ...repeat(40, { ctrlKey: true, shiftKey: true, deltaY: 20 }),
  ...repeat(40, { shiftKey: true, deltaY: 20 }),
  ...repeat(40, { ctrlKey: true, deltaY: 2 }),
  ...repeat(20, null),
];

const LATEX_EQUATIONS = [
  String.raw`\sigma = \frac{F}{A}`,
  String.raw`\rho \left(\frac{\partial \mathbf{u}}{\partial t} + \mathbf{u} \cdot \nabla \mathbf{u}\right) = -\nabla p + \mu \nabla^2 \mathbf{u} + \mathbf{f}`,
  String.raw`\nabla \times \mathbf{E} = -\frac{\partial \mathbf{B}}{\partial t}`,
  String.raw`H(s) = \frac{\omega_n^2}{s^2 + 2\zeta \omega_n s + \omega_n^2}`,
  String.raw`EI \frac{d^4 w}{dx^4} = q(x)`,
  String.raw`P_1 + \frac{1}{2}\rho v_1^2 + \rho g z_1 = P_2 + \frac{1}{2}\rho v_2^2 + \rho g z_2`,
  String.raw`\eta_{th} = 1 - \frac{1}{r^{\gamma - 1}}`,
  String.raw`q'' = -k \nabla T`,
  String.raw`F_L = \frac{1}{2}\rho v^2 S C_L`,
  String.raw`\mathbf{M}\ddot{\mathbf{x}} + \mathbf{C}\dot{\mathbf{x}} + \mathbf{K}\mathbf{x} = \mathbf{F}(t)`,
];

/**
 * Medium P&ID Mermaid flowchart (~16 nodes) triggering `isPidMermaidDiagram`
 * via the `%% pid` directive and ISO designator prefixes.
 */
const MERMAID_PID_SAMPLE = [
  "%% pid",
  "flowchart LR",
  "  TK-01[TK-01: Feed Tank] --> F-01[F-01: Inlet Strainer]",
  "  F-01 --> P-01[P-01: Feed Pump]",
  "  P-01 --> CV-01[CV-01: Check Valve]",
  "  CV-01 --> PT-01[PT-01: Discharge Pressure]",
  "  PT-01 --> FT-01[FT-01: Flow Meter]",
  "  FT-01 --> V-01[V-01: Control Valve]",
  "  V-01 --> HX-01[HX-01: Preheater]",
  "  HX-01 --> TT-01[TT-01: Outlet Temp]",
  "  TT-01 --> R-01[R-01: Reactor]",
  "  R-01 --> PRV-01[PRV-01: Relief Valve]",
  "  R-01 --> SV-01[SV-01: Isolation Valve]",
  "  SV-01 --> HX-02[HX-02: Condenser]",
  "  HX-02 --> PR-01[PR-01: Backpressure Reg]",
  "  PR-01 --> TK-02[TK-02: Product Tank]",
  "  PRV-01 --> V-02[V-02: Flare Vent]",
  "  TK-01 --> SV-02[SV-02: Drain Valve]",
].join("\n");

/**
 * Deterministic ~1,500-element engineering schematic covering a ~4,800 × 3,200
 * scene px canvas (> 4096 px even at 1× export scale, so PNG export exercises
 * `renderTiledPng`).
 */
export function createEngineeringLargeScene() {
  let seed = 1337;
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const elements = [];
  let nextId = 0;

  const makeBase = (overrides) => ({
    id: `eng-perf-${nextId++}`,
    x: 0,
    y: 0,
    width: 60,
    height: 40,
    angle: 0,
    strokeColor: "#1e1e1e",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 2,
    strokeStyle: "solid",
    roughness: 0,
    opacity: 100,
    groupIds: [],
    frameId: null,
    roundness: null,
    seed: Math.floor(random() * 2 ** 31),
    version: 1,
    versionNonce: 1,
    isDeleted: false,
    boundElements: null,
    updated: 1,
    link: null,
    locked: false,
    ...overrides,
  });

  const makeText = (text, x, y, fontSize = 14, customData = undefined) =>
    makeBase({
      type: "text",
      x,
      y,
      width: Math.max(20, text.length * fontSize * 0.6),
      height: fontSize * 1.25,
      text,
      originalText: text,
      fontSize,
      fontFamily: 3,
      textAlign: "left",
      verticalAlign: "top",
      containerId: null,
      autoResize: true,
      lineHeight: 1.25,
      ...(customData ? { customData } : {}),
    });

  const makeLine = (x, y, points, extra = {}) => {
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    return makeBase({
      type: "line",
      x,
      y,
      width: Math.max(1, Math.max(...xs) - Math.min(...xs)),
      height: Math.max(1, Math.max(...ys) - Math.min(...ys)),
      points,
      lastCommittedPoint: null,
      startBinding: null,
      endBinding: null,
      startArrowhead: null,
      endArrowhead: null,
      elbowed: false,
      ...extra,
    });
  };

  // 16 cols × 10 rows = 160 cells; 300 × 320 px spacing -> 4,800 × 3,200 scene px
  const cols = 16;
  const rows = 10;
  const cellW = 300;
  const cellH = 320;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const ox = c * cellW + 40;
      const oy = r * cellH + 40;
      const groupId = `grp-${r}-${c}`;
      const isPid = (r + c) % 2 === 0;
      const symbolId = isPid ? "solenoid_valve" : "resistor";

      // Symbol body (1)
      elements.push(
        makeBase({
          type: isPid ? "ellipse" : "rectangle",
          x: ox + 40,
          y: oy + 60,
          width: 80,
          height: 50,
          groupIds: [groupId],
          backgroundColor: isPid ? "#e7f5ff" : "#fff9db",
          customData: {
            engineering: {
              kind: "symbol_body",
              symbolId,
            },
          },
        }),
      );

      // Left & right symbol ports (2) -> 320 ports total for spatial hash grid
      for (const [px, py] of [
        [ox + 34, oy + 79],
        [ox + 114, oy + 79],
      ]) {
        elements.push(
          makeBase({
            type: "ellipse",
            x: px,
            y: py,
            width: 12,
            height: 12,
            strokeWidth: 1,
            strokeColor: "#1971c2",
            groupIds: [groupId],
            customData: { engineering: { kind: "symbol_port" } },
          }),
        );
      }

      // Label (1)
      const tag = isPid ? `SV-${r * cols + c + 1}` : `R${r * cols + c + 1}`;
      elements.push(
        makeText(
          tag,
          ox + 48,
          oy + 28,
          13,
          isPid ? { engineering: { kind: "pid_label", symbolId } } : undefined,
        ),
      );

      // Orthogonal intersecting wire segments (2) -> wire-junction rendering
      elements.push(
        makeLine(
          ox + 120,
          oy + 85,
          [
            [0, 0],
            [180, 0],
          ],
          {
            strokeColor: "#1971c2",
            customData: { engineering: { kind: "wire", sharpElbow: true } },
          },
        ),
      );
      elements.push(
        makeLine(
          ox + 200,
          oy + 10,
          [
            [0, 0],
            [0, 200],
          ],
          {
            strokeColor: "#1971c2",
            customData: { engineering: { kind: "wire", sharpElbow: true } },
          },
        ),
      );

      // Linear dimension (1)
      elements.push(
        makeBase({
          type: "arrow",
          x: ox + 20,
          y: oy + 150,
          width: 140,
          height: 1,
          strokeWidth: 1,
          strokeColor: "#495057",
          points: [
            [0, 0],
            [140, 0],
          ],
          lastCommittedPoint: null,
          startBinding: null,
          endBinding: null,
          startArrowhead: "arch_tick",
          endArrowhead: "arch_tick",
          elbowed: false,
          customData: {
            engineering: {
              kind: "dimension_linear",
              offset: 28,
              extGap: 6,
              extOvershoot: 6,
            },
          },
        }),
      );

      // Alternating: angular dimension OR center/phantom line (1)
      if ((r * cols + c) % 3 === 0) {
        elements.push(
          makeBase({
            type: "arrow",
            x: ox + 20,
            y: oy + 230,
            width: 80,
            height: 60,
            strokeWidth: 1,
            strokeColor: "#862e9c",
            points: [
              [80, 0],
              [0, 60],
              [80, 60],
            ],
            lastCommittedPoint: null,
            startBinding: null,
            endBinding: null,
            startArrowhead: null,
            endArrowhead: null,
            elbowed: false,
            customData: {
              engineering: {
                kind: "dimension_angular",
                arcRadius: 34,
              },
            },
          }),
        );
      } else {
        elements.push(
          makeLine(
            ox + 10,
            oy + 245,
            [
              [0, 0],
              [220, 0],
            ],
            {
              strokeWidth: 1,
              strokeColor: "#868e96",
              strokeStyle: c % 2 === 0 ? "center" : "phantom",
            },
          ),
        );
      }

      // Callout balloon every second cell (0.5 -> ~80 balloons) + extra rect frame
      if (c % 2 === 0) {
        const num = r * (cols / 2) + Math.floor(c / 2) + 1;
        elements.push(
          makeBase({
            type: "ellipse",
            x: ox + 225,
            y: oy + 25,
            width: 28,
            height: 28,
            strokeWidth: 1.5,
            strokeColor: "#c92a2a",
            backgroundColor: "#fff5f5",
            customData: {
              engineering: {
                kind: "balloon",
                number: num,
                prefix: "",
                style: "numeric",
              },
            },
          }),
        );
        elements.push(makeText(String(num), ox + 234, oy + 31, 12));
      } else {
        elements.push(
          makeBase({
            type: "rectangle",
            x: ox + 190,
            y: oy + 120,
            width: 75,
            height: 45,
            strokeWidth: 1,
            strokeColor: "#2b8a3e",
            backgroundColor: "#ebfbee",
          }),
        );
      }
    }
  }

  // Fit entire 4,800 × 3,200 schematic inside 1,440 × 900 viewport
  const zoom = 0.25;
  const { width, height } = PERF_ENVIRONMENT.viewport;
  const appState = {
    zoom: { value: zoom },
    scrollX: (width / zoom - cols * cellW) / 2,
    scrollY: (height / zoom - rows * cellH) / 2,
    engineeringCadPresetActive: true,
    viewBackgroundColor: "#ffffff",
  };

  return { elements, appState };
}

const ENGINEERING_LARGE_SCENE = createEngineeringLargeScene();

function getFrameMetrics({ work, intervals }) {
  const sorted = [...work].sort((a, b) => a - b);
  return {
    frameMean: work.reduce((sum, frame) => sum + frame, 0) / work.length,
    frameP95:
      sorted[Math.min(sorted.length - 1, Math.floor(0.95 * sorted.length))],
    longFrames: intervals.filter((interval) => interval > LONG_FRAME_MS).length,
  };
}

/** Runs `steps` rAF-paced wheel events over the interactive canvas. */
function runPanAndZoom(steps) {
  const canvas = document.querySelector(
    "canvas.excalidraw__canvas.interactive",
  );
  const { left, top, width, height } = canvas.getBoundingClientRect();
  const position = { clientX: left + width / 2, clientY: top + height / 2 };
  const nextFrame = () =>
    new Promise((resolve) => requestAnimationFrame(resolve));
  const afterRendering = () =>
    new Promise((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => resolve(performance.now());
      channel.port2.postMessage(null);
    });

  canvas.dispatchEvent(
    new PointerEvent("pointermove", {
      bubbles: true,
      pointerType: "mouse",
      isPrimary: true,
      ...position,
    }),
  );

  return (async () => {
    const drawsBefore = window.__perf.staticDraws;
    const work = [];
    const intervals = [];
    let frameStart = await nextFrame();
    for (const step of steps) {
      if (step) {
        canvas.dispatchEvent(
          new WheelEvent("wheel", {
            bubbles: true,
            cancelable: true,
            deltaMode: 0,
            ...position,
            ...step,
          }),
        );
      }
      work.push((await afterRendering()) - frameStart);
      const nextFrameStart = await nextFrame();
      intervals.push(nextFrameStart - frameStart);
      frameStart = nextFrameStart;
    }
    return {
      work,
      intervals,
      staticDraws: window.__perf.staticDraws - drawsBefore,
    };
  })();
}

/** Runs `count` rAF-paced pointermove events with unique coordinates per frame. */
function runPointerSweep({ count, isDrag = false }) {
  const canvas = document.querySelector(
    "canvas.excalidraw__canvas.interactive",
  );
  const { left, top, width, height } = canvas.getBoundingClientRect();
  const nextFrame = () =>
    new Promise((resolve) => requestAnimationFrame(resolve));
  const afterRendering = () =>
    new Promise((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => resolve(performance.now());
      channel.port2.postMessage(null);
    });

  const makeCoords = (i) => {
    const t = i / Math.max(1, count - 1);
    return {
      clientX: left + width * (0.15 + 0.7 * ((t * 3) % 1)),
      clientY: top + height * (0.15 + 0.7 * t),
    };
  };

  return (async () => {
    const startPos = makeCoords(0);
    if (isDrag) {
      canvas.dispatchEvent(
        new PointerEvent("pointerdown", {
          bubbles: true,
          cancelable: true,
          pointerType: "mouse",
          pointerId: 1,
          isPrimary: true,
          button: 0,
          buttons: 1,
          ...startPos,
        }),
      );
      await nextFrame();
    }

    const work = [];
    const intervals = [];
    let frameStart = await nextFrame();
    for (let i = 0; i < count; i++) {
      const pos = makeCoords(i);
      canvas.dispatchEvent(
        new PointerEvent("pointermove", {
          bubbles: true,
          cancelable: true,
          pointerType: "mouse",
          pointerId: 1,
          isPrimary: true,
          buttons: isDrag ? 1 : 0,
          ...pos,
        }),
      );
      work.push((await afterRendering()) - frameStart);
      const nextFrameStart = await nextFrame();
      intervals.push(nextFrameStart - frameStart);
      frameStart = nextFrameStart;
    }

    if (isDrag) {
      const endPos = makeCoords(count - 1);
      canvas.dispatchEvent(
        new PointerEvent("pointerup", {
          bubbles: true,
          cancelable: true,
          pointerType: "mouse",
          pointerId: 1,
          isPrimary: true,
          button: 0,
          buttons: 0,
          ...endPos,
        }),
      );
      await nextFrame();
    }

    return { work, intervals };
  })();
}

/**
 * Clicks the Engineering tools dropdown trigger and opens an item (or submenu item).
 */
async function openLatexDialog(page, clickX, clickY) {
  await page.locator('[data-testid="toolbar-engineering-trigger"]').click();
  await page.locator('[data-testid="toolbar-latex"]').click();
  const canvas = page.locator("canvas.excalidraw__canvas.interactive");
  const box = await canvas.boundingBox();
  if (!box) {
    throw new Error("Interactive canvas bounding box unavailable");
  }
  await page.mouse.click(box.x + clickX, box.y + clickY);
  await page.locator('[data-testid="latex-input"]').waitFor({
    state: "visible",
    timeout: 15_000,
  });
}

async function selectEngineeringSymbol(page, palette, symbolId) {
  await page.locator('[data-testid="toolbar-engineering-trigger"]').click();
  const subTrigger = page.locator(
    `[data-testid="toolbar-${palette}-symbols-trigger"]`,
  );
  await subTrigger.hover();
  await subTrigger.click({ force: true }).catch(() => {});
  const item = page.locator(`[data-testid="toolbar-${palette}-${symbolId}"]`);
  await item.waitFor({ state: "visible", timeout: 10_000 });
  await item.click();
}

export const ENGINEERING_SCENARIOS = [
  {
    id: "eng-editor-load",
    kind: "load",
    readyAt: () =>
      document.querySelector(".welcome-screen-center")?.checkVisibility() &&
      document
        .querySelector('[data-testid="engineering-status-bar"]')
        ?.checkVisibility()
        ? performance.now()
        : 0,
  },
  {
    id: "eng-large-scene",
    kind: "load",
    scene: ENGINEERING_LARGE_SCENE,
    readyAt: () => (window.__perf.staticDraws > 0 ? performance.now() : 0),
  },
  {
    id: "eng-pan-zoom",
    kind: "interact",
    scene: ENGINEERING_LARGE_SCENE,
    readyAt: () => (window.__perf.staticDraws > 0 ? performance.now() : 0),
    interact: async (page, ctx) => {
      await page.waitForLoadState("networkidle", { timeout: 60_000 });
      const before = await ctx.readCdpMetrics();
      const frames = await page.evaluate(runPanAndZoom, PAN_ZOOM_STEPS);
      const after = await ctx.readCdpMetrics();
      if (!frames.staticDraws) {
        throw new Error("Engineering scene did not redraw during pan/zoom");
      }
      return {
        ...getFrameMetrics(frames),
        staticDraws: frames.staticDraws,
        ...ctx.diffCdpMetrics(before, after),
      };
    },
  },
  {
    id: "eng-pointer-coords",
    kind: "interact",
    readyAt: () =>
      document
        .querySelector('[data-testid="engineering-status-cursor-coords"]')
        ?.checkVisibility()
        ? performance.now()
        : 0,
    interact: async (page, ctx) => {
      await page.waitForLoadState("networkidle", { timeout: 60_000 });
      // Warm up one move so initial focus/hover state settles before counting layouts
      const canvas = page.locator("canvas.excalidraw__canvas.interactive");
      const box = await canvas.boundingBox();
      if (!box) {
        throw new Error("Interactive canvas bounding box unavailable");
      }
      await page.mouse.move(
        box.x + box.width * 0.25,
        box.y + box.height * 0.25,
      );
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          ),
      );

      const before = await ctx.readCdpMetrics();
      const frames = await page.evaluate(
        ({ count, isDrag }) => {
          return (async () => {
            const c = document.querySelector(
              "canvas.excalidraw__canvas.interactive",
            );
            const { left, top, width, height } = c.getBoundingClientRect();
            const nextFrame = () =>
              new Promise((resolve) => requestAnimationFrame(resolve));
            const afterRendering = () =>
              new Promise((resolve) => {
                const channel = new MessageChannel();
                channel.port1.onmessage = () => resolve(performance.now());
                channel.port2.postMessage(null);
              });
            const work = [];
            const intervals = [];
            let frameStart = await nextFrame();
            for (let i = 0; i < count; i++) {
              const t = i / Math.max(1, count - 1);
              c.dispatchEvent(
                new PointerEvent("pointermove", {
                  bubbles: true,
                  cancelable: true,
                  pointerType: "mouse",
                  pointerId: 1,
                  isPrimary: true,
                  buttons: isDrag ? 1 : 0,
                  clientX: left + width * (0.15 + 0.7 * ((t * 3) % 1)),
                  clientY: top + height * (0.15 + 0.7 * t),
                }),
              );
              work.push((await afterRendering()) - frameStart);
              const nextFrameStart = await nextFrame();
              intervals.push(nextFrameStart - frameStart);
              frameStart = nextFrameStart;
            }
            return { work, intervals };
          })();
        },
        { count: 200, isDrag: false },
      );
      const after = await ctx.readCdpMetrics();
      return {
        ...getFrameMetrics(frames),
        ...ctx.diffCdpMetrics(before, after),
      };
    },
  },
  {
    id: "eng-symbol-drag",
    kind: "interact",
    scene: ENGINEERING_LARGE_SCENE,
    readyAt: () => (window.__perf.staticDraws > 0 ? performance.now() : 0),
    interact: async (page, ctx) => {
      await page.waitForLoadState("networkidle", { timeout: 60_000 });
      await selectEngineeringSymbol(page, "electrical", "resistor");
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          ),
      );

      const before = await ctx.readCdpMetrics();
      const frames = await page.evaluate(runPointerSweep, {
        count: 120,
        isDrag: true,
      });
      const after = await ctx.readCdpMetrics();
      return {
        ...getFrameMetrics(frames),
        ...ctx.diffCdpMetrics(before, after),
      };
    },
  },
  {
    id: "eng-latex-render",
    kind: "interact",
    readyAt: () =>
      document.querySelector(".welcome-screen-center")?.checkVisibility()
        ? performance.now()
        : 0,
    interact: async (page, ctx) => {
      await page.waitForLoadState("networkidle", { timeout: 60_000 });
      const netBefore = ctx.snapshotNetwork();
      const longTasksBefore = await page.evaluate(
        () => window.__perf.longTasks.length,
      );
      const cdpBefore = await ctx.readCdpMetrics();

      // Cold render: includes MathJax lazy chunk fetch + liteAdaptor + SVG decode
      const coldStart = await page.evaluate(() => performance.now());
      await openLatexDialog(page, 400, 320);
      await page.waitForFunction(
        () => {
          const img = document.querySelector(
            '[data-testid="latex-preview"] img',
          );
          return Boolean(img && img.complete && img.naturalWidth > 0);
        },
        undefined,
        { timeout: 60_000 },
      );
      const drawsBeforeSubmit = await page.evaluate(
        () => window.__perf.staticDraws,
      );
      await page.locator('[data-testid="latex-submit-btn"]').click();
      await page.locator('[data-testid="latex-input"]').waitFor({
        state: "hidden",
        timeout: 30_000,
      });
      await page.waitForFunction(
        (prev) => window.__perf.staticDraws > prev,
        drawsBeforeSubmit,
        { timeout: 30_000 },
      );
      const coldEnd = await page.evaluate(() => performance.now());
      const coldRenderMs = coldEnd - coldStart;
      const netAfterCold = ctx.snapshotNetwork();

      // Warm renders: 10 distinct equations submitted back-to-back
      const warmDurations = [];
      for (let i = 0; i < LATEX_EQUATIONS.length; i++) {
        const col = i % 5;
        const row = Math.floor(i / 5);
        await openLatexDialog(page, 220 + col * 180, 220 + row * 160);
        const input = page.locator('[data-testid="latex-input"]');
        const submit = page.locator('[data-testid="latex-submit-btn"]');
        const prevDraws = await page.evaluate(() => window.__perf.staticDraws);

        const t0 = await page.evaluate(() => performance.now());
        await input.fill(LATEX_EQUATIONS[i]);
        await submit.click();
        await input.waitFor({ state: "hidden", timeout: 30_000 });
        await page.waitForFunction(
          (prev) => window.__perf.staticDraws > prev,
          prevDraws,
          { timeout: 30_000 },
        );
        const t1 = await page.evaluate(() => performance.now());
        warmDurations.push(t1 - t0);
      }

      const cdpAfter = await ctx.readCdpMetrics();
      const longTasksAfter = await page.evaluate(
        () => window.__perf.longTasks.length,
      );
      const sortedWarm = [...warmDurations].sort((a, b) => a - b);
      const warmRenderMean =
        warmDurations.reduce((sum, d) => sum + d, 0) / warmDurations.length;
      const warmRenderP95 =
        sortedWarm[
          Math.min(sortedWarm.length - 1, Math.floor(0.95 * sortedWarm.length))
        ];

      return {
        coldRenderMs,
        warmRenderMean,
        warmRenderP95,
        jsBytes: Math.max(0, netAfterCold.jsBytes - netBefore.jsBytes),
        longTasks: longTasksAfter - longTasksBefore,
        ...ctx.diffCdpMetrics(cdpBefore, cdpAfter),
      };
    },
  },
  {
    id: "eng-mermaid-pid",
    kind: "interact",
    readyAt: () =>
      document.querySelector(".welcome-screen-center")?.checkVisibility()
        ? performance.now()
        : 0,
    interact: async (page, ctx) => {
      await page.waitForLoadState("networkidle", { timeout: 60_000 });

      // Open Mermaid to Excalidraw dialog via Command Palette
      const mod = process.platform === "darwin" ? "Meta" : "Control";
      await page.keyboard.press(`${mod}+/`);
      const paletteInput = page.locator(".command-palette-dialog input");
      await paletteInput.first().waitFor({ state: "visible", timeout: 10_000 });
      await paletteInput.first().fill("Mermaid");
      const mermaidItem = page
        .locator(".command-palette-dialog .command-item")
        .filter({ hasText: /Mermaid to Excalidraw/i })
        .first();
      await mermaidItem.waitFor({ state: "visible", timeout: 10_000 });
      await mermaidItem.click();

      // Wait for either CodeMirror (.cm-content) or fallback textarea
      const editor = page.locator(
        ".ttd-dialog .cm-content, textarea.ttd-dialog-input",
      );
      await editor.first().waitFor({ state: "visible", timeout: 30_000 });

      const longTasksBefore = await page.evaluate(
        () => window.__perf.longTasks.length,
      );
      const cdpBefore = await ctx.readCdpMetrics();
      const drawsBefore = await page.evaluate(() => window.__perf.staticDraws);

      const start = await page.evaluate(() => performance.now());
      const isTextarea = await page
        .locator("textarea.ttd-dialog-input")
        .isVisible()
        .catch(() => false);
      if (isTextarea) {
        await page
          .locator("textarea.ttd-dialog-input")
          .fill(MERMAID_PID_SAMPLE);
      } else {
        const cm = page.locator(".ttd-dialog .cm-content").first();
        await cm.click();
        await page.keyboard.press(`${mod}+a`);
        await page.keyboard.insertText(MERMAID_PID_SAMPLE);
      }

      // Wait until preview rendered without error and Insert button is visible
      const insertBtn = page
        .locator(".ttd-dialog button")
        .filter({ hasText: /Insert/i })
        .first();
      await insertBtn.waitFor({ state: "visible", timeout: 30_000 });
      await page.waitForFunction(
        () => {
          const dialog = document.querySelector(".ttd-dialog");
          if (!dialog) {
            return false;
          }
          const error = dialog.querySelector(
            '[data-testid="ttd-dialog-output-error"], [data-testid="ttd-dialog-output-load-error"]',
          );
          if (error) {
            throw new Error(
              `Mermaid render error: ${(error.textContent || "")
                .trim()
                .slice(0, 120)}`,
            );
          }
          const canvas = dialog.querySelector(
            ".ttd-dialog-output-canvas-content canvas",
          );
          return Boolean(canvas && canvas.width > 0 && canvas.height > 0);
        },
        undefined,
        { timeout: 60_000 },
      );

      await insertBtn.click();
      await page.locator(".ttd-dialog").waitFor({
        state: "hidden",
        timeout: 30_000,
      });
      await page.waitForFunction(
        (prev) => window.__perf.staticDraws > prev,
        drawsBefore,
        { timeout: 30_000 },
      );
      const end = await page.evaluate(() => performance.now());
      const cdpAfter = await ctx.readCdpMetrics();
      const longTasksAfter = await page.evaluate(
        () => window.__perf.longTasks.length,
      );

      return {
        importMs: end - start,
        longTasks: longTasksAfter - longTasksBefore,
        ...ctx.diffCdpMetrics(cdpBefore, cdpAfter),
      };
    },
  },
  {
    id: "eng-png-export",
    kind: "interact",
    scene: ENGINEERING_LARGE_SCENE,
    initScript: () => {
      // Force browser-fs-access to use `<a download>` instead of the native
      // File System Access picker so headless downloads work deterministically.
      try {
        delete self.showOpenFilePicker;
        delete self.showSaveFilePicker;
      } catch {
        Object.defineProperty(self, "showOpenFilePicker", {
          value: undefined,
          configurable: true,
        });
        Object.defineProperty(self, "showSaveFilePicker", {
          value: undefined,
          configurable: true,
        });
      }
    },
    readyAt: () => (window.__perf.staticDraws > 0 ? performance.now() : 0),
    interact: async (page, ctx) => {
      await page.waitForLoadState("networkidle", { timeout: 60_000 });

      // Unmeasured setup: insert 2 LaTeX SVG image elements into the scene
      for (let i = 0; i < 2; i++) {
        await openLatexDialog(page, 500 + i * 220, 360);
        const input = page.locator('[data-testid="latex-input"]');
        await input.fill(LATEX_EQUATIONS[i]);
        const prevDraws = await page.evaluate(() => window.__perf.staticDraws);
        await page.locator('[data-testid="latex-submit-btn"]').click();
        await input.waitFor({ state: "hidden", timeout: 30_000 });
        await page.waitForFunction(
          (prev) => window.__perf.staticDraws > prev,
          prevDraws,
          { timeout: 30_000 },
        );
      }

      // Deselect the inserted LaTeX element so PNG export captures the entire scene
      await page.keyboard.press("Escape");
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          ),
      );

      // Open Image Export dialog
      const mod = process.platform === "darwin" ? "Meta" : "Control";
      await page.keyboard.press(`${mod}+Shift+e`);
      const exportBtn = page.locator(".PngExportButton").first();
      await exportBtn.waitFor({ state: "visible", timeout: 30_000 });
      await page
        .locator('[data-testid="image-export-dimensions"]')
        .waitFor({ state: "visible", timeout: 30_000 });
      const dimsText = (
        await page
          .locator('[data-testid="image-export-dimensions"]')
          .textContent()
      )?.trim();
      const dimMatch = dimsText?.match(/(\d[\d,]*)\s*[×x]\s*(\d[\d,]*)/i);
      const exportW = dimMatch ? Number(dimMatch[1].replace(/,/g, "")) : 0;
      const exportH = dimMatch ? Number(dimMatch[2].replace(/,/g, "")) : 0;
      if (Math.max(exportW, exportH) <= 4096) {
        throw new Error(
          `Expected tiled PNG export (> 4096 px), got "${dimsText}"`,
        );
      }

      // Start rAF monitor during export
      await page.evaluate(() => {
        const state = { active: true, work: [], intervals: [] };
        window.__perfExport = state;
        const nextFrame = () =>
          new Promise((resolve) => requestAnimationFrame(resolve));
        const afterRendering = () =>
          new Promise((resolve) => {
            const channel = new MessageChannel();
            channel.port1.onmessage = () => resolve(performance.now());
            channel.port2.postMessage(null);
          });
        (async () => {
          let frameStart = await nextFrame();
          while (state.active) {
            state.work.push((await afterRendering()) - frameStart);
            const nextStart = await nextFrame();
            state.intervals.push(nextStart - frameStart);
            frameStart = nextStart;
          }
        })();
      });

      const cdpBefore = await ctx.readCdpMetrics();
      const start = await page.evaluate(() => performance.now());
      const downloadPromise = page.waitForEvent("download", {
        timeout: 60_000,
      });
      await exportBtn.click();
      const download = await downloadPromise;
      const filePath = await download.path();
      const end = await page.evaluate(() => performance.now());
      const cdpAfter = await ctx.readCdpMetrics();

      const frames = await page.evaluate(() => {
        const state = window.__perfExport;
        state.active = false;
        return { work: state.work, intervals: state.intervals };
      });

      if (!filePath) {
        throw new Error("PNG export download produced no file");
      }
      const stats = fs.statSync(filePath);
      if (!stats.size) {
        throw new Error("PNG export download was empty");
      }

      const frameMetrics = frames.work.length
        ? getFrameMetrics(frames)
        : { frameMean: 0, frameP95: 0, longFrames: 0 };

      return {
        exportMs: end - start,
        frameMean: frameMetrics.frameMean,
        frameP95: frameMetrics.frameP95,
        longFrames: frameMetrics.longFrames,
        ...ctx.diffCdpMetrics(cdpBefore, cdpAfter),
      };
    },
  },
];
