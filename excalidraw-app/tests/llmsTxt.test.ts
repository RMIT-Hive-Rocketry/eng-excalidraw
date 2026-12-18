import fs from "fs";
import path from "path";

import {
  AEROSPACE_MARKERS,
  ELECTRICAL_SYMBOLS,
  PID_SYMBOLS,
  PID_SYMBOL_CATEGORIES,
  PID_SYMBOL_DESIGNATORS,
} from "@excalidraw/engineering";
import { describe, expect, it } from "vitest";

const PUBLIC_DIR = path.resolve(__dirname, "../../public");
const LLMS_LINK_LINE_RE = /^- \[[^\]]+\]\(https?:\/\/[^\s)]+\)(?:: .+)?$/;

describe("static public/llms.txt, public/llms-full.txt, and public/robots.txt", () => {
  it("conforms public/llms.txt to the llmstxt.org index standard", () => {
    const llms = fs.readFileSync(path.join(PUBLIC_DIR, "llms.txt"), "utf8");

    expect(llms.startsWith("# eng-excalidraw\n")).toBe(true);
    expect(llms).toContain("\n> ");
    expect(llms).toContain("Site URL: https://eng-excalidraw.hiverocketry.com");
    expect(llms).toContain(
      "Repository: https://github.com/RMIT-Hive-Rocketry/eng-excalidraw",
    );

    // Strict llmstxt.org index: no H3+ headings and no fenced code blocks
    expect(llms).not.toMatch(/^###\s/m);
    expect(llms).not.toContain("```");

    expect(llms).toContain("## Documentation");
    expect(llms).toContain("## Optional");

    // Every non-empty line after the first H2 must be an H2 header or link bullet
    const firstH2Index = llms.indexOf("\n## ");
    expect(firstH2Index).toBeGreaterThan(0);
    const bodyLines = llms
      .slice(firstH2Index + 1)
      .split(/\r?\n/)
      .filter((line) => line.trim().length > 0);
    for (const line of bodyLines) {
      expect(
        line.startsWith("## ") || LLMS_LINK_LINE_RE.test(line),
        `Unexpected line in llms.txt H2 section: ${line}`,
      ).toBe(true);
    }

    // Core index links and master branch references
    expect(llms).toContain("https://eng-excalidraw.hiverocketry.com/llms-full.txt");
    expect(llms).toContain(
      "https://raw.githubusercontent.com/RMIT-Hive-Rocketry/eng-excalidraw/master/README.md",
    );
    expect(llms).toContain(
      "https://raw.githubusercontent.com/RMIT-Hive-Rocketry/eng-excalidraw/master/docs/mermaid-pid.md",
    );
    expect(llms).not.toContain("/blob/main/");
    expect(llms).not.toMatch(/\{\{[A-Z0-9_]+\}\}/);
  });

  it("keeps public/llms-full.txt complete and in sync with engineering symbols and prefixes", () => {
    const llmsFull = fs.readFileSync(
      path.join(PUBLIC_DIR, "llms-full.txt"),
      "utf8",
    );

    expect(llmsFull.startsWith("# eng-excalidraw\n")).toBe(true);
    expect(llmsFull).toContain("\n> ");
    expect(llmsFull).toContain("## Engineering Features");
    expect(llmsFull).toContain("## Schematic Symbol Libraries");
    expect(llmsFull).toContain("## Generating P&ID Diagrams with Mermaid");
    expect(llmsFull).toContain("%% pid");
    expect(llmsFull).toContain("| Prefix | Symbol ID | Description |");

    // Every electrical symbol
    for (const symbol of ELECTRICAL_SYMBOLS) {
      expect(llmsFull).toContain(`- ${symbol.label}`);
    }

    // Every P&ID category and symbol label
    for (const category of PID_SYMBOL_CATEGORIES) {
      expect(llmsFull).toContain(`**${category.label}**:`);
    }
    for (const symbol of PID_SYMBOLS) {
      expect(llmsFull).toContain(symbol.label);
      const prefix = PID_SYMBOL_DESIGNATORS[symbol.id];
      expect(llmsFull).toContain(
        `| \`${prefix}\` | \`${symbol.id}\` | ${symbol.label} |`,
      );
    }

    // Every aerospace marker
    for (const marker of AEROSPACE_MARKERS) {
      expect(llmsFull).toContain(`- ${marker.label}`);
    }

    // Key corrected behaviors and link checks
    expect(llmsFull).toContain("15°");
    expect(llmsFull).toContain("IEC");
    expect(llmsFull).toContain("50,000");
    expect(llmsFull).toContain("/blob/master/README.md");
    expect(llmsFull).toContain("/blob/master/docs/mermaid-pid.md");
    expect(llmsFull).not.toContain("/blob/main/");
    expect(llmsFull).not.toMatch(/\{\{[A-Z0-9_]+\}\}/);
  });

  it("serves llms.txt and llms-full.txt as text/plain and links llms.txt in robots.txt", () => {
    const headers = fs.readFileSync(path.join(PUBLIC_DIR, "_headers"), "utf8");
    expect(headers).toMatch(/\/llms\.txt\s+Content-Type:\s*text\/plain;\s*charset=utf-8/);
    expect(headers).toMatch(
      /\/llms-full\.txt\s+Content-Type:\s*text\/plain;\s*charset=utf-8/,
    );

    const robots = fs.readFileSync(path.join(PUBLIC_DIR, "robots.txt"), "utf8");
    expect(robots).toContain("User-agent: *");
    expect(robots).toContain("Allow: /");
    expect(robots).toContain(
      "https://eng-excalidraw.hiverocketry.com/llms.txt",
    );
  });
});
