import { describe, expect, it } from "vitest";

import { renderLatexToSvg } from "../src/latex";

describe("Pure-SVG LaTeX math renderer", () => {
  it("renders valid TeX into self-contained pure-path SVG without external fonts", async () => {
    const res = await renderLatexToSvg({
      latex: String.raw`\sigma = \frac{F}{A}`,
      color: "#e03131",
      fontSize: 28,
      displayMode: true,
    });

    expect(res.svg).toContain("<svg");
    expect(res.svg).toContain("<path");
    expect(res.svg).toContain("#e03131");
    expect(res.svg).not.toContain("@font-face");
    expect(res.svg).not.toContain("<font");
    expect(res.width).toBeGreaterThan(8);
    expect(res.height).toBeGreaterThan(8);
    expect(res.dataURL.startsWith("data:image/svg+xml;base64,")).toBe(true);
  });

  it("rejects empty or invalid LaTeX cleanly", async () => {
    await expect(renderLatexToSvg({ latex: "   " })).rejects.toThrow();
    await expect(
      renderLatexToSvg({ latex: String.raw`\nonexistentmacro{1}` }),
    ).rejects.toThrow();
  });
});
