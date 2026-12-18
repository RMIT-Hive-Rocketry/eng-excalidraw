#!/usr/bin/env node

/**
 * Standalone engineering performance harness for eng-excalidraw (Playwright + CDP).
 *
 * Intentionally separate from upstream `scripts/stats/perf.mjs` and `post.mjs`
 * so `upstream/master` merges stay conflict-free.
 *
 * Examples:
 *   pnpm perf:eng --iterations 1
 *   pnpm perf:eng --open
 *   pnpm perf:eng --scenario eng-pan-zoom --trace /tmp/perf-traces
 *   pnpm perf:compare --base master --iterations 4 --check-budgets
 *   pnpm perf:compare --base <sha> --scenario eng-editor-load --markdown perf.md
 */

import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { setTimeout as sleep } from "node:timers/promises";

import { chromium } from "playwright";

import {
  ENGINEERING_SCENARIOS,
  PERF_ENVIRONMENT,
  STORAGE_KEYS,
} from "./scenarios/engineering.mjs";

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const DEFAULT_BUDGETS_PATH = path.join(
  REPO_ROOT,
  "scripts/stats/perf-budgets.json",
);

const { values: args } = parseArgs({
  options: {
    url: { type: "string" },
    iterations: { type: "string", default: "5" },
    out: { type: "string" },
    markdown: { type: "string" },
    compare: { type: "boolean", default: false },
    base: { type: "string", default: "master" },
    scenario: { type: "string" },
    trace: { type: "string" },
    channel: { type: "string" },
    open: { type: "boolean", default: false },
    "check-budgets": { type: "boolean", default: false },
    budgets: { type: "string" },
  },
});

const withoutSlash = (url) => url.replace(/\/$/, "");
const rawIterations = Number(args.iterations);
if (!Number.isFinite(rawIterations) || rawIterations < 1) {
  console.error(`Invalid --iterations value: ${args.iterations}`);
  process.exit(1);
}
const ITERATIONS = args.compare
  ? Math.ceil(rawIterations / 2) * 2
  : Math.round(rawIterations);

const LOAD_TIMEOUT_MS = 60_000;
const PAINT_SETTLE_MS = 1_000;
const BETWEEN_LOADS_MS = 1_000;

const BLOCKED_URLS = [
  "https://*.simpleanalyticscdn.com/**",
  "https://*.sentry.io/**",
  "https://sentry.io/**",
];

const TRACE_CATEGORIES = [
  "devtools.timeline",
  "disabled-by-default-devtools.timeline",
  "v8.execute",
  "blink.user_timing",
  "latencyInfo",
];

const METRIC_UNITS = {
  ready: "ms",
  ttfb: "ms",
  fcp: "ms",
  lcp: "ms",
  tbt: "ms",
  cls: "score",
  jsBytes: "bytes",
  transferBytes: "bytes",
  requests: "count",
  staticDraws: "count",
  frameMean: "ms",
  frameP95: "ms",
  longFrames: "count",
  coldRenderMs: "ms",
  warmRenderMean: "ms",
  warmRenderP95: "ms",
  importMs: "ms",
  exportMs: "ms",
  longTasks: "count",
  layoutCount: "count",
  recalcStyleCount: "count",
  layoutDurationMs: "ms",
  scriptDurationMs: "ms",
  jsHeapDelta: "bytes",
};

function installPageObservers() {
  const state = { lcp: 0, cls: 0, longTasks: [], staticDraws: 0 };
  window.__perf = state;

  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      state.lcp = entry.startTime;
    }
  }).observe({ type: "largest-contentful-paint", buffered: true });

  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (!entry.hadRecentInput) {
        state.cls += entry.value;
      }
    }
  }).observe({ type: "layout-shift", buffered: true });

  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      state.longTasks.push({
        start: entry.startTime,
        duration: entry.duration,
      });
    }
  }).observe({ type: "longtask", buffered: true });

  const context = CanvasRenderingContext2D.prototype;
  for (const method of ["drawImage", "fill", "stroke", "fillText"]) {
    const draw = context[method];
    context[method] = function (...drawArgs) {
      if (this.canvas.classList.contains("static")) {
        state.staticDraws += 1;
      }
      return draw.apply(this, drawArgs);
    };
  }
}

