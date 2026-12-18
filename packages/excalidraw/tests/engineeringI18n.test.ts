import { readdirSync, readFileSync } from "fs";
import path from "path";

import { describe, expect, it } from "vitest";

import { t } from "../i18n";
import en from "../locales/en.json";

import type { TranslationKeys } from "../i18n";

const EXCALIDRAW_DIR = path.resolve(__dirname, "..");
const ENGINEERING_COMPONENTS_DIR = path.join(
  EXCALIDRAW_DIR,
  "components/Engineering",
);
const ENGINEERING_SOURCE_FILES = [
  path.join(EXCALIDRAW_DIR, "components/Stats/EngineeringProps.tsx"),
  path.join(EXCALIDRAW_DIR, "components/App.engineering.ts"),
];

const FORK_TOOLBAR_KEYS = [
  "toolBar.engineeringTools",
  "toolBar.leader",
  "toolBar.balloon",
  "toolBar.dimension_linear",
  "toolBar.dimension_angular",
  "toolBar.dimension_radial",
  "toolBar.calibrate_scale",
  "toolBar.latex",
  "toolBar.electrical_symbol",
  "toolBar.pid_symbol",
  "toolBar.cg_marker",
  "toolBar.cp_marker",
  "toolBar.wire",
] as const;

const FORK_HINT_KEYS = [
  "hints.wire",
  "hints.electricalSymbol",
  "hints.pidSymbol",
  "hints.dimensionLinear",
  "hints.dimensionAngular",
  "hints.dimensionRadial",
  "hints.leader",
  "hints.balloon",
  "hints.latex",
  "hints.calibrateScale",
  "hints.cgMarker",
  "hints.cpMarker",
] as const;

const flattenLocale = (
  obj: Record<string, unknown>,
  result: Record<string, unknown> = {},
  prefix = "",
): Record<string, unknown> => {
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      flattenLocale(value as Record<string, unknown>, result, fullKey);
    } else {
      result[fullKey] = value;
    }
  }
  return result;
};

const collectSourceFiles = (): string[] => {
  const files = [...ENGINEERING_SOURCE_FILES];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (
        /\.(ts|tsx)$/.test(entry.name) &&
        !/\.test\.(ts|tsx)$/.test(entry.name)
      ) {
        files.push(fullPath);
      }
    }
  };
  walk(ENGINEERING_COMPONENTS_DIR);
  return files.sort();
};

const extractPlaceholders = (value: string): string[] =>
  Array.from(value.matchAll(/\{\{([^{}]*)\}\}/g), (match) => match[1]);

const findLiteralTCalls = (
  source: string,
): Array<{ key: string; hasSecondArg: boolean; secondArgStart: string }> => {
  const calls: Array<{
    key: string;
    hasSecondArg: boolean;
    secondArgStart: string;
  }> = [];
  const callRegex = /(?<![.\w$])t\(\s*["']([^"']+)["']\s*([,)])/g;
  for (const match of source.matchAll(callRegex)) {
    const key = match[1];
    const delimiter = match[2];
    const afterDelimiter = source
      .slice((match.index ?? 0) + match[0].length)
      .trimStart();
    calls.push({
      key,
      hasSecondArg: delimiter === ",",
      secondArgStart: delimiter === "," ? afterDelimiter.slice(0, 1) : "",
    });
  }
  return calls;
};

describe("Engineering i18n guards", () => {
  const flatEn = flattenLocale(en as Record<string, unknown>);
  const engineeringKeys = Object.keys(flatEn).filter((key) =>
    key.startsWith("engineering."),
  );
  const guardedKeys = [
    ...engineeringKeys,
    ...FORK_TOOLBAR_KEYS,
    ...FORK_HINT_KEYS,
  ];

  it("validates engineering locale keys are non-empty strings with valid, unique placeholders", () => {
    expect(engineeringKeys.length).toBeGreaterThan(0);

    for (const key of guardedKeys) {
      const value = flatEn[key];
      expect(typeof value, `${key} should be a string`).toBe("string");
      const str = value as string;
      expect(str.trim().length, `${key} should be non-empty`).toBeGreaterThan(
        0,
      );

      // Check for unbalanced {{ or }} after stripping complete {{...}} tokens
      const stripped = str.replace(/\{\{[^{}]*\}\}/g, "");
      expect(stripped, `${key} has unbalanced placeholder braces`).not.toMatch(
        /\{\{|\}\}/,
      );

      const placeholders = extractPlaceholders(str);
      const seen = new Set<string>();
      for (const name of placeholders) {
        expect(name, `${key} has invalid placeholder "{{${name}}}"`).toMatch(
          /^[a-zA-Z0-9_]+$/,
        );
        expect(
          seen.has(name),
          `${key} repeats placeholder "{{${name}}}" (upstream replace() only substitutes first match)`,
        ).toBe(false);
        seen.add(name);
      }
    }
  });

  it("ensures every literal t() key in engineering sources exists in en.json and resolves", () => {
    const sourceFiles = collectSourceFiles();
    expect(sourceFiles.length).toBeGreaterThan(0);

    let totalCalls = 0;
    for (const file of sourceFiles) {
      const relPath = path.relative(EXCALIDRAW_DIR, file);
      const source = readFileSync(file, "utf8");
      const calls = findLiteralTCalls(source);
      totalCalls += calls.length;

      for (const call of calls) {
        expect(
          typeof flatEn[call.key],
          `${relPath} references missing/non-leaf key "${call.key}"`,
        ).toBe("string");
        expect(
          () => t(call.key as TranslationKeys),
          `${relPath} t("${call.key}") should not throw`,
        ).not.toThrow();
      }
    }

    expect(totalCalls).toBeGreaterThan(0);
  });

  it("ensures static t() calls pass a replacement object when the key has placeholders", () => {
    const sourceFiles = collectSourceFiles();

    for (const file of sourceFiles) {
      const relPath = path.relative(EXCALIDRAW_DIR, file);
      const source = readFileSync(file, "utf8");
      const calls = findLiteralTCalls(source);

      for (const call of calls) {
        const value = flatEn[call.key];
        if (typeof value !== "string") {
          continue;
        }
        const placeholders = extractPlaceholders(value);
        if (placeholders.length > 0) {
          expect(
            call.hasSecondArg,
            `${relPath} calls t("${
              call.key
            }") without replacement object for ${placeholders.join(", ")}`,
          ).toBe(true);
          expect(
            call.secondArgStart,
            `${relPath} calls t("${call.key}") with a non-object replacement argument`,
          ).toBe("{");
        }
      }
    }
  });
});
