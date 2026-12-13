import { execSync } from "child_process";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

import ts from "typescript";

import type { Plugin } from "vite";

const APP_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(APP_DIR, "..");

const DEFAULT_SITE_URL = "https://eng-excalidraw.hiverocketry.com";
const DEFAULT_REPO_URL = "https://github.com/RMIT-Hive-Rocketry/eng-excalidraw";

export interface LlmsTxtOptions {
  siteUrl?: string;
  repoUrl?: string;
  commitSha?: string;
  buildDate?: string;
}

const parseSourceFile = (relativePath: string): ts.SourceFile => {
  const fullPath = path.join(REPO_ROOT, relativePath);
  const content = fs.readFileSync(fullPath, "utf8");
  return ts.createSourceFile(
    fullPath,
    content,
    ts.ScriptTarget.Latest,
    true,
    fullPath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
};

const unwrapExpression = (node: ts.Expression): ts.Expression => {
  let cur: ts.Expression = node;
  while (
    ts.isAsExpression(cur) ||
    ts.isTypeAssertionExpression(cur) ||
    ts.isSatisfiesExpression(cur) ||
    ts.isParenthesizedExpression(cur)
  ) {
    cur = cur.expression;
  }
  return cur;
};

const findExportedInitializer = (
  sourceFile: ts.SourceFile,
  exportName: string,
): ts.Expression => {
  for (const stmt of sourceFile.statements) {
    if (!ts.isVariableStatement(stmt)) {
      continue;
    }
    for (const decl of stmt.declarationList.declarations) {
      if (
        ts.isIdentifier(decl.name) &&
        decl.name.text === exportName &&
        decl.initializer
      ) {
        return unwrapExpression(decl.initializer);
      }
    }
  }
  throw new Error(
    `llmsTxtPlugin: could not find exported initializer "${exportName}" in ${sourceFile.fileName}`,
  );
};

const readStringLiteral = (node: ts.Expression | undefined): string | null => {
  if (!node) {
    return null;
  }
  const expr = unwrapExpression(node);
  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) {
    return expr.text;
  }
  return null;
};

const readStringProperty = (
  obj: ts.ObjectLiteralExpression,
  propName: string,
): string | null => {
  for (const prop of obj.properties) {
    if (!ts.isPropertyAssignment(prop)) {
      continue;
    }
    const key = ts.isIdentifier(prop.name)
      ? prop.name.text
      : ts.isStringLiteral(prop.name)
      ? prop.name.text
      : null;
    if (key === propName) {
      return readStringLiteral(prop.initializer);
    }
  }
  return null;
};

const readArrayProperty = (
  obj: ts.ObjectLiteralExpression,
  propName: string,
): ts.ArrayLiteralExpression | null => {
  for (const prop of obj.properties) {
    if (!ts.isPropertyAssignment(prop)) {
      continue;
    }
    const key = ts.isIdentifier(prop.name)
      ? prop.name.text
      : ts.isStringLiteral(prop.name)
      ? prop.name.text
      : null;
    if (key === propName) {
      const expr = unwrapExpression(prop.initializer);
      return ts.isArrayLiteralExpression(expr) ? expr : null;
    }
  }
  return null;
};

const readStringArray = (arr: ts.ArrayLiteralExpression): string[] => {
  const out: string[] = [];
  for (const el of arr.elements) {
    const str = readStringLiteral(el);
    if (str !== null) {
      out.push(str);
    }
  }
  return out;
};