async function trackNetwork(cdp) {
  const resourceTypes = new Map();
  const counters = { requests: 0, transferBytes: 0, jsBytes: 0 };

  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: PERF_ENVIRONMENT.network.latencyMs,
    downloadThroughput: (PERF_ENVIRONMENT.network.downloadKbps * 1024) / 8,
    uploadThroughput: (PERF_ENVIRONMENT.network.uploadKbps * 1024) / 8,
  });

  cdp.on("Network.responseReceived", ({ requestId, type }) => {
    resourceTypes.set(requestId, type);
  });
  cdp.on("Network.loadingFinished", ({ requestId, encodedDataLength }) => {
    counters.requests += 1;
    counters.transferBytes += encodedDataLength;
    if (resourceTypes.get(requestId) === "Script") {
      counters.jsBytes += encodedDataLength;
    }
  });

  return { snapshot: () => ({ ...counters }) };
}

async function readCdpMetrics(cdp) {
  const { metrics } = await cdp.send("Performance.getMetrics");
  const map = new Map(metrics.map(({ name, value }) => [name, value]));
  return {
    layoutCount: map.get("LayoutCount") ?? 0,
    recalcStyleCount: map.get("RecalcStyleCount") ?? 0,
    layoutDurationMs: (map.get("LayoutDuration") ?? 0) * 1000,
    scriptDurationMs: (map.get("ScriptDuration") ?? 0) * 1000,
    jsHeapUsedBytes: map.get("JSHeapUsedSize") ?? 0,
  };
}

function diffCdpMetrics(before, after) {
  return {
    layoutCount: Math.max(
      0,
      Math.round(after.layoutCount - before.layoutCount),
    ),
    recalcStyleCount: Math.max(
      0,
      Math.round(after.recalcStyleCount - before.recalcStyleCount),
    ),
    layoutDurationMs: Math.max(
      0,
      after.layoutDurationMs - before.layoutDurationMs,
    ),
    scriptDurationMs: Math.max(
      0,
      after.scriptDurationMs - before.scriptDurationMs,
    ),
    jsHeapDelta: Math.round(after.jsHeapUsedBytes - before.jsHeapUsedBytes),
  };
}

async function waitForReady(page, readyAt) {
  const handle = await page.waitForFunction(readyAt, undefined, {
    timeout: LOAD_TIMEOUT_MS,
  });
  return handle.jsonValue();
}

function readPageMetrics(page, until) {
  return page.evaluate((untilTime) => {
    const { __perf: state } = window;
    const [navigation] = performance.getEntriesByType("navigation");
    const fcp = performance.getEntriesByName("first-contentful-paint")[0]
      ?.startTime;
    const tbt = state.longTasks
      .filter(({ start }) => start >= (fcp ?? 0) && start < untilTime)
      .reduce((sum, { duration }) => sum + Math.max(0, duration - 50), 0);

    return {
      ttfb: navigation?.responseStart,
      fcp,
      lcp: state.lcp || undefined,
      cls: state.cls,
      tbt,
      staticDraws: state.staticDraws,
    };
  }, until);
}

async function startTracing(cdp) {
  const traceEvents = [];
  const onData = ({ value }) => {
    traceEvents.push(...value);
  };
  let resolveComplete;
  const complete = new Promise((resolve) => {
    resolveComplete = resolve;
  });
  const onComplete = () => resolveComplete();

  cdp.on("Tracing.dataCollected", onData);
  cdp.on("Tracing.tracingComplete", onComplete);

  await cdp.send("Tracing.start", {
    categories: TRACE_CATEGORIES.join(","),
    transferMode: "ReportEvents",
  });

  return async (tracePath) => {
    await cdp.send("Tracing.end");
    await complete;
    cdp.off("Tracing.dataCollected", onData);
    cdp.off("Tracing.tracingComplete", onComplete);
    fs.mkdirSync(path.dirname(tracePath), { recursive: true });
    fs.writeFileSync(tracePath, JSON.stringify({ traceEvents }));
  };
}

