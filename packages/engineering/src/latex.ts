export interface LatexTemplate {
  id: string;
  label: string;
  latex: string;
}

export const LATEX_ENGINEERING_TEMPLATES: readonly LatexTemplate[] = [
  {
    id: "ohms",
    label: "Ohm's Law / Impedance",
    latex: String.raw`V = I \cdot Z = I \cdot (R + j\omega L)`,
  },
  {
    id: "stress",
    label: "Axial Stress & Strain",
    latex: String.raw`\sigma = \frac{F}{A} = E \cdot \varepsilon`,
  },
  {
    id: "transfer",
    label: "2nd-Order Transfer Fn",
    latex: String.raw`H(s) = \frac{\omega_n^2}{s^2 + 2\zeta\omega_n s + \omega_n^2}`,
  },
  {
    id: "reynolds",
    label: "Reynolds Number",
    latex: String.raw`\mathrm{Re} = \frac{\rho v L}{\mu}`,
  },
  {
    id: "maxwell",
    label: "Faraday's Law",
    latex: String.raw`\nabla \times \mathbf{E} = -\frac{\partial \mathbf{B}}{\partial t}`,
  },
  {
    id: "navier",
    label: "Incompressible N-S",
    latex: String.raw`\rho \left(\frac{\partial \mathbf{u}}{\partial t} + (\mathbf{u} \cdot \nabla)\mathbf{u}\right) = -\nabla p + \mu \nabla^2 \mathbf{u}`,
  },
];

export interface RenderLatexOptions {
  latex: string;
  color?: string;
  fontSize?: number;
  displayMode?: boolean;
}

export interface RenderedLatexSvg {
  svg: string;
  dataURL: string;
  width: number;
  height: number;
}

interface MathJaxPipeline {
  convert: (options: {
    latex: string;
    display: boolean;
    color: string;
    fontSize: number;
  }) => { svg: string; width: number; height: number };
}

const SAFE_COLOR_RE =
  /^(?:#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})|(?:rgba?|hsla?)\(\s*[\d.%a-zA-Z,\s/+-]+\s*\)|[a-zA-Z]+)$/;

let pipelinePromise: Promise<MathJaxPipeline> | null = null;

const getMathJaxPipeline = (): Promise<MathJaxPipeline> => {
  if (!pipelinePromise) {
    const pending = (async (): Promise<MathJaxPipeline> => {
      const [
        { mathjax },
        { TeX },
        { SVG },
        { liteAdaptor },
        { RegisterHTMLHandler },
        { AllPackages },
      ] = await Promise.all([
        import("mathjax-full/js/mathjax.js"),
        import("mathjax-full/js/input/tex.js"),
        import("mathjax-full/js/output/svg.js"),
        import("mathjax-full/js/adaptors/liteAdaptor.js"),
        import("mathjax-full/js/handlers/html.js"),
        import("mathjax-full/js/input/tex/AllPackages.js"),
      ]);

      const adaptor = liteAdaptor();
      const handler = RegisterHTMLHandler(adaptor);
      try {
        const tex = new TeX({
          packages: AllPackages.filter((pkg) => pkg !== "noundefined"),
        });
        const svg = new SVG({ fontCache: "none" });
        const html = mathjax.document("", { InputJax: tex, OutputJax: svg });

        return {
          convert: ({ latex, display, color, fontSize }) => {
            tex.reset();
            const node = html.convert(latex, { display });
            const svgNode = adaptor.tags(node, "svg")[0];
            if (!svgNode) {
              throw new Error("Failed to render LaTeX to SVG.");
            }

            const merror = adaptor
              .tags(svgNode, "g")
              .find(
                (el) => adaptor.getAttribute(el, "data-mml-node") === "merror",
              );
            if (merror) {
              throw new Error(
                adaptor.getAttribute(merror, "data-mjx-error") ||
                  adaptor.getAttribute(merror, "title") ||
                  "Invalid LaTeX syntax",
              );
            }

            const exToPx =
              Math.max(LATEX_MIN_DIMENSION_PX, fontSize) * LATEX_EX_TO_PX_RATIO;
            const width = Math.max(
              LATEX_MIN_DIMENSION_PX,
              Math.round(
                parseExOrPx(adaptor.getAttribute(svgNode, "width"), exToPx) *
                  100,
              ) / 100,
            );
            const height = Math.max(
              LATEX_MIN_DIMENSION_PX,
              Math.round(
                parseExOrPx(adaptor.getAttribute(svgNode, "height"), exToPx) *
                  100,
              ) / 100,
            );

            adaptor.setAttribute(svgNode, "width", `${width}px`);
            adaptor.setAttribute(svgNode, "height", `${height}px`);
            adaptor.setStyle(svgNode, "color", color);

            return {
              svg: adaptor.outerHTML(svgNode),
              width,
              height,
            };
          },
        };
      } catch (error) {
        mathjax.handlers.unregister(handler);
        throw error;
      }
    })().catch((error) => {
      if (pipelinePromise === pending) {
        pipelinePromise = null;
      }
      throw error;
    });

    pipelinePromise = pending;
  }
  return pipelinePromise;
};

const toBase64Utf8 = (input: string): string => {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(input, "utf8").toString("base64");
  }
  const bytes = new TextEncoder().encode(input);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
};

export const DEFAULT_LATEX_FONT_SIZE_PX = 24;
export const MIN_LATEX_FONT_SIZE_PX = 12;
export const MAX_LATEX_FONT_SIZE_PX = 72;
export const DEFAULT_LATEX_COLOR = "#1e1e1e";

const LATEX_FALLBACK_DIMENSION_PX = 40;
const LATEX_MIN_DIMENSION_PX = 8;
const LATEX_EX_TO_PX_RATIO = 0.52;

const parseExOrPx = (raw: string | undefined, exToPx: number): number => {
  if (!raw) {
    return LATEX_FALLBACK_DIMENSION_PX;
  }
  const trimmed = raw.trim();
  const num = parseFloat(trimmed);
  if (!Number.isFinite(num) || num <= 0) {
    return LATEX_FALLBACK_DIMENSION_PX;
  }
  if (trimmed.endsWith("px")) {
    return num;
  }
  // Default MathJax unit is "ex" (~0.52em)
  return num * exToPx;
};

export const renderLatexToSvg = async ({
  latex,
  color = DEFAULT_LATEX_COLOR,
  fontSize = DEFAULT_LATEX_FONT_SIZE_PX,
  displayMode = true,
}: RenderLatexOptions): Promise<RenderedLatexSvg> => {
  const trimmed = latex.trim();
  if (!trimmed) {
    throw new Error("Please enter a LaTeX expression.");
  }

  const trimmedColor = color.trim();
  const safeColor = SAFE_COLOR_RE.test(trimmedColor)
    ? trimmedColor
    : DEFAULT_LATEX_COLOR;

  const pipeline = await getMathJaxPipeline();
  const {
    svg: normalizedSvg,
    width,
    height,
  } = pipeline.convert({
    latex: trimmed,
    display: displayMode,
    color: safeColor,
    fontSize,
  });

  const dataURL = `data:image/svg+xml;base64,${toBase64Utf8(normalizedSvg)}`;

  return {
    svg: normalizedSvg,
    dataURL,
    width,
    height,
  };
};
