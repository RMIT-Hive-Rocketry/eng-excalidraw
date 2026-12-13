import fs from "fs";
import path from "path";

import { describe, expect, it, vi } from "vitest";

import { llmsTxtPlugin, renderLlmsTxt } from "../llmsTxtPlugin";

describe("llms.txt build templating and robots.txt", () => {
  it("renders templated llms.txt from live engineering features and symbols with build metadata", () => {
    const rendered = renderLlmsTxt({
      commitSha: "abc1234",
      buildDate: "2026-12-13T00:00:00Z",
    });

    expect(rendered.startsWith("# eng-excalidraw\n")).toBe(true);
    expect(rendered).toContain("\n> ");
    expect(rendered).toContain("Build Version: 2026-12-13T00:00:00Z-abc1234");
    expect(rendered).toContain(
      "Site URL: https://eng-excalidraw.hiverocketry.com",
    );
    expect(rendered).toContain(
      "Repository: https://github.com/RMIT-Hive-Rocketry/eng-excalidraw",
    );

    // Extracted live features and shortcut hints
    expect(rendered).toContain("Shift+R");
    expect(rendered).toContain("Wire / Pipe tool");
    expect(rendered).toContain("Linear dimension");

    // Extracted live symbol libraries
    expect(rendered).toContain("- Resistor");
    expect(rendered).toContain("- Op-amp");
    expect(rendered).toContain("Valves & flow control");
    expect(rendered).toContain("Solenoid valve");
    expect(rendered).toContain("Center of gravity (CG)");

    // Generated Mermaid P&ID section & auto-extracted symbol table
    expect(rendered).toContain("## Generating P&ID Diagrams with Mermaid");
    expect(rendered).toContain("%% pid");
    expect(rendered).toContain("| Prefix | Symbol ID | Description |");
    expect(rendered).toContain("| `SV` | `solenoid_valve` | Solenoid valve |");
    expect(rendered).toContain(
      "| `PRV` | `relief_valve` | Relief valve (PRV) |",
    );
    expect(rendered).toContain(
      "| `PT` | `pressure_sensor` | Pressure transmitter (PT) |",
    );

    // Ensure no unreplaced placeholders remain
    expect(rendered).not.toMatch(/\{\{[A-Z0-9_]+\}\}/);
  });

  it("emits llms.txt from Vite generateBundle hook", () => {
    const plugin = llmsTxtPlugin({
      commitSha: "def5678",
      buildDate: "2026-12-13T01:02:03Z",
    });
    const emitFile = vi.fn();
    const hook = plugin.generateBundle;
    const generateBundle = (
      typeof hook === "function" ? hook : (hook as { handler: any }).handler
    ) as (
      this: { emitFile: typeof emitFile },
      options: unknown,
      bundle: Record<string, unknown>,
    ) => void;

    generateBundle.call({ emitFile }, {}, {});

    expect(emitFile).toHaveBeenCalledTimes(1);
    expect(emitFile).toHaveBeenCalledWith({
      type: "asset",
      fileName: "llms.txt",
      source: expect.stringContaining(
        "Build Version: 2026-12-13T01:02:03Z-def5678",
      ),
    });
  });

  it("provides a valid public/robots.txt allowing crawling and linking llms.txt", () => {
    const robotsPath = path.resolve(__dirname, "../../public/robots.txt");
    const robots = fs.readFileSync(robotsPath, "utf8");

    expect(robots).toContain("User-agent: *");
    expect(robots).toContain("Allow: /");
    expect(robots).toContain(
      "https://eng-excalidraw.hiverocketry.com/llms.txt",
    );
  });
});