async function measureOnce(browser, scenario, appUrl, tracePath = null) {
  const context = await browser.newContext({
    viewport: PERF_ENVIRONMENT.viewport,
    serviceWorkers: "block",
    acceptDownloads: true,
  });

  try {
    for (const url of BLOCKED_URLS) {
      await context.route(url, (route) => route.abort());
    }
    await context.addInitScript(installPageObservers);
    if (scenario.initScript) {
      await context.addInitScript(scenario.initScript);
    }
    if (scenario.scene) {
      await context.addInitScript(
        ({ keys, elements, appState }) => {
          localStorage.setItem(keys.elements, elements);
          localStorage.setItem(keys.appState, appState);
        },
        {
          keys: STORAGE_KEYS,
          elements: JSON.stringify(scenario.scene.elements),
          appState: JSON.stringify(scenario.scene.appState),
        },
      );
    }

    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send("Performance.enable");
    const network = await trackNetwork(cdp);

    let stopTrace = null;
    if (tracePath && scenario.kind === "load") {
      stopTrace = await startTracing(cdp);
    }

    const cdpBeforeLoad = await readCdpMetrics(cdp);
    await page.goto(appUrl, { timeout: LOAD_TIMEOUT_MS, waitUntil: "commit" });
    const ready = await waitForReady(page, scenario.readyAt);
    const transferred = network.snapshot();
    await page.waitForTimeout(PAINT_SETTLE_MS);
    const cdpAfterLoad = await readCdpMetrics(cdp);

    const buildSha = await page.evaluate(
      () => window.__EXCALIDRAW_SHA__ ?? null,
    );
    const validBuildSha = /^[0-9a-f]{7,40}$/.test(buildSha ?? "")
      ? buildSha
      : null;

    if (scenario.interact) {
      if (tracePath) {
        stopTrace = await startTracing(cdp);
      }
      const metrics = await scenario.interact(page, {
        readCdpMetrics: () => readCdpMetrics(cdp),
        diffCdpMetrics,
        snapshotNetwork: () => network.snapshot(),
      });
      if (stopTrace) {
        await stopTrace(tracePath);
      }
      return { metrics, buildSha: validBuildSha };
    }

    if (stopTrace) {
      await stopTrace(tracePath);
    }

    return {
      metrics: {
        ready,
        ...(await readPageMetrics(page, ready)),
        ...transferred,
        ...diffCdpMetrics(cdpBeforeLoad, cdpAfterLoad),
      },
      buildSha: validBuildSha,
    };
  } finally {
    await context.close();
  }
}

const getFreePort = () =>
  new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

const git = (...gitArgs) =>
  execFileSync("git", gitArgs, { cwd: REPO_ROOT, encoding: "utf8" }).trim();

function runQuietly(command, commandArgs, options, failure) {
  try {
    execFileSync(command, commandArgs, {
      ...options,
      stdio: "pipe",
      maxBuffer: 256 * 1024 * 1024,
    });
  } catch (error) {
    console.error(
      String(error.stderr ?? error)
        .trim()
        .split("\n")
        .slice(-20)
        .join("\n"),
    );
    throw new Error(failure);
  }
}

function getThisCheckout() {
  const sha = git("rev-parse", "HEAD");
  const dirty = git("status", "--porcelain", "--", ":(exclude)worktree-*");
  return {
    dir: REPO_ROOT,
    sha,
    label: `this checkout (${sha.slice(0, 7)}${
      dirty ? " + uncommitted changes" : ""
    })`,
  };
}

