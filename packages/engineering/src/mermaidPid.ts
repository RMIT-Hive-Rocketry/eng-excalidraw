import {
  PID_SYMBOLS,
  PID_SYMBOL_DESIGNATORS,
  type PidSymbolDefinition,
  type PidSymbolId,
} from "./pidSymbols";

export type MermaidFlowDirection = "LR" | "RL" | "TD" | "BT";

export interface ResolvedPidMermaidNode {
  symbolId: PidSymbolId;
  designator?: string;
  description?: string;
}

const SYMBOL_BY_ID = new Map<string, PidSymbolDefinition>(
  PID_SYMBOLS.map((symbol) => [symbol.id.toLowerCase(), symbol]),
);

const PREFIX_TO_SYMBOL_ID = new Map<string, PidSymbolId>(
  (Object.entries(PID_SYMBOL_DESIGNATORS) as [PidSymbolId, string][])
    .sort((a, b) => b[1].length - a[1].length)
    .map(([symbolId, prefix]) => [prefix.toUpperCase(), symbolId]),
);

const PID_DIRECTIVE_LINE_RE = /^\s*%%\s*(?:eng[:-])?pid\b/i;
const FLOWCHART_HEADER_RE = /^(?:flowchart|graph)(?:\s+(LR|RL|TD|TB|BT))?\b/i;
const EXPLICIT_SYMBOL_LABEL_RE =
  /^(?:pid\s*:\s*)?([a-z][a-z0-9_-]*)(?:\s*:\s*([\s\S]+))?$/i;
const NODE_ISO_DESIGNATOR_RE = /^([A-Z]{1,3})[-_]?(\d+[A-Z]?)$/i;
const LABEL_ISO_DESIGNATOR_RE =
  /^([A-Z]{1,3})-(\d+[A-Z]?)(?:(?:\s*[:-]\s*|\s*\n\s*|\s+)([\s\S]+))?$/i;
const BUBBLE_TAG_RE = /^(?:[A-Z]{1,4}[-_]?)?\d+[A-Z]?$/i;

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const getFirstDiagramLine = (mermaidDefinition: string): string | null => {
  const lines = mermaidDefinition.split(/\r?\n/);
  let index = 0;

  // Skip leading YAML frontmatter (`--- ... ---`) if present
  while (index < lines.length && lines[index].trim() === "") {
    index += 1;
  }
  if (index < lines.length && lines[index].trim() === "---") {
    index += 1;
    while (index < lines.length && lines[index].trim() !== "---") {
      index += 1;
    }
    if (index < lines.length) {
      index += 1;
    }
  }

  for (; index < lines.length; index += 1) {
    const trimmed = lines[index].trim();
    if (!trimmed || trimmed.startsWith("%%")) {
      continue;
    }
    return trimmed;
  }

  return null;
};

/**
 * Returns `true` when the Mermaid source contains an opt-in `%% pid`
 * (or `%% eng:pid`) directive and defines a `flowchart` / `graph` diagram.
 */
export const isPidMermaidDiagram = (mermaidDefinition: string): boolean => {
  if (!mermaidDefinition) {
    return false;
  }
  const hasDirective = mermaidDefinition
    .split(/\r?\n/)
    .some((line) => PID_DIRECTIVE_LINE_RE.test(line));
  if (!hasDirective) {
    return false;
  }
  const firstLine = getFirstDiagramLine(mermaidDefinition);
  return firstLine !== null && FLOWCHART_HEADER_RE.test(firstLine);
};

/**
 * Extracts the flowchart layout direction (`LR`, `RL`, `TD`, `BT`) from a
 * Mermaid flowchart definition, normalizing `TB` to `TD` and defaulting to `TD`.
 */
export const getMermaidFlowDirection = (
  mermaidDefinition: string,
): MermaidFlowDirection => {
  const firstLine = getFirstDiagramLine(mermaidDefinition);
  if (!firstLine) {
    return "TD";
  }
  const match = FLOWCHART_HEADER_RE.exec(firstLine);
  const rawDir = match?.[1]?.toUpperCase();
  if (
    rawDir === "LR" ||
    rawDir === "RL" ||
    rawDir === "TD" ||
    rawDir === "BT"
  ) {
    return rawDir;
  }
  if (rawDir === "TB") {
    return "TD";
  }
  return "TD";
};

const matchIsoDesignator = (
  value: string,
): {
  symbolId: PidSymbolId;
  prefix: string;
  num: string;
  designator: string;
} | null => {
  const match = NODE_ISO_DESIGNATOR_RE.exec(value.trim());
  if (!match) {
    return null;
  }
  const prefix = match[1].toUpperCase();
  const symbolId = PREFIX_TO_SYMBOL_ID.get(prefix);
  if (!symbolId) {
    return null;
  }
  const num = match[2];
  return {
    symbolId,
    prefix,
    num,
    designator: `${prefix}-${num}`,
  };
};

const normalizeDesignatorKey = (value: string): string =>
  value.trim().toLowerCase().replace(/_/g, "-");

