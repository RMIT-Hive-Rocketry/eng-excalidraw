import fs from "fs";
import path from "path";

import { describe, expect, it } from "vitest";

describe("static public/llms.txt and public/robots.txt", () => {
  it("provides a complete static public/llms.txt documenting engineering features and symbols", () => {
    const llmsPath = path.resolve(__dirname, "../../public/llms.txt");
    const llms = fs.readFileSync(llmsPath, "utf8");

    expect(llms.startsWith("# eng-excalidraw\n")).toBe(true);
    expect(llms).toContain("\n> ");
    expect(llms).toContain("Site URL: https://eng-excalidraw.hiverocketry.com");
    expect(llms).toContain(
      "Repository: https://github.com/RMIT-Hive-Rocketry/eng-excalidraw",
    );

    // Engineering features and shortcut hints
    expect(llms).toContain("## Engineering Features");
    expect(llms).toContain("Shift+R");
    expect(llms).toContain("Wire / Pipe tool");
    expect(llms).toContain("Linear dimension");

    // Symbol libraries
    expect(llms).toContain("## Schematic Symbol Libraries");
    expect(llms).toContain("- Resistor");
    expect(llms).toContain("- Op-amp");
    expect(llms).toContain("- N-MOSFET");
    expect(llms).toContain("Valves & flow control");
    expect(llms).toContain("Solenoid valve");
    expect(llms).toContain("Center of gravity (CG)");

    // Mermaid P&ID section & symbol table
    expect(llms).toContain("## Generating P&ID Diagrams with Mermaid");
    expect(llms).toContain("%% pid");
    expect(llms).toContain("| Prefix | Symbol ID | Description |");
    expect(llms).toContain("| `SV` | `solenoid_valve` | Solenoid valve |");
    expect(llms).toContain("| `PRV` | `relief_valve` | Relief valve (PRV) |");
    expect(llms).toContain(
      "| `PT` | `pressure_sensor` | Pressure transmitter (PT) |",
    );

    // Ensure no unreplaced template placeholders remain
    expect(llms).not.toMatch(/\{\{[A-Z0-9_]+\}\}/);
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