function checkOut(revision) {
  const sha = git("rev-parse", "--verify", `${revision}^{commit}`);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "eng-excalidraw-perf-"));
  const dir = path.join(tmpDir, "excalidraw");
  const label = sha.startsWith(revision)
    ? sha.slice(0, 7)
    : `${revision} (${sha.slice(0, 7)})`;

  console.info(`Checking out ${label} and installing dependencies…`);
  process.on("exit", () => {
    try {
      execFileSync("git", ["worktree", "remove", "--force", dir], {
        cwd: REPO_ROOT,
        stdio: "ignore",
      });
    } catch {
      // worktree was not created or already removed
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  git("worktree", "add", "--quiet", "--detach", dir, sha);
  const packageManager = fs.existsSync(path.join(dir, "pnpm-lock.yaml"))
    ? "pnpm"
    : "yarn";
  runQuietly(
    packageManager,
    ["install", "--frozen-lockfile", "--prefer-offline"],
    { cwd: dir, env: { ...process.env, HUSKY: "0" } },
    `Installing dependencies for ${label} failed`,
  );

  return { dir, sha, label };
}

async function serveLocalBuild({ dir, sha, label }) {
  const appDir = path.join(dir, "excalidraw-app");
  const vite = path.join(dir, "node_modules/vite/bin/vite.js");

  console.info(`Building ${label}…`);
  runQuietly(
    process.execPath,
    [vite, "build"],
    {
      cwd: appDir,
      env: {
        ...process.env,
        VITE_APP_GIT_SHA: sha,
        VITE_APP_ENABLE_TRACKING: "false",
        VITE_APP_ENABLE_ESLINT: "false",
      },
    },
    `Building ${label} failed (\`pnpm build:app\` shows why)`,
  );

  const port = await getFreePort();
  const previewArgs = [
    vite,
    "preview",
    "--port",
    String(port),
    "--strictPort",
    args.open ? "--open" : "--no-open",
  ];
  const previewEnv = args.open
    ? process.env
    : { ...process.env, BROWSER: "none" };
  const server = spawn(process.execPath, previewArgs, {
    cwd: appDir,
    env: previewEnv,
    stdio: "ignore",
  });
  process.on("exit", () => server.kill());
  const url = `http://localhost:${port}`;
  for (let attempt = 0; ; attempt++) {
    const isUp = await fetch(url)
      .then((response) => response.ok)
      .catch(() => false);
    if (isUp) {
      return { url, stop: () => server.kill() };
    }
    if (attempt > 60 || server.exitCode !== null) {
      server.kill();
      throw new Error("`vite preview` did not start");
    }
    await sleep(500);
  }
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => process.exit(1));
}

const quantile = (sorted, q) => {
  const position = (sorted.length - 1) * q;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
};

const summarize = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return {
    median: quantile(sorted, 0.5),
    p25: quantile(sorted, 0.25),
    p75: quantile(sorted, 0.75),
  };
};

const median = (values) =>
  quantile(
    [...values].sort((a, b) => a - b),
    0.5,
  );

function mannWhitneyP(a, b) {
  const ranked = [
    ...a.map((value) => ({ value, inA: true })),
    ...b.map((value) => ({ value, inA: false })),
  ].sort((x, y) => x.value - y.value);
  let rankSumA = 0;
  for (let i = 0; i < ranked.length; ) {
    let j = i;
    while (j + 1 < ranked.length && ranked[j + 1].value === ranked[i].value) {
      j++;
    }
    const rank = (i + j + 2) / 2;
    for (let k = i; k <= j; k++) {
      if (ranked[k].inA) {
        rankSumA += rank;
      }
    }
    i = j + 1;
  }
  const m = a.length;
  const n = b.length;
  const uA = rankSumA - (m * (m + 1)) / 2;
  const u = Math.floor(Math.min(uA, m * n - uA));

  const memo = new Map();
  const count = (value, remM, remN) => {
    if (value < 0) {
      return 0;
    }
    if (!remM || !remN) {
      return value === 0 ? 1 : 0;
    }
    const key = `${value},${remM},${remN}`;
    if (!memo.has(key)) {
      memo.set(
        key,
        count(value - remN, remM - 1, remN) + count(value, remM, remN - 1),
      );
    }
    return memo.get(key);
  };
  let atMost = 0;
  for (let value = 0; value <= u; value++) {
    atMost += count(value, m, n);
  }
  let arrangements = 1;
  for (let i = 1; i <= m; i++) {
    arrangements = (arrangements * (n + i)) / i;
  }
  return Math.min(1, (2 * atMost) / arrangements);
}

function getVerdict(baseValues, nextValues, alpha = 0.05) {
  const isConstant = (values) => values.every((value) => value === values[0]);
  const direction = Math.sign(median(nextValues) - median(baseValues));
  const p =
    isConstant(baseValues) && isConstant(nextValues)
      ? direction
        ? 0
        : 1
      : mannWhitneyP(baseValues, nextValues);
  return {
    p,
    verdict:
      p < alpha && direction ? (direction > 0 ? "worse" : "better") : "~",
  };
}

