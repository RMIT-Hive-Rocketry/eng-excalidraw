import { EDITOR_LS_KEYS } from "@excalidraw/common";
import { newElement } from "@excalidraw/element";
import { mockMermaidToExcalidraw } from "@excalidraw/excalidraw/tests/helpers/mocks";
import { getTextEditor } from "@excalidraw/excalidraw/tests/queries/dom";
import {
  fireEvent,
  render,
  waitFor,
} from "@excalidraw/excalidraw/tests/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";

import ExcalidrawApp from "../App";
import { STORAGE_KEYS } from "../app_constants";
import {
  MAX_MERMAID_URL_LENGTH,
  parseMermaidHash,
  resolveMermaidFromHash,
} from "../data/mermaidUrl";

// Force TTDDialogInput to fall back to <textarea> cleanly in jsdom
vi.mock(
  "../../packages/excalidraw/components/TTDDialog/CodeMirrorEditor",
  () => {
    throw new Error("CodeMirror disabled in jsdom test");
  },
);

mockMermaidToExcalidraw({
  mockRef: true,
  parseMermaidToExcalidraw: async () => ({
    elements: [
      {
        id: "node-a",
        type: "rectangle",
        groupIds: [],
        x: 0,
        y: 0,
        width: 80,
        height: 40,
        strokeWidth: 2,
        label: { groupIds: [], text: "Start", fontSize: 20 },
        link: null,
      },
    ],
  }),
});

const encodeBase64Utf8 = (input: string): string => {
  const bytes = new TextEncoder().encode(input);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return window.btoa(binary);
};

const encodeUrlSafeBase64Utf8 = (input: string): string =>
  encodeBase64Utf8(input)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

