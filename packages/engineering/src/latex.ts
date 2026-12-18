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
  convert: (tex: string, display: boolean) => string;
}

let pipelinePromise: Promise<MathJaxPipeline> | null = null;

const getMathJaxPipeline = (): Promise<MathJaxPipeline> => {
  if (!pipelinePromise) {
    const pending = (async () => {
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
          convert: (latex: string, display: boolean) => {
            tex.reset();
            const node = html.convert(latex, { display });
            const firstChild = adaptor.firstChild(node);
            const htmlStr =
              firstChild && "attributes" in firstChild
                ? adaptor.outerHTML(firstChild)
                : adaptor.innerHTML(node);
            const svgMatch = htmlStr.match(/<svg[\s\S]*<\/svg>/);
            return svgMatch ? svgMatch[0] : htmlStr;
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
  const num = parseFloat(raw);
  if (!Number.isFinite(num) || num <= 0) {
    return LATEX_FALLBACK_DIMENSION_PX;
  }
  if (raw.endsWith("px")) {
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

  const pipeline = await getMathJaxPipeline();
  const rawSvg = pipeline.convert(trimmed, displayMode);

  if (
    rawSvg.includes('data-mml-node="merror"') ||
    rawSvg.includes("mjx-merror") ||
    rawSvg.includes('fill="red" stroke="red"')
  ) {
    const titleMatch = rawSvg.match(/title="([^"]+)"/);
    const errTextMatch = rawSvg.match(/data-mjx-error="([^"]+)"/);
    const detail =
      errTextMatch?.[1] || titleMatch?.[1] || "Invalid LaTeX syntax";
    throw new Error(detail);
  }

  const safeColor =
    /^#[0-9a-fA-F]{3,8}$|^rgb\(|^rgba\(|^hsl\(|^[a-zA-Z]+$/.test(color.trim())
      ? color.trim()
      : DEFAULT_LATEX_COLOR;

  const widthMatch = rawSvg.match(/\bwidth="([^"]+)"/);
  const heightMatch = rawSvg.match(/\bheight="([^"]+)"/);

  const exToPx =
    Math.max(LATEX_MIN_DIMENSION_PX, fontSize) * LATEX_EX_TO_PX_RATIO;
  const width = Math.max(
    LATEX_MIN_DIMENSION_PX,
    Math.round(parseExOrPx(widthMatch?.[1], exToPx) * 100) / 100,
  );
  const height = Math.max(
    LATEX_MIN_DIMENSION_PX,
    Math.round(parseExOrPx(heightMatch?.[1], exToPx) * 100) / 100,
  );

  let normalizedSvg = rawSvg
    .replace(/\bwidth="[^"]*"/, `width="${width}px"`)
    .replace(/\bheight="[^"]*"/, `height="${height}px"`)
    .replace(/currentColor/g, safeColor);

  if (!/\bxmlns=/.test(normalizedSvg)) {
    normalizedSvg = normalizedSvg.replace(
      "<svg ",
      '<svg xmlns="http://www.w3.org/2000/svg" ',
    );
  }

  const dataURL = `data:image/svg+xml;base64,${toBase64Utf8(normalizedSvg)}`;

  return {
    svg: normalizedSvg,
    dataURL,
    width,
    height,
  };
};