function compareTargets(scenarios, base, next, alpha = 0.05) {
  const rows = [];
  for (const scenario of scenarios) {
    const failed = (t) =>
      t.samples.filter((s) => s.scenario === scenario.id && s.error).length;
    for (const [metric, unit] of Object.entries(METRIC_UNITS)) {
      const values = (t) =>
        t.samples.flatMap((sample) =>
          sample.scenario === scenario.id &&
          !sample.error &&
          typeof sample.metrics[metric] === "number"
            ? [sample.metrics[metric]]
            : [],
        );
      const baseValues = values(base);
      const nextValues = values(next);
      if (!baseValues.length || !nextValues.length) {
        continue;
      }
      const baseStats = summarize(baseValues);
      const nextStats = summarize(nextValues);
      const delta = nextStats.median - baseStats.median;
      rows.push({
        scenario: scenario.id,
        metric,
        unit,
        base: baseStats,
        next: nextStats,
        delta,
        deltaPercent: baseStats.median
          ? (delta / baseStats.median) * 100
          : null,
        ...getVerdict(baseValues, nextValues, alpha),
        baseFailed: failed(base),
        nextFailed: failed(next),
      });
    }
  }
  return rows;
}

function summarizeSingleTarget(scenarios, single) {
  const rows = [];
  for (const scenario of scenarios) {
    const failed = single.samples.filter(
      (s) => s.scenario === scenario.id && s.error,
    ).length;
    for (const [metric, unit] of Object.entries(METRIC_UNITS)) {
      const values = single.samples.flatMap((sample) =>
        sample.scenario === scenario.id &&
        !sample.error &&
        typeof sample.metrics[metric] === "number"
          ? [sample.metrics[metric]]
          : [],
      );
      if (!values.length) {
        continue;
      }
      rows.push({
        scenario: scenario.id,
        metric,
        unit,
        stats: summarize(values),
        failed,
      });
    }
  }
  return rows;
}

const formatValue = (value, unit) =>
  unit === "ms"
    ? `${
        Math.abs(value) < 100
          ? value.toFixed(1)
          : Math.round(value).toLocaleString("en")
      } ms`
    : unit === "bytes"
    ? `${(value / 1024).toLocaleString("en", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      })} KiB`
    : unit === "score"
    ? value.toFixed(3)
    : String(Math.round(value * 10) / 10);

const formatSigned = (value, format) =>
  `${value > 0 ? "+" : value < 0 ? "−" : "±"}${format(Math.abs(value))}`;

const VERDICT_COLORS = { worse: 31, better: 32 };

function printComparison(rows) {
  const color = (text, verdict) =>
    process.stdout.isTTY && VERDICT_COLORS[verdict]
      ? `\x1b[${VERDICT_COLORS[verdict]}m${text}\x1b[0m`
      : text;
  const header = [
    "Scenario",
    "Metric",
    "Base",
    "New",
    "Change",
    "Change %",
    "Base p25–p75",
    "New p25–p75",
    "p",
    "",
  ];
  const lines = rows.map((row, index) => [
    index && rows[index - 1].scenario === row.scenario ? "" : row.scenario,
    row.metric,
    formatValue(row.base.median, row.unit),
    formatValue(row.next.median, row.unit),
    formatSigned(row.delta, (v) => formatValue(v, row.unit)),
    row.deltaPercent === null
      ? "—"
      : formatSigned(row.deltaPercent, (v) => `${v.toFixed(1)} %`),
    `${formatValue(row.base.p25, row.unit)} – ${formatValue(
      row.base.p75,
      row.unit,
    )}`,
    `${formatValue(row.next.p25, row.unit)} – ${formatValue(
      row.next.p75,
      row.unit,
    )}`,
    row.p < 0.001 ? "<0.001" : row.p.toFixed(3),
    row.verdict,
  ]);
  const widths = header.map((title, col) =>
    Math.max(title.length, ...lines.map((line) => line[col].length)),
  );
  const pad = (cell, col) =>
    col < 2 || col === header.length - 1
      ? cell.padEnd(widths[col])
      : cell.padStart(widths[col]);

  console.info(header.map(pad).join("  "));
  console.info(widths.map((w) => "─".repeat(w)).join("  "));
  rows.forEach((row, idx) =>
    console.info(color(lines[idx].map(pad).join("  "), row.verdict)),
  );
}

