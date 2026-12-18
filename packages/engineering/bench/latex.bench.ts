import { bench, describe } from "vitest";

import {
  DEFAULT_LATEX_COLOR,
  DEFAULT_LATEX_FONT_SIZE_PX,
  LATEX_ENGINEERING_TEMPLATES,
  renderLatexToSvg,
} from "../src/latex";

const warmTemplate = LATEX_ENGINEERING_TEMPLATES[0].latex;
const complexLatex = String.raw`\rho \left(\frac{\partial \mathbf{u}}{\partial t} + \mathbf{u} \cdot \nabla \mathbf{u}\right) = -\nabla p + \mu \nabla^2 \mathbf{u} + \mathbf{f}`;

// Warm up MathJax pipeline once before benchmarking steady-state throughput.
await renderLatexToSvg({
  latex: warmTemplate,
  color: DEFAULT_LATEX_COLOR,
  fontSize: DEFAULT_LATEX_FONT_SIZE_PX,
  displayMode: true,
});

describe("renderLatexToSvg (warm)", () => {
  bench("simple engineering equation", async () => {
    await renderLatexToSvg({
      latex: warmTemplate,
      color: DEFAULT_LATEX_COLOR,
      fontSize: DEFAULT_LATEX_FONT_SIZE_PX,
      displayMode: true,
    });
  });

  bench("Navier-Stokes equation", async () => {
    await renderLatexToSvg({
      latex: complexLatex,
      color: DEFAULT_LATEX_COLOR,
      fontSize: DEFAULT_LATEX_FONT_SIZE_PX,
      displayMode: true,
    });
  });

  bench("all engineering templates batch", async () => {
    for (const template of LATEX_ENGINEERING_TEMPLATES) {
      await renderLatexToSvg({
        latex: template.latex,
        color: DEFAULT_LATEX_COLOR,
        fontSize: DEFAULT_LATEX_FONT_SIZE_PX,
        displayMode: true,
      });
    }
  });
});