/**
 * Resolves a Mermaid flowchart vertex `(nodeId, rawLabel)` into a P&ID symbol,
 * optional ISO designator tag, and optional descriptive subtitle.
 * Returns `null` for unmatched nodes so they remain standard Excalidraw shapes.
 */
export const resolvePidMermaidNode = (
  nodeId: string,
  rawLabel?: string,
): ResolvedPidMermaidNode | null => {
  const trimmedLabel = (rawLabel ?? "").trim();
  const nodeTag = matchIsoDesignator(nodeId);

  // 1. Explicit symbol ID in label (e.g. `solenoid_valve`, `pid:filter: 10 micron`)
  if (trimmedLabel) {
    const explicitMatch = EXPLICIT_SYMBOL_LABEL_RE.exec(trimmedLabel);
    if (explicitMatch) {
      const normalizedId = explicitMatch[1].toLowerCase().replace(/-/g, "_");
      const symbol = SYMBOL_BY_ID.get(normalizedId);
      if (symbol) {
        const extra = explicitMatch[2]?.trim() || undefined;
        const isBubble = symbol.labelPlacement?.mode === "bubble_split";

        if (isBubble) {
          if (extra && BUBBLE_TAG_RE.test(extra)) {
            return {
              symbolId: symbol.id,
              designator: extra.replace(/_/g, "-"),
            };
          }
          if (nodeTag) {
            return {
              symbolId: symbol.id,
              designator: nodeTag.designator,
              ...(extra ? { description: extra } : {}),
            };
          }
          return {
            symbolId: symbol.id,
            ...(extra ? { description: extra } : {}),
          };
        }

        if (
          extra &&
          nodeTag &&
          normalizeDesignatorKey(extra) !==
            normalizeDesignatorKey(nodeTag.designator)
        ) {
          return {
            symbolId: symbol.id,
            designator: nodeTag.designator,
            description: extra,
          };
        }

        const designator = extra || nodeTag?.designator;
        return {
          symbolId: symbol.id,
          ...(designator ? { designator } : {}),
        };
      }
    }
  }

  // 2. ISO designator prefix on node ID (e.g. `SV-01`, `PT_01`, `TK01`)
  if (nodeTag) {
    let description: string | undefined;
    const normalizedLabel = normalizeDesignatorKey(trimmedLabel);
    if (
      trimmedLabel &&
      normalizedLabel !== normalizeDesignatorKey(nodeId) &&
      normalizedLabel !== normalizeDesignatorKey(nodeTag.designator)
    ) {
      const leadingDesignatorRe = new RegExp(
        `^${escapeRegex(nodeTag.prefix)}[-_]?${escapeRegex(
          nodeTag.num,
        )}(?:\\s*[:\\-]\\s*|\\s*\\n\\s*|\\s+)(.+)$`,
        "is",
      );
      const strippedMatch = leadingDesignatorRe.exec(trimmedLabel);
      description = strippedMatch ? strippedMatch[1].trim() : trimmedLabel;
      if (!description) {
        description = undefined;
      }
    }

    return {
      symbolId: nodeTag.symbolId,
      designator: nodeTag.designator,
      ...(description ? { description } : {}),
    };
  }

  // 3. Hyphenated ISO designator at the start of rawLabel (e.g. `n1[SV-01: LOX Main]`)
  if (trimmedLabel) {
    const labelMatch = LABEL_ISO_DESIGNATOR_RE.exec(trimmedLabel);
    if (labelMatch) {
      const prefix = labelMatch[1].toUpperCase();
      const symbolId = PREFIX_TO_SYMBOL_ID.get(prefix);
      if (symbolId) {
        const designator = `${prefix}-${labelMatch[2]}`;
        const description = labelMatch[3]?.trim() || undefined;
        return {
          symbolId,
          designator,
          ...(description ? { description } : {}),
        };
      }
    }
  }

  return null;
};

/**
 * Returns the rotation in radians for placing a P&ID symbol along the
 * Mermaid flowchart's primary flow direction.
 * Vertical tanks, stem sensors, and rotate-mode equipment stay upright (`0`).
 */
export const getPidSymbolRotationForDirection = (
  symbol: PidSymbolDefinition,
  direction: MermaidFlowDirection,
): number => {
  const drag = symbol.dragPlacement;
  if (!drag || drag.mode !== "inline") {
    return 0;
  }

  const dx = Math.abs(drag.endAnchor[0] - drag.startAnchor[0]);
  const dy = Math.abs(drag.endAnchor[1] - drag.startAnchor[1]);
  if (dx <= dy) {
    return 0;
  }

  const nonPolarized = Boolean(drag.nonPolarized);
  switch (direction) {
    case "LR":
      return 0;
    case "RL":
      return nonPolarized ? 0 : Math.PI;
    case "TD":
      return Math.PI / 2;
    case "BT":
      return nonPolarized ? Math.PI / 2 : -Math.PI / 2;
  }
};