function printSingleSummary(rows) {
  const header = ["Scenario", "Metric", "Median", "p25–p75"];
  const lines = rows.map((row, idx) => [
    idx && rows[idx - 1].scenario === row.scenario ? "" : row.scenario,
    row.metric,
    formatValue(row.stats.median, row.unit),
    `${formatValue(row.stats.p25, row.unit)} – ${formatValue(
      row.stats.p75,
      row.unit,
    )}`,
  ]);
  const widths = header.map((title, col) =>
    Math.max(title.length, ...lines.map((line) => line[col].length)),
  );
  const pad = (cell, col) =>
    col < 2 ? cell.padEnd(widths[col]) : cell.padStart(widths[col]);

  console.info(header.map(pad).join("  "));
  console.info(widths.map((w) => "─".repeat(w)).join("  "));
  lines.forEach((line) => console.info(line.map(pad).join("  ")));
}

function toCsv(rows) {
  const columns = [
    "scenario",
    "metric",
    "unit",
    "base_median",
    "base_p25",
    "base_p75",
    "new_median",
    "new_p25",
    "new_p75",
    "change",
    "change_percent",
    "p_value",
    "verdict",
    "base_failed",
    "new_failed",
  ];
  return [
    columns.join(","),
    ...rows.map((row) =>
      [
        row.scenario,
        row.metric,
        row.unit,
        row.base.median,
        row.base.p25,
        row.base.p75,
        row.next.median,
        row.next.p25,
        row.next.p75,
        row.delta,
        row.deltaPercent ?? "",
        row.p,
        row.verdict,
        row.baseFailed,
        row.nextFailed,
      ].join(","),
    ),
  ].join("\n");
}

function evaluateBudgets(budgets, scenarios, next, compareRows) {
  const failures = [];
  const warnings = [];
  const det = budgets.deterministic ?? {};
  const maxFailed = det.maxFailedSamples ?? 0;

  for (const scenario of scenarios) {
    const failedCount = next.samples.filter(
      (s) => s.scenario === scenario.id && s.error,
    ).length;
    if (failedCount > maxFailed) {
      failures.push(
        `${scenario.id}: ${failedCount} failed sample(s) (max ${maxFailed})`,
      );
    }

    const absRules = det.absolute?.[scenario.id] ?? {};
    for (const [metric, rule] of Object.entries(absRules)) {
      const values = next.samples.flatMap((s) =>
        s.scenario === scenario.id &&
        !s.error &&
        typeof s.metrics[metric] === "number"
          ? [s.metrics[metric]]
          : [],
      );
      if (!values.length) {
        continue;
      }
      const maxObserved = Math.max(...values);
      if (typeof rule.max === "number" && maxObserved > rule.max) {
        failures.push(
          `${scenario.id}.${metric}: observed ${maxObserved} > max ${rule.max}`,
        );
      }
    }
  }

  if (compareRows) {
    for (const [scenarioId, rules] of Object.entries(det.relative ?? {})) {
      for (const [metric, rule] of Object.entries(rules)) {
        const row = compareRows.find(
          (r) => r.scenario === scenarioId && r.metric === metric,
        );
        if (!row || row.deltaPercent === null) {
          continue;
        }
        if (
          typeof rule.maxPercentIncrease === "number" &&
          row.deltaPercent > rule.maxPercentIncrease
        ) {
          failures.push(
            `${scenarioId}.${metric}: +${row.deltaPercent.toFixed(
              1,
            )}% exceeds max +${rule.maxPercentIncrease}%`,
          );
        }
      }
    }

    const tw = budgets.timingWarnings ?? {};
    const warnMetrics = new Set(tw.metrics ?? []);
    const warnThreshold = tw.maxPercentIncrease ?? 15;
    for (const row of compareRows) {
      if (
        warnMetrics.has(row.metric) &&
        row.verdict === "worse" &&
        row.deltaPercent !== null &&
        row.deltaPercent > warnThreshold
      ) {
        warnings.push(
          `${row.scenario}.${row.metric}: +${row.deltaPercent.toFixed(1)}% (p=${
            row.p < 0.001 ? "<0.001" : row.p.toFixed(3)
          })`,
        );
      }
    }
  }

  return { failures, warnings };
}

