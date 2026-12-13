import { EDITOR_LS_KEYS } from "@excalidraw/common";

export const MAX_MERMAID_URL_LENGTH = 50_000;

export type MermaidHashPayload =
  | { kind: "inline"; value: string }
  | { kind: "remote"; url: string };

const MERMAID_HEADER_RE =
  /^\s*(?:%%|flowchart|graph|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|gantt|pie|gitGraph|journey|mindmap|timeline|quadrantChart|requirementDiagram|C4Context|C4Container|C4Component|C4Dynamic|C4Deployment|sankey(?:-beta)?|xychart(?:-beta)?|block-beta|packet-beta|kanban|architecture(?:-beta)?|zenuml|radar-beta)\b/;

export const parseMermaidHash = (hash: string): MermaidHashPayload | null => {
  const inlineMatch = hash.match(/^#mermaid=(.+)$/);
  if (inlineMatch) {
    return { kind: "inline", value: inlineMatch[1] };
  }
  const remoteMatch = hash.match(/^#mermaidUrl=(.+)$/);
  if (remoteMatch) {
    return { kind: "remote", url: remoteMatch[1] };
  }
  return null;
};

const decodeBase64Utf8 = (input: string): string => {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + "=".repeat(padLen);
  const binary = window.atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
};

export const decodeInlineMermaid = (rawValue: string): string => {
  let decoded: string;
  try {
    decoded = decodeURIComponent(rawValue);
  } catch {
    throw new Error("Invalid URL encoding in #mermaid parameter.");
  }

  let definition = decoded;
  if (/^base64:/i.test(decoded)) {
    try {
      definition = decodeBase64Utf8(decoded.slice("base64:".length));
    } catch {
      throw new Error("Invalid base64 payload in #mermaid parameter.");
    }
  } else if (!/\s/.test(decoded) && /^[A-Za-z0-9+/_-]+=*$/.test(decoded)) {
    try {
      const candidate = decodeBase64Utf8(decoded);
      if (MERMAID_HEADER_RE.test(candidate)) {
        definition = candidate;
      }
    } catch {
      // Treat as literal text if base64/UTF-8 decoding fails
    }
  }

  if (!definition.trim()) {
    throw new Error("Empty Mermaid diagram in #mermaid parameter.");
  }
  if (definition.length > MAX_MERMAID_URL_LENGTH) {
    throw new Error(
      `Mermaid diagram exceeds maximum size of ${MAX_MERMAID_URL_LENGTH} characters.`,
    );
  }

  return definition;
};

export const fetchRemoteMermaid = async (
  rawUrl: string,
  fetchImpl: typeof fetch = window.fetch.bind(window),
): Promise<string> => {
  let decodedUrl: string;
  try {
    decodedUrl = decodeURIComponent(rawUrl);
  } catch {
    throw new Error("Invalid URL encoding in #mermaidUrl parameter.");
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(decodedUrl);
  } catch {
    throw new Error("Invalid URL in #mermaidUrl parameter.");
  }

  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    throw new Error(
      "Only http:// and https:// URLs are supported for #mermaidUrl.",
    );
  }

  const response = await fetchImpl(parsedUrl.toString());
  if (!response.ok) {
    throw new Error(
      `Failed to fetch Mermaid diagram (HTTP ${response.status}).`,
    );
  }

  const definition = await response.text();
  if (!definition.trim()) {
    throw new Error("Fetched Mermaid diagram file is empty.");
  }
  if (definition.length > MAX_MERMAID_URL_LENGTH) {
    throw new Error(
      `Mermaid diagram exceeds maximum size of ${MAX_MERMAID_URL_LENGTH} characters.`,
    );
  }

  return definition;
};

export const resolveMermaidFromHash = async (
  hash: string,
  fetchImpl?: typeof fetch,
): Promise<
  { ok: true; definition: string } | { ok: false; error: string } | null
> => {
  const payload = parseMermaidHash(hash);
  if (!payload) {
    return null;
  }

  try {
    const definition =
      payload.kind === "inline"
        ? decodeInlineMermaid(payload.value)
        : await fetchRemoteMermaid(payload.url, fetchImpl);
    return { ok: true, definition };
  } catch (error: unknown) {
    return {
      ok: false,
      error:
        error instanceof Error && error.message
          ? error.message
          : "Could not load Mermaid diagram from URL.",
    };
  }
};

export const saveMermaidDefinitionForDialog = (definition: string): void => {
  try {
    window.localStorage.setItem(
      EDITOR_LS_KEYS.MERMAID_TO_EXCALIDRAW,
      JSON.stringify(definition),
    );
  } catch {
    // Ignore storage quota or privacy restrictions
  }
};