describe("Opening Mermaid diagrams via URL hash", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, "", window.location.pathname);
    vi.restoreAllMocks();
  });

  it("parses and decodes URI-encoded, base64-prefixed, and URL-safe base64 inline #mermaid hashes", async () => {
    const diagram = "flowchart TD\n  A[Rocket + LOX Ω] --> B[Ignite]";

    expect(parseMermaidHash("")).toBeNull();
    expect(
      parseMermaidHash("#url=https://example.com/a.excalidraw"),
    ).toBeNull();
    expect(parseMermaidHash("#mermaid=")).toBeNull();

    // 1. Plain encodeURIComponent (preserving '+' and UTF-8)
    const uriResult = await resolveMermaidFromHash(
      `#mermaid=${encodeURIComponent(diagram)}`,
    );
    expect(uriResult).toEqual({ ok: true, definition: diagram });

    // 2. Explicit base64: prefix (standard base64)
    const prefixedResult = await resolveMermaidFromHash(
      `#mermaid=base64:${encodeBase64Utf8(diagram)}`,
    );
    expect(prefixedResult).toEqual({ ok: true, definition: diagram });

    // 3. Unprefixed URL-safe base64 auto-detected via Mermaid header
    const urlSafeResult = await resolveMermaidFromHash(
      `#mermaid=${encodeUrlSafeBase64Utf8(diagram)}`,
    );
    expect(urlSafeResult).toEqual({ ok: true, definition: diagram });
  });

  it("fetches remote #mermaidUrl files and validates protocols, empty payloads, and size caps", async () => {
    const remoteDiagram = "sequenceDiagram\n  Alice->>Bob: Telemetry OK";
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => remoteDiagram,
    } as unknown as Response);

    const okResult = await resolveMermaidFromHash(
      `#mermaidUrl=${encodeURIComponent("https://example.com/diagram.mmd")}`,
      fetchMock as unknown as typeof fetch,
    );
    expect(okResult).toEqual({ ok: true, definition: remoteDiagram });
    expect(fetchMock).toHaveBeenCalledWith("https://example.com/diagram.mmd");

    // Reject non-HTTP schemes (e.g. ftp:, data:)
    const ftpScheme = await resolveMermaidFromHash(
      `#mermaidUrl=${encodeURIComponent("ftp://example.com/diagram.mmd")}`,
      fetchMock as unknown as typeof fetch,
    );
    expect(ftpScheme).toMatchObject({ ok: false });

    const dataScheme = await resolveMermaidFromHash(
      `#mermaidUrl=${encodeURIComponent("data:text/plain,flowchart%20TD")}`,
      fetchMock as unknown as typeof fetch,
    );
    expect(dataScheme).toMatchObject({ ok: false });

    // Reject HTTP errors
    const httpErrFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      text: async () => "Not Found",
    } as unknown as Response);
    const httpErr = await resolveMermaidFromHash(
      `#mermaidUrl=${encodeURIComponent("https://example.com/missing.mmd")}`,
      httpErrFetch as unknown as typeof fetch,
    );
    expect(httpErr).toEqual({
      ok: false,
      error: "Failed to fetch Mermaid diagram (HTTP 404).",
    });

    // Reject whitespace-only inline payload
    const emptyRes = await resolveMermaidFromHash(
      `#mermaid=${encodeURIComponent("   \n  ")}`,
    );
    expect(emptyRes).toEqual({
      ok: false,
      error: "Empty Mermaid diagram in #mermaid parameter.",
    });

    // Reject oversized payloads above MAX_MERMAID_URL_LENGTH
    const oversized = `flowchart TD\n${"A --> B\n".repeat(
      Math.ceil(MAX_MERMAID_URL_LENGTH / 7),
    )}`;
    const tooLarge = await resolveMermaidFromHash(
      `#mermaid=${encodeURIComponent(oversized)}`,
    );
    expect(tooLarge).toEqual({
      ok: false,
      error: `Mermaid diagram exceeds maximum size of ${MAX_MERMAID_URL_LENGTH} characters.`,
    });
  });

  it("opens the Mermaid dialog pre-filled without overwriting existing canvas on initial load and hashchange", async () => {
    const existingRect = newElement({
      type: "rectangle",
      x: 40,
      y: 50,
      width: 120,
      height: 80,
    });
    window.localStorage.setItem(
      STORAGE_KEYS.LOCAL_STORAGE_ELEMENTS,
      JSON.stringify([existingRect]),
    );

    const firstDiagram = "flowchart TD\n  A[Start] --> B[End]";
    window.history.replaceState(
      {},
      "",
      `${window.location.pathname}#mermaid=${encodeURIComponent(firstDiagram)}`,
    );

    await render(<ExcalidrawApp />);

    // Hash is stripped after consumption and existing canvas element stays intact
    await waitFor(() => {
      expect(window.location.hash).toBe("");
      expect(window.h.elements.map((el) => el.id)).toContain(existingRect.id);
      expect(window.h.state.openDialog).toEqual({
        name: "ttd",
        tab: "mermaid",
      });
    });

    expect(
      JSON.parse(
        window.localStorage.getItem(EDITOR_LS_KEYS.MERMAID_TO_EXCALIDRAW)!,
      ),
    ).toBe(firstDiagram);

    const editor = await getTextEditor({ selector: ".ttd-dialog-input" });
    expect(editor.value).toBe(firstDiagram);

    // Subsequent hashchange while dialog is already open updates the pre-filled diagram
    const secondDiagram = "flowchart LR\n  Sensor --> Valve";
    window.history.replaceState(
      {},
      "",
      `${window.location.pathname}#mermaid=base64:${encodeUrlSafeBase64Utf8(
        secondDiagram,
      )}`,
    );
    fireEvent(window, new HashChangeEvent("hashchange"));

    await waitFor(() => {
      expect(window.location.hash).toBe("");
      const updatedEditor = document.querySelector(
        ".ttd-dialog-input",
      ) as HTMLTextAreaElement | null;
      expect(updatedEditor?.value).toBe(secondDiagram);
    });
    expect(window.h.elements.map((el) => el.id)).toContain(existingRect.id);
  });
});