function toMarkdown({ base, next, rows, singleRows, budgetResult }) {
  const lines = ["## Engineering Perf Report", ""];
  if (base) {
    lines.push(`- **Base**: ${base.label}`);
    lines.push(`- **New**: ${next.label}`);
  } else {
    lines.push(`- **Target**: ${next.label}`);
  }
  lines.push(`- **Iterations**: ${ITERATIONS}`);
  lines.push("");

  if (rows) {
    lines.push(
      "| Scenario | Metric | Base | New | Change | Change % | p | Verdict |",
    );
    lines.push("| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |");
    for (const row of rows) {
      lines.push(
        `| ${row.scenario} | \`${row.metric}\` | ${formatValue(
          row.base.median,
          row.unit,
        )} | ${formatValue(row.next.median, row.unit)} | ${formatSigned(
          row.delta,
          (v) => formatValue(v, row.unit),
        )} | ${
          row.deltaPercent === null
            ? "—"
            : formatSigned(row.deltaPercent, (v) => `${v.toFixed(1)} %`)
        } | ${row.p < 0.001 ? "<0.001" : row.p.toFixed(3)} | ${row.verdict} |`,
      );
    }
  } else if (singleRows) {
    lines.push("| Scenario | Metric | Median | p25–p75 |");
    lines.push("| --- | --- | ---: | ---: |");
    for (const row of singleRows) {
      lines.push(
        `| ${row.scenario} | \`${row.metric}\` | ${formatValue(
          row.stats.median,
          row.unit,
        )} | ${formatValue(row.stats.p25, row.unit)} – ${formatValue(
          row.stats.p75,
          row.unit,
        )} |`,
      );
    }
  }

  if (budgetResult) {
    lines.push("");
    if (budgetResult.failures.length) {
      lines.push("### Deterministic Budget Failures");
      for (const f of budgetResult.failures) {
        lines.push(`- ❌ ${f}`);
      }
    } else {
      lines.push("### Deterministic Budgets: ✅ All passed");
    }
    if (budgetResult.warnings.length) {
      lines.push("");
      lines.push("### Timing Warnings (informational)");
      for (const w of budgetResult.warnings) {
        lines.push(`- ⚠️ ${w}`);
      }
    }
  }

  return `${lines.join("\n")}\n`;
}

// Resolve scenarios
let scenarios = ENGINEERING_SCENARIOS;
if (args.scenario) {
  const requested = args.scenario
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const known = new Set(ENGINEERING_SCENARIOS.map(({ id }) => id));
  const unknown = requested.filter((id) => !known.has(id));
  if (unknown.length) {
    console.error(
      `Unknown scenario(s): ${unknown.join(", ")}. Available: ${[...known].join(
        ", ",
      )}`,
    );
    process.exit(1);
  }
  scenarios = ENGINEERING_SCENARIOS.filter(({ id }) => requested.includes(id));
}

const targetObj = (name, { url, label = url, commitSha = null }) => ({
  name,
  url,
  label,
  commitSha,
  samples: [],
  buildSha: null,
});

const stopServers = [];

async function localTarget(name, checkout) {
  const { url, stop } = await serveLocalBuild(checkout);
  stopServers.push(stop);
  return targetObj(name, {
    url,
    label: `${checkout.label} at ${url}`,
    commitSha: checkout.sha,
  });
}

const isUrl = (value) => /^https?:\/\//.test(value);

const targets = args.compare
  ? [
      isUrl(args.base)
        ? targetObj("base", { url: withoutSlash(args.base) })
        : await localTarget("base", checkOut(args.base)),
      args.url
        ? targetObj("new", { url: withoutSlash(args.url) })
        : await localTarget("new", getThisCheckout()),
    ]
  : [
      args.url
        ? targetObj(null, { url: withoutSlash(args.url) })
        : await localTarget(null, getThisCheckout()),
    ];

console.info(
  args.compare
    ? `Comparing ${targets[1].label} with ${targets[0].label} (${ITERATIONS} iterations each, alternating)…`
    : `Measuring ${targets[0].label} (${ITERATIONS} iterations per scenario)…`,
);

const launchOptions = args.channel
  ? { channel: args.channel }
  : fs.existsSync(chromium.executablePath())
  ? {}
  : (() => {
      console.info(
        "Bundled Playwright Chromium not found; falling back to system Chrome (channel: 'chrome').",
      );
      return { channel: "chrome" };
    })();

const browser = await chromium.launch(launchOptions);
const browserVersion = browser.version();