const extractEngineeringFeatures = (): string => {
  const sourceFile = parseSourceFile(
    "packages/excalidraw/components/Engineering/EngineeringHelpSection.tsx",
  );
  const groupsExpr = findExportedInitializer(
    sourceFile,
    "ENGINEERING_HELP_GROUPS",
  );
  if (!ts.isArrayLiteralExpression(groupsExpr)) {
    throw new Error(
      "llmsTxtPlugin: ENGINEERING_HELP_GROUPS must be an array literal",
    );
  }

  const sections: string[] = [];
  for (const groupNode of groupsExpr.elements) {
    const groupObj = unwrapExpression(groupNode);
    if (!ts.isObjectLiteralExpression(groupObj)) {
      continue;
    }
    const caption = readStringProperty(groupObj, "caption");
    const itemsArr = readArrayProperty(groupObj, "items");
    if (!caption || !itemsArr) {
      continue;
    }
    const lines: string[] = [`### ${caption}`, ""];
    for (const itemNode of itemsArr.elements) {
      const itemObj = unwrapExpression(itemNode);
      if (!ts.isObjectLiteralExpression(itemObj)) {
        continue;
      }
      const title = readStringProperty(itemObj, "title");
      const description = readStringProperty(itemObj, "description");
      const hintsArr = readArrayProperty(itemObj, "hints");
      const hints = hintsArr ? readStringArray(hintsArr) : [];
      if (!title || !description) {
        continue;
      }
      const hintSuffix =
        hints.length > 0 ? ` (${hints.map((h) => `\`${h}\``).join(", ")})` : "";
      lines.push(`- **${title}**${hintSuffix}: ${description}`);
    }
    sections.push(lines.join("\n"));
  }

  return sections.join("\n\n");
};

const extractSymbolIdLabels = (
  relativePath: string,
  exportName: string,
): { id: string; label: string }[] => {
  const sourceFile = parseSourceFile(relativePath);
  const expr = findExportedInitializer(sourceFile, exportName);
  if (!ts.isArrayLiteralExpression(expr)) {
    throw new Error(
      `llmsTxtPlugin: ${exportName} in ${relativePath} must be an array literal`,
    );
  }

  const results: { id: string; label: string }[] = [];
  for (const itemNode of expr.elements) {
    const obj = unwrapExpression(itemNode);
    if (!ts.isObjectLiteralExpression(obj)) {
      continue;
    }
    const id = readStringProperty(obj, "id");
    const label = readStringProperty(obj, "label");
    if (id && label) {
      results.push({ id, label });
    }
  }
  return results;
};

const extractElectricalSymbols = (): string => {
  const items = extractSymbolIdLabels(
    "packages/engineering/src/electricalSymbols.ts",
    "ELECTRICAL_SYMBOLS",
  );
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const item of items) {
    if (!seen.has(item.label)) {
      seen.add(item.label);
      lines.push(`- ${item.label}`);
    }
  }
  return lines.join("\n");
};

const extractPidSymbols = (): string => {
  const sourceFile = parseSourceFile("packages/engineering/src/pidSymbols.ts");
  const symbols = extractSymbolIdLabels(
    "packages/engineering/src/pidSymbols.ts",
    "PID_SYMBOLS",
  );
  const categoriesExpr = findExportedInitializer(
    sourceFile,
    "PID_SYMBOL_CATEGORIES",
  );
  const mapExpr = findExportedInitializer(
    sourceFile,
    "PID_SYMBOL_CATEGORY_MAP",
  );
  if (
    !ts.isArrayLiteralExpression(categoriesExpr) ||
    !ts.isObjectLiteralExpression(mapExpr)
  ) {
    throw new Error(
      "llmsTxtPlugin: invalid PID_SYMBOL_CATEGORIES or PID_SYMBOL_CATEGORY_MAP",
    );
  }

  const categoryMap = new Map<string, string>();
  for (const prop of mapExpr.properties) {
    if (!ts.isPropertyAssignment(prop)) {
      continue;
    }
    const key = ts.isIdentifier(prop.name)
      ? prop.name.text
      : ts.isStringLiteral(prop.name)
      ? prop.name.text
      : null;
    const val = readStringLiteral(prop.initializer);
    if (key && val) {
      categoryMap.set(key, val);
    }
  }

  const sections: string[] = [];
  for (const catNode of categoriesExpr.elements) {
    const catObj = unwrapExpression(catNode);
    if (!ts.isObjectLiteralExpression(catObj)) {
      continue;
    }
    const catId = readStringProperty(catObj, "id");
    const catLabel = readStringProperty(catObj, "label");
    if (!catId || !catLabel) {
      continue;
    }
    const matching = symbols
      .filter((sym) => categoryMap.get(sym.id) === catId)
      .map((sym) => sym.label);
    if (matching.length > 0) {
      sections.push(`- **${catLabel}**: ${matching.join(", ")}`);
    }
  }
  return sections.join("\n");
};

const extractPidMermaidTable = (): string => {
  const sourceFile = parseSourceFile("packages/engineering/src/pidSymbols.ts");
  const symbols = extractSymbolIdLabels(
    "packages/engineering/src/pidSymbols.ts",
    "PID_SYMBOLS",
  );
  const designatorsExpr = findExportedInitializer(
    sourceFile,
    "PID_SYMBOL_DESIGNATORS",
  );
  if (!ts.isObjectLiteralExpression(designatorsExpr)) {
    throw new Error("llmsTxtPlugin: invalid PID_SYMBOL_DESIGNATORS");
  }

  const designatorsMap = new Map<string, string>();
  for (const prop of designatorsExpr.properties) {
    if (!ts.isPropertyAssignment(prop)) {
      continue;
    }
    const key = ts.isIdentifier(prop.name)
      ? prop.name.text
      : ts.isStringLiteral(prop.name)
      ? prop.name.text
      : null;
    const val = readStringLiteral(prop.initializer);
    if (key && val) {
      designatorsMap.set(key, val);
    }
  }

  const lines = ["| Prefix | Symbol ID | Description |", "| --- | --- | --- |"];
  for (const sym of symbols) {
    const prefix = designatorsMap.get(sym.id) ?? "";
    lines.push(`| \`${prefix}\` | \`${sym.id}\` | ${sym.label} |`);
  }
  return lines.join("\n");
};

