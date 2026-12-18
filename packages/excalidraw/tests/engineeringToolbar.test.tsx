import React from "react";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  applyDarkModeFilter,
  DEFAULT_SIDEBAR,
  ENGINEERING_SIDEBAR_TAB,
  removeDarkModeFilter,
  ROUGHNESS,
  THEME,
} from "@excalidraw/common";

import {
  ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY,
  ENGINEERING_PINNED_PALETTES_STORAGE_KEY,
  ENGINEERING_PINNED_PALETTE_VIEW_MODES_STORAGE_KEY,
} from "../components/App.engineering";
import { ENGINEERING_HELP_GROUPS } from "../components/Engineering/EngineeringHelpSection";
import { ENGINEERING_TOOLS_SEEN_STORAGE_KEY } from "../components/Engineering/EngineeringToolsDropdown";
import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { Pointer } from "./helpers/ui";
import { render } from "./test-utils";

const { h } = window;
const mouse = new Pointer("mouse");

describe("Engineering toolbar, sidebar, LaTeX & symbol picker", () => {
  beforeEach(() => {
    window.localStorage.removeItem(ENGINEERING_TOOLS_SEEN_STORAGE_KEY);
    window.localStorage.removeItem(ENGINEERING_PINNED_PALETTES_STORAGE_KEY);
    window.localStorage.removeItem(
      ENGINEERING_PINNED_PALETTE_VIEW_MODES_STORAGE_KEY,
    );
    window.localStorage.removeItem(ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY);
  });

  it("shows first-boot unread dot on Engineering Tools, clears it on click, and omits removed tools", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    const unreadDot = document.querySelector(
      '[data-testid="toolbar-engineering-unread-dot"]',
    );
    expect(unreadDot).toBeTruthy();

    const trigger = document.querySelector(
      '[data-testid="toolbar-engineering-trigger"]',
    ) as HTMLElement;
    expect(trigger).toBeTruthy();
    fireEvent.click(trigger);

    expect(
      document.querySelector('[data-testid="toolbar-engineering-unread-dot"]'),
    ).toBeNull();
    expect(
      window.localStorage.getItem(ENGINEERING_TOOLS_SEEN_STORAGE_KEY),
    ).toBe("true");

    expect(
      await screen.findByTestId("toolbar-electrical-symbols-trigger"),
    ).toBeTruthy();
    expect(screen.queryByTestId("toolbar-revision_cloud")).toBeNull();
    expect(screen.queryByTestId("toolbar-stamp")).toBeNull();
  });

  it("keeps unread dot hidden when Engineering Tools was previously opened", async () => {
    window.localStorage.setItem(ENGINEERING_TOOLS_SEEN_STORAGE_KEY, "true");
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    expect(
      document.querySelector('[data-testid="toolbar-engineering-unread-dot"]'),
    ).toBeNull();
  });

  it("renders engineering sidebar without layers/stamps, provides Blank grid option, and displays linear-dimension scale note", async () => {
    await render(<Excalidraw />);
    API.setAppState({
      width: 1200,
      height: 800,
      openSidebar: {
        name: DEFAULT_SIDEBAR.name,
        tab: ENGINEERING_SIDEBAR_TAB,
      },
    });

    expect(
      await screen.findByTestId("engineering-scale-info-note"),
    ).toBeTruthy();
    expect(screen.queryByTestId("engineering-layer-default")).toBeNull();
    expect(screen.queryByTestId("engineering-status-layer-btn")).toBeNull();
    expect(screen.queryByText("REDLINE")).toBeNull();

    // Both Engineering sidebar and bottom status bar render segmented Grid radiogroups and stay synced
    const gridGroups = screen.getAllByRole("radiogroup", { name: "Grid" });
    expect(gridGroups).toHaveLength(2);

    const statusBar = screen.getByTestId("engineering-status-bar");
    const statusScaleBtn = screen.getByTestId("engineering-status-scale-btn");
    const statusGridControl = screen.getByTestId(
      "engineering-status-grid-control",
    );
    expect(
      statusGridControl.closest('[data-testid="engineering-status-bar"]'),
    ).toBe(statusBar);
    expect(statusScaleBtn.nextElementSibling?.nextElementSibling).toBe(
      statusGridControl,
    );

    const gridNoneBtn = screen.getByTestId("engineering-grid-none");
    const gridCartesianBtn = screen.getByTestId("engineering-grid-cartesian");
    const gridIsometricBtn = screen.getByTestId("engineering-grid-isometric");
    const gridPolarBtn = screen.getByTestId("engineering-grid-polar");

    const statusGridNoneBtn = screen.getByTestId(
      "engineering-status-grid-none",
    );
    const statusGridCartesianBtn = screen.getByTestId(
      "engineering-status-grid-cartesian",
    );
    const statusGridIsometricBtn = screen.getByTestId(
      "engineering-status-grid-isometric",
    );
    const statusGridPolarBtn = screen.getByTestId(
      "engineering-status-grid-polar",
    );

    for (const btn of [
      gridNoneBtn,
      gridCartesianBtn,
      gridIsometricBtn,
      gridPolarBtn,
      statusGridNoneBtn,
      statusGridCartesianBtn,
      statusGridIsometricBtn,
      statusGridPolarBtn,
    ]) {
      expect(btn.getAttribute("role")).toBe("radio");
    }
    expect(gridNoneBtn.getAttribute("aria-checked")).toBe("true");
    expect(statusGridNoneBtn.getAttribute("aria-checked")).toBe("true");
    expect(gridCartesianBtn.getAttribute("aria-checked")).toBe("false");
    expect(statusGridCartesianBtn.getAttribute("aria-checked")).toBe("false");

    // Click via sidebar -> status bar updates
    fireEvent.click(gridCartesianBtn);
    expect(h.state.gridModeEnabled).toBe(true);
    expect(h.state.engineeringGridMode).toBe("cartesian");
    expect(gridCartesianBtn.getAttribute("aria-checked")).toBe("true");
    expect(statusGridCartesianBtn.getAttribute("aria-checked")).toBe("true");
    expect(statusGridNoneBtn.getAttribute("aria-checked")).toBe("false");

    // Click via bottom status bar -> sidebar updates
    fireEvent.click(statusGridIsometricBtn);
    expect(h.state.gridModeEnabled).toBe(true);
    expect(h.state.engineeringGridMode).toBe("isometric");
    expect(statusGridIsometricBtn.getAttribute("aria-checked")).toBe("true");
    expect(gridIsometricBtn.getAttribute("aria-checked")).toBe("true");
    expect(gridCartesianBtn.getAttribute("aria-checked")).toBe("false");

    fireEvent.click(statusGridPolarBtn);
    expect(h.state.gridModeEnabled).toBe(true);
    expect(h.state.engineeringGridMode).toBe("polar");
    expect(statusGridPolarBtn.getAttribute("aria-checked")).toBe("true");
    expect(gridPolarBtn.getAttribute("aria-checked")).toBe("true");
    expect(statusGridIsometricBtn.getAttribute("aria-checked")).toBe("false");

    fireEvent.click(statusGridNoneBtn);
    expect(h.state.gridModeEnabled).toBe(false);
    expect(statusGridNoneBtn.getAttribute("aria-checked")).toBe("true");
    expect(gridNoneBtn.getAttribute("aria-checked")).toBe("true");
    expect(statusGridPolarBtn.getAttribute("aria-checked")).toBe("false");
  });

  it("inserts pure-SVG LaTeX math, intercepts double-click instead of cropping, and rotates fileId on edit", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    act(() => {
      h.app.setActiveTool({ type: "latex" });
    });
    mouse.clickAt(250, 220);

    expect(h.state.openDialog?.name).toBe("engineeringLatex");

    const input = await screen.findByTestId("latex-input");
    fireEvent.change(input, { target: { value: String.raw`E = mc^2` } });

    await waitFor(() => {
      const btn = screen.getByTestId("latex-submit-btn") as HTMLButtonElement;
      expect(btn.disabled).toBe(false);
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId("latex-submit-btn"));
    });

    await waitFor(() => {
      expect(h.elements).toHaveLength(1);
    });

    const latexEl = h.app.scene.getNonDeletedElements()[0] as any;
    expect(latexEl.type).toBe("image");
    expect(latexEl.customData?.engineering?.kind).toBe("latex");
    const firstFileId = latexEl.fileId;
    expect(h.app.files[firstFileId]).toBeTruthy();

    // Double-click must open engineeringLatex dialog, NOT crop mode
    API.setSelectedElements([latexEl]);
    mouse.doubleClickAt(
      latexEl.x + latexEl.width / 2,
      latexEl.y + latexEl.height / 2,
    );
    expect(h.state.croppingElementId).toBeNull();
    expect(h.state.openDialog).toEqual({
      name: "engineeringLatex",
      elementId: latexEl.id,
    });

    const editInput = await screen.findByTestId("latex-input");
    fireEvent.change(editInput, { target: { value: String.raw`F = ma` } });
    await waitFor(() => {
      const btn = screen.getByTestId("latex-submit-btn") as HTMLButtonElement;
      expect(btn.disabled).toBe(false);
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId("latex-submit-btn"));
    });

    await waitFor(() => {
      const updated = h.app.scene.getNonDeletedElements()[0] as any;
      expect(updated.customData?.engineering?.latex).toBe("F = ma");
      expect(updated.fileId).not.toBe(firstFileId);
    });
  });

  it("maps LaTeX dialog color picker through dark-mode filter and marks preview portal with theme--dark", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800, theme: THEME.DARK });

    act(() => {
      h.app.setActiveTool({ type: "latex" });
    });
    mouse.clickAt(250, 220);

    expect(h.state.openDialog?.name).toBe("engineeringLatex");

    const preview = await screen.findByTestId("latex-preview");
    await waitFor(() => {
      expect(preview.querySelector("img")).toBeTruthy();
    });

    const portalContainer = preview.closest(".excalidraw.theme--dark");
    expect(portalContainer).toBeTruthy();

    const colorInput = document.getElementById(
      "eng-latex-color",
    ) as HTMLInputElement;
    expect(colorInput).toBeTruthy();
    expect(colorInput.value).toBe(applyDarkModeFilter("#1e1e1e", true));

    fireEvent.change(colorInput, { target: { value: "#ffffff" } });
    expect(colorInput.value).toBe(
      applyDarkModeFilter(removeDarkModeFilter("#ffffff"), true),
    );

    await waitFor(() => {
      const btn = screen.getByTestId("latex-submit-btn") as HTMLButtonElement;
      expect(btn.disabled).toBe(false);
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId("latex-submit-btn"));
    });

    await waitFor(() => {
      expect(h.elements).toHaveLength(1);
    });

    const latexEl = h.app.scene.getNonDeletedElements()[0] as any;
    expect(latexEl.customData?.engineering?.color).toBe(
      removeDarkModeFilter("#ffffff"),
    );
  });

  it("inserts engineering symbols from SymbolPicker into active WYSIWYG editor without closing it", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    act(() => {
      h.app.setActiveTool({ type: "text" });
    });
    mouse.clickAt(200, 200);

    const textarea = document.querySelector(
      ".excalidraw-wysiwyg",
    ) as HTMLTextAreaElement;
    expect(textarea).toBeTruthy();

    fireEvent.change(textarea, { target: { value: "R = 10" } });
    textarea.setSelectionRange(6, 6);

    const omegaBtn = await screen.findByTestId("eng-symbol-Omega");
    fireEvent.mouseDown(omegaBtn);
    fireEvent.click(omegaBtn);

    expect(textarea.value).toBe("R = 10Ω");
    expect(h.state.editingTextElement).toBeTruthy();
  });

  it("renders Default sloppiness segmented radio in status bar and sidebar without changing stroke width", async () => {
    await render(<Excalidraw />);
    API.setAppState({
      width: 1200,
      height: 800,
      currentItemStrokeWidthKey: "bold",
    });

    const statusControl = screen.getByTestId("engineering-status-cad-control");
    expect(statusControl.textContent).toContain("Default sloppiness:");

    const statusSketchyBtn = screen.getByTestId(
      "engineering-status-sketchy-btn",
    );
    const statusCadBtn = screen.getByTestId("engineering-status-cad-btn");
    expect(statusSketchyBtn.getAttribute("aria-checked")).toBe("true");
    expect(statusSketchyBtn.classList.contains("is-active")).toBe(true);
    expect(statusCadBtn.getAttribute("aria-checked")).toBe("false");

    // Clicking Clean CAD activates Clean CAD without changing stroke width
    fireEvent.click(statusCadBtn);
    expect(h.state.engineeringCadPresetActive).toBe(true);
    expect(h.state.currentItemRoughness).toBe(ROUGHNESS.architect);
    expect(h.state.currentItemRoundness).toBe("sharp");
    expect(h.state.currentItemStrokeWidthKey).toBe("bold");
    expect(statusCadBtn.getAttribute("aria-checked")).toBe("true");
    expect(statusCadBtn.classList.contains("is-active")).toBe(true);
    expect(statusSketchyBtn.getAttribute("aria-checked")).toBe("false");

    // Clicking Clean CAD again keeps it active (radio idempotency)
    fireEvent.click(statusCadBtn);
    expect(h.state.engineeringCadPresetActive).toBe(true);
    expect(h.state.currentItemStrokeWidthKey).toBe("bold");

    // Open Engineering sidebar and verify synced segmented radio
    API.setAppState({
      openSidebar: {
        name: DEFAULT_SIDEBAR.name,
        tab: ENGINEERING_SIDEBAR_TAB,
      },
    });
    const sidebarSketchyBtn = await screen.findByTestId(
      "engineering-sidebar-sketchy-btn",
    );
    const sidebarCadBtn = await screen.findByTestId(
      "engineering-clean-cad-toggle",
    );
    expect(sidebarCadBtn.getAttribute("aria-checked")).toBe("true");
    expect(sidebarSketchyBtn.getAttribute("aria-checked")).toBe("false");

    // Clicking Sketchy restores sketchy preset while preserving stroke width
    fireEvent.click(sidebarSketchyBtn);
    expect(h.state.engineeringCadPresetActive).toBe(false);
    expect(h.state.currentItemStrokeWidthKey).toBe("bold");
    expect(statusSketchyBtn.getAttribute("aria-checked")).toBe("true");
    expect(sidebarSketchyBtn.getAttribute("aria-checked")).toBe("true");
  });

  it("renders eng-excalidraw feature guide at the bottom of the Help dialog", async () => {
    await render(<Excalidraw />);

    act(() => {
      API.setAppState({ openDialog: { name: "help" } });
    });

    const helpSection = await waitFor(() => {
      const el = document.querySelector(
        '[data-testid="engineering-help-section"]',
      );
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });

    const dialogModal = helpSection.closest(".HelpDialog");
    expect(dialogModal).toBeTruthy();
    expect(helpSection.parentElement?.lastElementChild).toBe(helpSection);
    expect(screen.getByText("How to use eng-excalidraw")).toBeTruthy();
    for (const group of ENGINEERING_HELP_GROUPS) {
      expect(screen.getByText(group.caption)).toBeTruthy();
    }
  });

  it("renders graphical version compatibility diagram in the JSON export dialog", async () => {
    await render(<Excalidraw />);

    act(() => {
      API.setAppState({ openDialog: { name: "jsonExport" } });
    });

    const compatDiagram = await waitFor(() => {
      const el = document.querySelector(
        '[data-testid="engineering-export-compat"]',
      );
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });

    expect(compatDiagram.closest(".ExportDialog--json")).toBeTruthy();
    expect(screen.getByText("Excalidraw file compatibility")).toBeTruthy();
    expect(screen.getByText("Works in both")).toBeTruthy();
    expect(screen.getByText("eng-excalidraw only")).toBeTruthy();

    expect(
      screen.getByRole("img", { name: "Square with text in eng-excalidraw" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("img", {
        name: "Square with text in standard Excalidraw",
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole("img", {
        name: "Live linear dimension in eng-excalidraw",
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole("img", {
        name: "Baked grouped primitives in standard Excalidraw",
      }),
    ).toBeTruthy();

    const caveat = screen.getByTestId("engineering-export-compat-caveat");
    expect(caveat.textContent).toContain("Round-trip note:");
    expect(caveat.textContent).toContain("lossless");
    expect(caveat.textContent).toContain(
      "drawing-level engineering settings",
    );
  });

  it("shows bottom-canvas HintViewer hints for all engineering tools", async () => {
    await render(<Excalidraw />);
    API.setAppState({ showHints: true, width: 1200, height: 800 });

    const cases: Array<{
      tool:
        | "electrical_symbol"
        | "pid_symbol"
        | "dimension_linear"
        | "dimension_angular"
        | "dimension_radial"
        | "leader"
        | "balloon"
        | "latex"
        | "calibrate_scale"
        | "cg_marker"
        | "cp_marker"
        | "wire";
      substring: string;
      expectKbd: boolean;
    }> = [
      {
        tool: "electrical_symbol",
        substring: "Click to place, or drag to extend leads & rotate",
        expectKbd: true,
      },
      {
        tool: "pid_symbol",
        substring: "Click to place, or drag to extend leads & rotate",
        expectKbd: true,
      },
      {
        tool: "dimension_linear",
        substring:
          "Click and drag to measure — snaps to nearby edges & corners",
        expectKbd: true,
      },
      {
        tool: "dimension_angular",
        substring: "10° increments",
        expectKbd: true,
      },
      {
        tool: "dimension_radial",
        substring: "Click center and drag to edge for radius",
        expectKbd: true,
      },
      {
        tool: "leader",
        substring: "place callout & type note",
        expectKbd: true,
      },
      {
        tool: "balloon",
        substring: "numbered balloons continuously",
        expectKbd: true,
      },
      {
        tool: "latex",
        substring: "insert a LaTeX equation",
        expectKbd: false,
      },
      {
        tool: "calibrate_scale",
        substring: "calibrate drawing scale",
        expectKbd: false,
      },
      {
        tool: "cg_marker",
        substring: "center of gravity (CG) marker",
        expectKbd: true,
      },
      {
        tool: "cp_marker",
        substring: "center of pressure (CP) marker",
        expectKbd: true,
      },
      {
        tool: "wire",
        substring: "route a wire or pipe",
        expectKbd: true,
      },
    ];

    for (const { tool, substring, expectKbd } of cases) {
      act(() => {
        h.app.setActiveTool({ type: tool });
      });
      const hintViewer = document.querySelector(".HintViewer");
      expect(hintViewer?.textContent).toContain(substring);
      const kbds = hintViewer?.querySelectorAll("kbd") ?? [];
      if (expectKbd) {
        expect(kbds.length).toBeGreaterThan(0);
      } else {
        expect(kbds.length).toBe(0);
      }
    }
  });

  it("renders live (X, Y) cursor coordinate readout on standalone canvas and coalesces draws per animation frame", async () => {
    let nextRafId = 1;
    const rafCallbacks = new Map<number, FrameRequestCallback>();
    const rafSpy = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((cb: FrameRequestCallback) => {
        const id = nextRafId++;
        rafCallbacks.set(id, cb);
        return id;
      });
    const cancelRafSpy = vi
      .spyOn(window, "cancelAnimationFrame")
      .mockImplementation((id: number) => {
        rafCallbacks.delete(id);
      });

    const flushRaf = () => {
      const pending = Array.from(rafCallbacks.entries());
      rafCallbacks.clear();
      for (const [, cb] of pending) {
        cb(performance.now());
      }
    };

    const getComputedStyleSpy = vi.spyOn(window, "getComputedStyle");
    try {
      const { unmount } = await render(<Excalidraw />);
      const readout = screen.getByTestId(
        "engineering-status-cursor-coords",
      ) as HTMLCanvasElement;
      expect(readout.tagName).toBe("CANVAS");

      const ctx = readout.getContext("2d")!;
      expect(ctx).toBeTruthy();
      const fillTextSpy = vi.spyOn(ctx, "fillText");

      API.setAppState({
        width: 1200,
        height: 800,
        engineeringScale: {
          pixelsPerUnit: 10,
          unit: "mm",
          precision: 1,
          showScaleBar: false,
        },
      });
      expect(fillTextSpy).toHaveBeenCalledWith(
        "X: —, Y: — mm",
        expect.any(Number),
        expect.any(Number),
      );
      fillTextSpy.mockClear();
      getComputedStyleSpy.mockClear();

      // Moving the pointer schedules an animation frame without drawing or reading computed style synchronously
      rafSpy.mockClear();
      mouse.moveTo(250, 125);
      expect(fillTextSpy).not.toHaveBeenCalled();
      expect(getComputedStyleSpy).not.toHaveBeenCalled();
      expect(rafSpy).toHaveBeenCalledTimes(1);

      flushRaf();
      expect(fillTextSpy).toHaveBeenCalledTimes(1);
      expect(fillTextSpy).toHaveBeenLastCalledWith(
        "X: 25.0, Y: 12.5 mm",
        expect.any(Number),
        expect.any(Number),
      );
      expect(getComputedStyleSpy).not.toHaveBeenCalled();

      // Identical formatted output skips canvas redraw
      fillTextSpy.mockClear();
      mouse.moveTo(250, 125);
      flushRaf();
      expect(fillTextSpy).not.toHaveBeenCalled();

      // Multiple rapid moves in one frame coalesce into 1 rAF & 1 draw call
      rafSpy.mockClear();
      mouse.moveTo(260, 130);
      mouse.moveTo(280, 140);
      mouse.moveTo(300, 150);
      expect(rafSpy).toHaveBeenCalledTimes(1);
      expect(fillTextSpy).not.toHaveBeenCalled();

      flushRaf();
      expect(fillTextSpy).toHaveBeenCalledTimes(1);
      expect(fillTextSpy).toHaveBeenLastCalledWith(
        "X: 30.0, Y: 15.0 mm",
        expect.any(Number),
        expect.any(Number),
      );

      // Trigger a parent EngineeringStatusBar re-render -> canvas is not needlessly redrawn
      fillTextSpy.mockClear();
      fireEvent.click(screen.getByTestId("engineering-status-cad-btn"));
      expect(h.state.engineeringCadPresetActive).toBe(true);
      expect(fillTextSpy).not.toHaveBeenCalled();

      // Switching units updates the canvas synchronously without waiting for rAF
      API.setAppState({
        engineeringScale: {
          pixelsPerUnit: 100,
          unit: "in",
          precision: 2,
          showScaleBar: false,
        },
      });
      expect(fillTextSpy).toHaveBeenCalledTimes(1);
      expect(fillTextSpy).toHaveBeenLastCalledWith(
        "X: 3.00, Y: 1.50 in",
        expect.any(Number),
        expect.any(Number),
      );

      // Switching to 1:1 px rounds to integer px
      fillTextSpy.mockClear();
      API.setAppState({
        engineeringScale: {
          pixelsPerUnit: 1,
          unit: "px",
          precision: 1,
          showScaleBar: false,
        },
      });
      expect(fillTextSpy).toHaveBeenCalledTimes(1);
      expect(fillTextSpy).toHaveBeenLastCalledWith(
        "X: 300, Y: 150 px",
        expect.any(Number),
        expect.any(Number),
      );

      // Switching theme re-syncs computed canvas style and redraws current coordinates
      fillTextSpy.mockClear();
      getComputedStyleSpy.mockClear();
      API.setAppState({ theme: "dark" });
      expect(getComputedStyleSpy).toHaveBeenCalledWith(readout);
      expect(fillTextSpy).toHaveBeenCalledTimes(1);
      expect(fillTextSpy).toHaveBeenLastCalledWith(
        "X: 300, Y: 150 px",
        expect.any(Number),
        expect.any(Number),
      );

      // Clearing hover preview resets readout to placeholder on next frame
      fillTextSpy.mockClear();
      act(() => {
        h.app.engineering.clearHoverPreview();
      });
      flushRaf();
      expect(fillTextSpy).toHaveBeenCalledTimes(1);
      expect(fillTextSpy).toHaveBeenLastCalledWith(
        "X: —, Y: — px",
        expect.any(Number),
        expect.any(Number),
      );

      // Pending rAF is cancelled when unmounting
      mouse.moveTo(100, 100);
      expect(rafCallbacks.size).toBe(1);
      const pendingId = Array.from(rafCallbacks.keys())[0];
      cancelRafSpy.mockClear();
      unmount();
      expect(cancelRafSpy).toHaveBeenCalledWith(pendingId);
      expect(rafCallbacks.size).toBe(0);
    } finally {
      getComputedStyleSpy.mockRestore();
      rafSpy.mockRestore();
      cancelRafSpy.mockRestore();
    }
  });

  it("supports Grid snapping override in sidebar and synced magnet button in bottom bar while preserving defaults", async () => {
    await render(<Excalidraw />);
    API.setAppState({
      width: 1200,
      height: 800,
      openSidebar: {
        name: DEFAULT_SIDEBAR.name,
        tab: ENGINEERING_SIDEBAR_TAB,
      },
    });

    const sidebarCheckbox = (await screen.findByTestId(
      "engineering-grid-snap-checkbox",
    )) as HTMLInputElement;
    const statusMagnetBtn = screen.getByTestId(
      "engineering-status-grid-snap-btn",
    );
    const statusGridControl = screen.getByTestId(
      "engineering-status-grid-control",
    );
    expect(statusGridControl.contains(statusMagnetBtn)).toBe(true);
    expect(statusMagnetBtn.querySelector("svg")).toBeTruthy();
    expect(
      sidebarCheckbox
        .closest("label")
        ?.querySelector(".engineering-sidebar__checkbox-icon svg"),
    ).toBeTruthy();

    // 1. Default on Blank grid: grid OFF -> snapping OFF
    expect(h.state.gridModeEnabled).toBe(false);
    expect(sidebarCheckbox.checked).toBe(false);
    expect(statusMagnetBtn.getAttribute("aria-pressed")).toBe("false");
    expect(h.app.getEffectiveGridSize()).toBeNull();

    // 2. Switch to Cartesian: grid ON -> default snapping automatically ON
    fireEvent.click(screen.getByTestId("engineering-grid-cartesian"));
    expect(h.state.gridModeEnabled).toBe(true);
    expect(sidebarCheckbox.checked).toBe(true);
    expect(statusMagnetBtn.getAttribute("aria-pressed")).toBe("true");
    expect(h.app.getEffectiveGridSize()).toBe(h.state.gridSize);

    // 3. Uncheck sidebar Grid snapping while Cartesian stays visible -> override OFF
    fireEvent.click(sidebarCheckbox);
    expect(h.state.gridModeEnabled).toBe(true);
    expect(sidebarCheckbox.checked).toBe(false);
    expect(statusMagnetBtn.getAttribute("aria-pressed")).toBe("false");
    expect(h.app.getEffectiveGridSize()).toBeNull();

    // Switching to Isometric preserves explicit OFF override
    fireEvent.click(screen.getByTestId("engineering-status-grid-isometric"));
    expect(h.state.gridModeEnabled).toBe(true);
    expect(h.state.engineeringGridMode).toBe("isometric");
    expect(h.app.getEffectiveGridSize()).toBeNull();

    // 4. Click bottom magnet button -> restores snapping ON (clears override back to default)
    fireEvent.click(statusMagnetBtn);
    expect(sidebarCheckbox.checked).toBe(true);
    expect(statusMagnetBtn.getAttribute("aria-pressed")).toBe("true");
    expect(h.app.getEffectiveGridSize()).toBe(h.state.gridSize);

    // 5. Switch to Blank -> default snapping turns OFF; bottom magnet overrides snapping ON while Blank
    fireEvent.click(screen.getByTestId("engineering-grid-none"));
    expect(h.state.gridModeEnabled).toBe(false);
    expect(sidebarCheckbox.checked).toBe(false);
    expect(h.app.getEffectiveGridSize()).toBeNull();

    fireEvent.click(statusMagnetBtn);
    expect(h.state.gridModeEnabled).toBe(false);
    expect(sidebarCheckbox.checked).toBe(true);
    expect(statusMagnetBtn.getAttribute("aria-pressed")).toBe("true");
    expect(h.app.getEffectiveGridSize()).toBe(h.state.gridSize);
  });
});