try {
  // Warm up browser once per target (unrecorded)
  for (const t of targets) {
    await measureOnce(browser, scenarios[0], t.url).catch(() => {});
  }
  for (const scenario of scenarios) {
    for (let iteration = 1; iteration <= ITERATIONS; iteration++) {
      const order = iteration % 2 ? targets : [...targets].reverse();
      for (const t of order) {
        const label = `${scenario.id}${
          t.name ? ` ${t.name}` : ""
        } #${iteration}`;
        const tracePath = args.trace
          ? path.join(
              args.trace,
              `${scenario.id}-${t.name ?? "single"}-iter${iteration}.json`,
            )
          : null;
        try {
          await sleep(BETWEEN_LOADS_MS);
          const load = await measureOnce(browser, scenario, t.url, tracePath);
          t.buildSha ??= load.buildSha;
          t.samples.push({
            scenario: scenario.id,
            iteration,
            metrics: load.metrics,
            error: null,
          });
          console.info(
            `  ${label}: ${JSON.stringify(
              Object.fromEntries(
                Object.entries(load.metrics).map(([k, v]) => [
                  k,
                  typeof v === "number" ? Math.round(v * 100) / 100 : v,
                ]),
              ),
            )}`,
          );
          if (tracePath) {
            console.info(`    trace: ${tracePath}`);
          }
        } catch (error) {
          const message = (
            error instanceof Error ? error.message : String(error)
          ).split("\n")[0];
          t.samples.push({
            scenario: scenario.id,
            iteration,
            metrics: {},
            error: message,
          });
          console.warn(`  ${label} FAILED: ${message}`);
        }
      }
    }
  }
} finally {
  await browser.close();
  stopServers.forEach((stop) => stop());
}

if (targets.some(({ samples }) => !samples.some(({ error }) => !error))) {
  console.error("Every sample failed for at least one target.");
  process.exit(1);
}

const budgetsPath = args.budgets ?? DEFAULT_BUDGETS_PATH;
const budgets = fs.existsSync(budgetsPath)
  ? JSON.parse(fs.readFileSync(budgetsPath, "utf8"))
  : null;
const alpha = budgets?.timingWarnings?.significanceAlpha ?? 0.05;

const [base, next] = args.compare ? targets : [null, targets[0]];
const compareRows = base ? compareTargets(scenarios, base, next, alpha) : null;
const singleRows = base ? null : summarizeSingleTarget(scenarios, next);

console.info("");
if (compareRows) {
  console.info(`Base: ${base.label}\nNew:  ${next.label}\n`);
  printComparison(compareRows);
} else if (singleRows) {
  printSingleSummary(singleRows);
}

const budgetResult =
  args["check-budgets"] && budgets
    ? evaluateBudgets(budgets, scenarios, next, compareRows)
    : null;

if (budgetResult) {
  console.info("");
  if (budgetResult.failures.length) {
    console.error("Deterministic budget failures:");
    for (const f of budgetResult.failures) {
      console.error(`  - ${f}`);
    }
    process.exitCode = 1;
  } else {
    console.info("Deterministic budgets: all passed.");
  }
  if (budgetResult.warnings.length) {
    console.warn("Timing warnings (informational):");
    for (const w of budgetResult.warnings) {
      console.warn(`  - ${w}`);
    }
  }
}

const runPayload = {
  appUrl: next.url,
  buildSha: next.buildSha,
  environment: {
    ...PERF_ENVIRONMENT,
    runner: process.env.RUNNER_NAME ?? null,
    cpu: os.cpus()[0]?.model ?? null,
    browser: `chromium ${browserVersion}`,
    iterations: ITERATIONS,
  },
  samples: next.samples,
  ...(base && {
    base: {
      commitSha: base.commitSha ?? base.buildSha,
      buildSha: base.buildSha,
      samples: base.samples,
    },
  }),
  ...(budgetResult && { budgets: budgetResult }),
};

if (args.out) {
  fs.mkdirSync(path.dirname(path.resolve(args.out)), { recursive: true });
  fs.writeFileSync(
    args.out,
    args.out.endsWith(".csv") && compareRows
      ? `${toCsv(compareRows)}\n`
      : JSON.stringify(runPayload, null, 2),
  );
  console.info(`\nWrote ${args.out}`);
}

if (args.markdown) {
  fs.mkdirSync(path.dirname(path.resolve(args.markdown)), { recursive: true });
  fs.writeFileSync(
    args.markdown,
    toMarkdown({ base, next, rows: compareRows, singleRows, budgetResult }),
  );
  console.info(`Wrote ${args.markdown}`);
}
