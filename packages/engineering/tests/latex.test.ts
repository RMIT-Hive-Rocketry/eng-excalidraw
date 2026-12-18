import { describe, expect, it } from "vitest";

import { DEFAULT_LATEX_COLOR, renderLatexToSvg } from "../src/latex";

describe("Pure-SVG LaTeX math renderer", () => {
  it("renders valid TeX into self-contained pure-path SVG without external fonts", async () => {
    const res = await renderLatexToSvg({
      latex: String.raw`\sigma = \frac{F}{A}`,
      color: "#e03131",
      fontSize: 28,
      displayMode: true,
    });

    expect(res.svg).toMatch(/^<svg\b[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    expect(res.svg).toContain(`width="${res.width}px"`);
    expect(res.svg).toContain(`height="${res.height}px"`);
    expect(res.svg).toContain('stroke-width="0"');
    expect(res.svg).toContain("<path");
    expect(res.svg).toContain("color: #e03131");
    expect(res.svg).toContain('fill="currentColor"');
    expect(res.svg).not.toContain("@font-face");
    expect(res.svg).not.toContain("<font");
    expect(res.width).toBeGreaterThan(8);
    expect(res.height).toBeGreaterThan(8);
    expect(res.dataURL.startsWith("data:image/svg+xml;base64,")).toBe(true);
  });

  it("renders valid red LaTeX without false-positive error detection", async () => {
    const res = await renderLatexToSvg({
      latex: String.raw`\color{red}{x}`,
      color: "#1e1e1e",
    });

    expect(res.svg).toContain('fill="red"');
    expect(res.svg).toContain("<path");
  });

  it("rejects empty or invalid LaTeX cleanly", async () => {
    await expect(renderLatexToSvg({ latex: "   " })).rejects.toThrow();
    await expect(
      renderLatexToSvg({ latex: String.raw`\nonexistentmacro{1}` }),
    ).rejects.toThrow(/Undefined control sequence/);
    await expect(
      renderLatexToSvg({ latex: String.raw`\frac{1}{` }),
    ).rejects.toThrow(/Missing close brace/);
  });

  it("validates colors strictly and falls back on malformed or injection inputs", async () => {
    const injected = await renderLatexToSvg({
      latex: "x + y",
      color: 'rgb(0,0,0)" onload="alert(1)',
    });
    expect(injected.svg).not.toContain("onload");
    expect(injected.svg).toContain(`color: ${DEFAULT_LATEX_COLOR}`);

    const badHex = await renderLatexToSvg({
      latex: "x + y",
      color: "#12345",
    });
    expect(badHex.svg).toContain(`color: ${DEFAULT_LATEX_COLOR}`);

    const validHsla = await renderLatexToSvg({
      latex: "x + y",
      color: "hsla(210, 80%, 40%, 0.9)",
    });
    expect(validHsla.svg).toContain("color: hsla(210, 80%, 40%, 0.9)");
  });

  it("preserves non-paint attributes named currentColor", async () => {
    const res = await renderLatexToSvg({
      latex: String.raw`\cssId{currentColor}{x}`,
      color: "#2f9e44",
    });

    expect(res.svg).toContain("color: #2f9e44");
    expect(res.svg).toContain('id="currentColor"');
  });
});
