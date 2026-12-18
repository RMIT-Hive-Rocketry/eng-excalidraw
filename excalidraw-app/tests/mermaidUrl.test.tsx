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

  it.each([
    ["an empty hash", ""],
    ["a non-mermaid parameter", "#url=https://example.com/a.excalidraw"],
    ["an empty #mermaid value", "#mermaid="],
  ])("parseMermaidHash returns null for %s", (_label, hash) => {
    expect(parseMermaidHash(hash)).toBeNull();
  });

  it.each([
    // Plain encodeURIComponent (preserving '+' and UTF-8)
    ["URI-encoded", encodeURIComponent],
    // Explicit base64: prefix (standard base64)
    [
      "base64-prefixed",
      (diagram: string) => `base64:${encodeBase64Utf8(diagram)}`,
    ],
    // Unprefixed URL-safe base64 auto-detected via Mermaid header
    ["URL-safe base64", encodeUrlSafeBase64Utf8],
  ])("decodes %s inline #mermaid hashes", async (_label, encode) => {
    const diagram = "flowchart TD\n  A[Rocket + LOX Ω] --> B[Ignite]";

    expect(await resolveMermaidFromHash(`#mermaid=${encode(diagram)}`)).toEqual(
      { ok: true, definition: diagram },
    );
  });

  it("fetches remote #mermaidUrl files over https", async () => {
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
  });

  it.each([
    ["ftp:", "ftp://example.com/diagram.mmd"],
    ["data:", "data:text/plain,flowchart%20TD"],
  ])("rejects non-HTTP %s #mermaidUrl schemes", async (_label, url) => {
    const fetchMock = vi.fn();

    expect(
      await resolveMermaidFromHash(
        `#mermaidUrl=${encodeURIComponent(url)}`,
        fetchMock as unknown as typeof fetch,
      ),
    ).toMatchObject({ ok: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects #mermaidUrl responses with an HTTP error status", async () => {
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
  });

  it("rejects whitespace-only inline #mermaid payloads", async () => {
    const emptyRes = await resolveMermaidFromHash(
      `#mermaid=${encodeURIComponent("   \n  ")}`,
    );
    expect(emptyRes).toEqual({
      ok: false,
      error: "Empty Mermaid diagram in #mermaid parameter.",
    });
  });

  it("rejects inline #mermaid payloads above MAX_MERMAID_URL_LENGTH", async () => {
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