const extractAerospaceMarkers = (): string => {
  const markers = extractSymbolIdLabels(
    "packages/engineering/src/aerospaceSymbols.ts",
    "AEROSPACE_MARKERS",
  );
  return markers.map((marker) => `- ${marker.label}`).join("\n");
};

const resolveCommitSha = (explicitSha?: string): string => {
  if (explicitSha) {
    return explicitSha;
  }
  const envSha = process.env.VERCEL_GIT_COMMIT_SHA?.trim();
  if (envSha) {
    return envSha.slice(0, 7);
  }
  try {
    return execSync("git rev-parse --short HEAD", {
      cwd: REPO_ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "none";
  }
};

const resolveBuildDate = (
  explicitDate: string | undefined,
  sha: string,
): string => {
  if (explicitDate) {
    return explicitDate;
  }
  if (sha !== "none") {
    try {
      const unix = execSync(`git show -s --format=%ct ${sha}`, {
        cwd: REPO_ROOT,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim();
      const parsed = Number.parseInt(unix, 10);
      if (Number.isFinite(parsed)) {
        return new Date(parsed * 1000).toISOString().replace(".000", "");
      }
    } catch {
      // Fallback to current timestamp below
    }
  }
  return new Date().toISOString().replace(".000", "");
};

export const renderLlmsTxt = (options: LlmsTxtOptions = {}): string => {
  const templatePath = path.join(APP_DIR, "llms.txt.template");
  const template = fs.readFileSync(templatePath, "utf8");

  const siteUrl = options.siteUrl ?? DEFAULT_SITE_URL;
  const repoUrl = options.repoUrl ?? DEFAULT_REPO_URL;
  const commitSha = resolveCommitSha(options.commitSha);
  const buildDate = resolveBuildDate(options.buildDate, commitSha);
  const version = `${buildDate}-${commitSha}`;

  const replacements: Record<string, string> = {
    SITE_URL: siteUrl,
    REPO_URL: repoUrl,
    VERSION: version,
    BUILD_DATE: buildDate,
    COMMIT_SHA: commitSha,
    ENGINEERING_FEATURES: extractEngineeringFeatures(),
    ELECTRICAL_SYMBOLS: extractElectricalSymbols(),
    PID_SYMBOLS: extractPidSymbols(),
    PID_MERMAID_TABLE: extractPidMermaidTable(),
    AEROSPACE_MARKERS: extractAerospaceMarkers(),
  };

  let output = template;
  for (const [token, value] of Object.entries(replacements)) {
    output = output.split(`{{${token}}}`).join(value);
  }

  const remaining = output.match(/\{\{[A-Z0-9_]+\}\}/g);
  if (remaining) {
    throw new Error(
      `llmsTxtPlugin: unreplaced template placeholders: ${remaining.join(
        ", ",
      )}`,
    );
  }

  return output.endsWith("\n") ? output : `${output}\n`;
};

export const llmsTxtPlugin = (options: LlmsTxtOptions = {}): Plugin => ({
  name: "eng-excalidraw-llms-txt",
  configureServer(server) {
    server.middlewares.use("/llms.txt", (_req, res) => {
      res.statusCode = 200;
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.end(renderLlmsTxt(options));
    });
  },
  generateBundle() {
    this.emitFile({
      type: "asset",
      fileName: "llms.txt",
      source: renderLlmsTxt(options),
    });
  },
});
