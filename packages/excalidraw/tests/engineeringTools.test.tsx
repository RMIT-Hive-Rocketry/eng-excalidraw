import React from "react";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  ARROW_TYPE,
  DEFAULT_SIDEBAR,
  ENGINEERING_SIDEBAR_TAB,
  KEYS,
  ROUGHNESS,
} from "@excalidraw/common";
import {
  getBoundTextElement,
  getCommonBounds,
  getHoveredElementForBinding,
  isArrowElement,
  isTextElement,
  updateBoundElements,
} from "@excalidraw/element";
import {
  ELECTRICAL_SYMBOLS,
  ELECTRICAL_SYMBOLS_IEC,
  PID_SYMBOLS,
  computeDraggedSchematicLayout,
  fromAlphaSequence,
  getNextBalloonNumber,
  parseBalloonLabel,
} from "@excalidraw/engineering";
import { pointFrom, type GlobalPoint } from "@excalidraw/math";

import {
  ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY,
  ENGINEERING_PINNED_PALETTES_STORAGE_KEY,
  ENGINEERING_PINNED_PALETTE_VIEW_MODES_STORAGE_KEY,
} from "../components/App.engineering";
import { ENGINEERING_TOOLS_SEEN_STORAGE_KEY } from "../components/Engineering/EngineeringToolsDropdown";
import {
  PINNED_PALETTE_LIST_WIDTH_PX,
  shouldDockPinnedPalettesToSide,
} from "../components/Engineering/PinnedSymbolPalettes";
import { getShapeActionPredicates } from "../components/shapeActionPredicates";
import {
  bakeEngineeringElementsForStandardExcalidraw,
  needsEngineeringExportBaking,
} from "../data/engineeringCompat";
import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { Keyboard, Pointer } from "./helpers/ui";
import { GlobalTestState, render } from "./test-utils";

const { h } = window;
const mouse = new Pointer("mouse");

describe("Engineering annotation kit, sidebar & toolbar", () => {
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

  it("keeps unlocked numbered balloon tool active across consecutive placements until Escape", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    const trigger = document.querySelector(
      '[data-testid="toolbar-engineering-trigger"]',
    ) as HTMLElement;
    fireEvent.click(trigger);

    const balloonItem = await screen.findByTestId("toolbar-balloon");
    fireEvent.click(balloonItem);
    expect(h.state.activeTool.type).toBe("balloon");
    expect(h.state.activeTool.locked).toBe(false);

    // Must remain on balloon across multiple placements without locking tool
    mouse.clickAt(100, 100);
    expect(h.state.activeTool.type).toBe("balloon");
    mouse.clickAt(180, 100);
    expect(h.state.activeTool.type).toBe("balloon");
    mouse.clickAt(260, 100);
    expect(h.state.activeTool.type).toBe("balloon");

    const nonDeleted = h.app.scene.getNonDeletedElements();
    const balloons = nonDeleted.filter(
      (el) => el.customData?.engineering?.kind === "balloon",
    );
    expect(balloons).toHaveLength(3);

    const elementsMap = h.app.scene.getNonDeletedElementsMap();
    expect(
      balloons.map((b) => getBoundTextElement(b, elementsMap)?.text),
    ).toEqual(["1", "2", "3"]);

    // Switch to alpha style with prefix
    API.setAppState({
      engineeringBalloonStyle: "alpha",
      engineeringBalloonPrefix: "D-",
      engineeringBalloonCounter: 1,
    });
    mouse.clickAt(340, 100);
    const updatedMap = h.app.scene.getNonDeletedElementsMap();
    const alphaBalloon = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.customData?.engineering?.kind === "balloon")
      .at(-1)!;
    expect(getBoundTextElement(alphaBalloon, updatedMap)?.text).toBe("D-A");

    // Escape exits balloon tool back to selection
    Keyboard.keyPress(KEYS.ESCAPE, GlobalTestState.interactiveCanvas);
    expect(h.state.activeTool.type).toBe("selection");
  });

  it("places 2-click leader callout and opens grouped text box on flat shelf with prompt", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    act(() => {
      h.app.setActiveTool({ type: "leader" });
    });
    mouse.clickAt(100, 120);
    mouse.clickAt(180, 70);

    const leader = h.app.scene
      .getNonDeletedElements()
      .find((el) => el.customData?.engineering?.kind === "leader") as any;
    expect(leader).toBeTruthy();
    expect(leader.type).toBe("arrow");
    expect(leader.startArrowhead).toBe("arrow");
    expect(leader.points).toHaveLength(3);
    // Landing extends right by 72px
    expect(leader.points[2][0]).toBeCloseTo(80 + 72, 4);

    const textarea = document.querySelector(
      ".excalidraw-wysiwyg",
    ) as HTMLTextAreaElement;
    expect(textarea).toBeTruthy();
    expect(textarea.placeholder).toBe("Enter callout text...");

    fireEvent.input(textarea, { target: { value: "M6 TAP" } });
    Keyboard.keyPress(KEYS.ESCAPE, textarea);

    const textEl = h.app.scene
      .getNonDeletedElements()
      .find((el) => el.type === "text") as any;
    expect(textEl).toBeTruthy();
    expect(textEl.text).toBe("M6 TAP");
    expect(textEl.groupIds).toEqual(leader.groupIds);
    expect(textEl.x).toBeGreaterThanOrEqual(180);
    expect(textEl.y).toBeLessThan(70);
  });

  it("activates electrical_symbol tool on selection, places grouped symbol at clicked canvas point, cancels on Escape, and repeats when locked", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    // Open Engineering tools -> Electrical symbols submenu and pick Resistor
    const trigger = document.querySelector(
      '[data-testid="toolbar-engineering-trigger"]',
    ) as HTMLElement;
    fireEvent.click(trigger);

    const subTrigger = await screen.findByTestId(
      "toolbar-electrical-symbols-trigger",
    );
    fireEvent.click(subTrigger);
    const resistorItem = await screen.findByTestId(
      "toolbar-electrical-resistor",
    );
    fireEvent.click(resistorItem);

    // Tool is armed, nothing placed on canvas until user clicks
    expect(h.state.activeTool.type).toBe("electrical_symbol");
    expect(h.app.engineering.getSelectedElectricalSymbol()).toBe("resistor");
    expect(h.app.scene.getNonDeletedElements()).toHaveLength(0);

    // Click at (320, 240) -> resistor placed centered there & tool reverts to selection
    mouse.clickAt(320, 240);
    const elementsAfterResistor = h.app.scene.getNonDeletedElements();
    expect(elementsAfterResistor).toHaveLength(3);
    expect(elementsAfterResistor[0].type).toBe("line");
    expect(
      elementsAfterResistor.filter(
        (el) => el.customData?.engineering?.kind === "symbol_port",
      ),
    ).toHaveLength(2);
    expect(elementsAfterResistor[0].groupIds).toHaveLength(1);
    const [rMinX, rMinY, rMaxX, rMaxY] = getCommonBounds(elementsAfterResistor);
    expect((rMinX + rMaxX) / 2).toBeCloseTo(320, 1);
    expect((rMinY + rMaxY) / 2).toBeCloseTo(240, 1);
    expect(h.state.activeTool.type).toBe("selection");

    // Selecting Battery then pressing Escape cancels without adding anything
    act(() => {
      h.app.engineering.selectElectricalSymbol("battery");
    });
    expect(h.state.activeTool.type).toBe("electrical_symbol");
    expect(h.app.scene.getNonDeletedElements()).toHaveLength(
      elementsAfterResistor.length,
    );
    Keyboard.keyPress(KEYS.ESCAPE, GlobalTestState.interactiveCanvas);
    expect(h.state.activeTool.type).toBe("selection");
    expect(h.app.scene.getNonDeletedElements()).toHaveLength(
      elementsAfterResistor.length,
    );

    // With tool lock enabled, Capacitor stays active for consecutive placements
    act(() => {
      h.app.toggleLock();
    });
    act(() => {
      h.app.engineering.selectElectricalSymbol("capacitor");
    });
    expect(h.state.activeTool.locked).toBe(true);
    expect(h.state.activeTool.type).toBe("electrical_symbol");

    mouse.clickAt(200, 300);
    expect(h.state.activeTool.type).toBe("electrical_symbol");
    const afterCap1 = h.app.scene.getNonDeletedElements();
    expect(afterCap1.length).toBeGreaterThan(2);
    const cap1Elements = afterCap1.slice(elementsAfterResistor.length);
    const cap1GroupId = cap1Elements[0].groupIds[0];
    expect(cap1GroupId).toBeTruthy();
    expect(cap1Elements.every((el) => el.groupIds.includes(cap1GroupId))).toBe(
      true,
    );
    const [c1MinX, c1MinY, c1MaxX, c1MaxY] = getCommonBounds(cap1Elements);
    expect((c1MinX + c1MaxX) / 2).toBeCloseTo(200, 1);
    expect((c1MinY + c1MaxY) / 2).toBeCloseTo(300, 1);

    mouse.clickAt(450, 300);
    expect(h.state.activeTool.type).toBe("electrical_symbol");
    const afterCap2 = h.app.scene.getNonDeletedElements();
    const cap2Elements = afterCap2.slice(afterCap1.length);
    const cap2GroupId = cap2Elements[0].groupIds[0];
    expect(cap2GroupId).toBeTruthy();
    expect(cap2GroupId).not.toBe(cap1GroupId);
    const [c2MinX, c2MinY, c2MaxX, c2MaxY] = getCommonBounds(cap2Elements);
    expect((c2MinX + c2MaxX) / 2).toBeCloseTo(450, 1);
    expect((c2MinY + c2MaxY) / 2).toBeCloseTo(300, 1);
  });

  it("activates pid_symbol tool on selection, places grouped symbol at clicked canvas point, cancels on Escape, and repeats when locked", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    // Open Engineering tools -> P&ID symbols submenu and pick Solenoid Valve
    const trigger = document.querySelector(
      '[data-testid="toolbar-engineering-trigger"]',
    ) as HTMLElement;
    fireEvent.click(trigger);

    const subTrigger = await screen.findByTestId("toolbar-pid-symbols-trigger");
    fireEvent.click(subTrigger);
    const solenoidItem = await screen.findByTestId(
      "toolbar-pid-solenoid_valve",
    );
    fireEvent.click(solenoidItem);

    // Tool is armed, nothing placed on canvas until user clicks
    expect(h.state.activeTool.type).toBe("pid_symbol");
    expect(h.app.engineering.getSelectedPidSymbol()).toBe("solenoid_valve");
    expect(h.app.scene.getNonDeletedElements()).toHaveLength(0);

    // Click at (320, 240) -> solenoid valve placed centered there & tool reverts to selection
    mouse.clickAt(320, 240);
    const elementsAfterSolenoid = h.app.scene.getNonDeletedElements();
    expect(elementsAfterSolenoid.length).toBeGreaterThanOrEqual(6);
    const solenoidGroupId = elementsAfterSolenoid[0].groupIds[0];
    expect(solenoidGroupId).toBeTruthy();
    expect(
      elementsAfterSolenoid.every((el) =>
        el.groupIds.includes(solenoidGroupId),
      ),
    ).toBe(true);
    expect(elementsAfterSolenoid.some((el) => el.type === "rectangle")).toBe(
      true,
    );
    expect(
      elementsAfterSolenoid.some((el) => el.type === "text" && el.text === "S"),
    ).toBe(true);
    expect(elementsAfterSolenoid.some((el) => el.type === "line")).toBe(true);
    const [sMinX, sMinY, sMaxX, sMaxY] = getCommonBounds(
      elementsAfterSolenoid.filter(
        (el) => el.customData?.engineering?.kind !== "symbol_port",
      ),
    );
    expect((sMinX + sMaxX) / 2).toBeCloseTo(320, 1);
    expect((sMinY + sMaxY) / 2).toBeCloseTo(240, 1);
    expect(h.state.activeTool.type).toBe("selection");

    // Selecting Relief Valve then pressing Escape cancels without adding anything
    act(() => {
      h.app.engineering.selectPidSymbol("relief_valve");
    });
    expect(h.state.activeTool.type).toBe("pid_symbol");
    expect(h.app.scene.getNonDeletedElements()).toHaveLength(
      elementsAfterSolenoid.length,
    );
    Keyboard.keyPress(KEYS.ESCAPE, GlobalTestState.interactiveCanvas);
    expect(h.state.activeTool.type).toBe("selection");
    expect(h.app.scene.getNonDeletedElements()).toHaveLength(
      elementsAfterSolenoid.length,
    );

    // With tool lock enabled, Ball Valve stays active for consecutive placements
    act(() => {
      h.app.toggleLock();
    });
    act(() => {
      h.app.engineering.selectPidSymbol("ball_valve");
    });
    expect(h.state.activeTool.locked).toBe(true);
    expect(h.state.activeTool.type).toBe("pid_symbol");

    mouse.clickAt(200, 300);
    expect(h.state.activeTool.type).toBe("pid_symbol");
    const afterBall1 = h.app.scene.getNonDeletedElements();
    const ball1Elements = afterBall1.slice(elementsAfterSolenoid.length);
    expect(ball1Elements.length).toBeGreaterThanOrEqual(4);
    const ball1GroupId = ball1Elements[0].groupIds[0];
    expect(ball1GroupId).toBeTruthy();
    expect(
      ball1Elements.every((el) => el.groupIds.includes(ball1GroupId)),
    ).toBe(true);
    const [b1MinX, b1MinY, b1MaxX, b1MaxY] = getCommonBounds(ball1Elements);
    expect((b1MinX + b1MaxX) / 2).toBeCloseTo(200, 1);
    expect((b1MinY + b1MaxY) / 2).toBeCloseTo(300, 1);

    mouse.clickAt(450, 300);
    expect(h.state.activeTool.type).toBe("pid_symbol");
    const afterBall2 = h.app.scene.getNonDeletedElements();
    const ball2Elements = afterBall2.slice(afterBall1.length);
    const ball2GroupId = ball2Elements[0].groupIds[0];
    expect(ball2GroupId).toBeTruthy();
    expect(ball2GroupId).not.toBe(ball1GroupId);
    const [b2MinX, b2MinY, b2MaxX, b2MaxY] = getCommonBounds(ball2Elements);
    expect((b2MinX + b2MaxX) / 2).toBeCloseTo(450, 1);
    expect((b2MinY + b2MaxY) / 2).toBeCloseTo(300, 1);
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

    // Switch grid to Cartesian, Isometric, Polar, then back to Blank (none)
    fireEvent.click(screen.getByTestId("engineering-grid-cartesian"));
    expect(h.state.gridModeEnabled).toBe(true);
    expect(h.state.engineeringGridMode).toBe("cartesian");

    fireEvent.click(screen.getByTestId("engineering-grid-isometric"));
    expect(h.state.gridModeEnabled).toBe(true);
    expect(h.state.engineeringGridMode).toBe("isometric");

    fireEvent.click(screen.getByTestId("engineering-grid-polar"));
    expect(h.state.gridModeEnabled).toBe(true);
    expect(h.state.engineeringGridMode).toBe("polar");

    fireEvent.click(screen.getByTestId("engineering-grid-none"));
    expect(h.state.gridModeEnabled).toBe(false);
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

  it("pins and unpins Electrical and P&ID symbol palettes beside the top toolbar and places symbols on canvas click", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    const trigger = document.querySelector(
      '[data-testid="toolbar-engineering-trigger"]',
    ) as HTMLElement;

    // 1. Open Electrical symbols submenu and click top-right pin button
    fireEvent.click(trigger);
    fireEvent.click(
      await screen.findByTestId("toolbar-electrical-symbols-trigger"),
    );
    const electricalPinBtn = await screen.findByTestId(
      "toolbar-electrical-pin-btn",
    );
    fireEvent.click(electricalPinBtn);

    expect(
      window.localStorage.getItem(ENGINEERING_PINNED_PALETTES_STORAGE_KEY),
    ).toBe(JSON.stringify(["electrical"]));
    const topCenter = document.querySelector(".exc-region-top-center");
    expect(topCenter).toBeTruthy();
    const electricalPalette = await screen.findByTestId(
      "pinned-palette-electrical",
    );
    expect(topCenter?.contains(electricalPalette)).toBe(true);
    const pinnedContainer = screen.getByTestId("engineering-pinned-palettes");
    expect(pinnedContainer.getAttribute("data-placement")).toBe("top");
    expect(
      pinnedContainer.classList.contains("engineering-pinned-palettes--top"),
    ).toBe(true);
    expect(
      window.localStorage.getItem(ENGINEERING_PINNED_PALETTES_STORAGE_KEY),
    ).toBe(JSON.stringify(["electrical"]));
    await waitFor(() => {
      expect(screen.queryByTestId("toolbar-electrical-pin-btn")).toBeNull();
    });

    // 2. Select Resistor from pinned palette and click canvas at (320, 240)
    fireEvent.click(screen.getByTestId("pinned-electrical-resistor"));
    expect(h.state.activeTool.type).toBe("electrical_symbol");
    expect(h.app.engineering.getSelectedElectricalSymbol()).toBe("resistor");
    mouse.clickAt(320, 240);

    const afterResistor = h.app.scene.getNonDeletedElements();
    expect(afterResistor).toHaveLength(3);
    expect(
      afterResistor.filter(
        (el) => el.customData?.engineering?.kind === "symbol_port",
      ),
    ).toHaveLength(2);
    const [rMinX, rMinY, rMaxX, rMaxY] = getCommonBounds(afterResistor);
    expect((rMinX + rMaxX) / 2).toBeCloseTo(320, 1);
    expect((rMinY + rMaxY) / 2).toBeCloseTo(240, 1);

    // 3. Open P&ID symbols submenu and pin it alongside Electrical
    fireEvent.click(trigger);
    fireEvent.click(await screen.findByTestId("toolbar-pid-symbols-trigger"));
    const pidPinBtn = await screen.findByTestId("toolbar-pid-pin-btn");
    fireEvent.click(pidPinBtn);

    expect(await screen.findByTestId("pinned-palette-pid")).toBeTruthy();
    expect(screen.getByTestId("pinned-palette-electrical")).toBeTruthy();
    expect(
      window.localStorage.getItem(ENGINEERING_PINNED_PALETTES_STORAGE_KEY),
    ).toBe(JSON.stringify(["electrical", "pid"]));

    // 4. Select Ball Valve from pinned P&ID palette and click canvas at (480, 240)
    fireEvent.click(screen.getByTestId("pinned-pid-ball_valve"));
    expect(h.state.activeTool.type).toBe("pid_symbol");
    expect(h.app.engineering.getSelectedPidSymbol()).toBe("ball_valve");
    mouse.clickAt(480, 240);

    const afterBallValve = h.app.scene.getNonDeletedElements();
    const ballValveEls = afterBallValve.slice(afterResistor.length);
    expect(ballValveEls.length).toBeGreaterThanOrEqual(4);
    const [bMinX, bMinY, bMaxX, bMaxY] = getCommonBounds(ballValveEls);
    expect((bMinX + bMaxX) / 2).toBeCloseTo(480, 1);
    expect((bMinY + bMaxY) / 2).toBeCloseTo(240, 1);

    // 5. Unpin Electrical first, then P&ID
    fireEvent.click(screen.getByTestId("pinned-palette-electrical-unpin"));
    expect(screen.queryByTestId("pinned-palette-electrical")).toBeNull();
    expect(screen.getByTestId("pinned-palette-pid")).toBeTruthy();
    expect(
      window.localStorage.getItem(ENGINEERING_PINNED_PALETTES_STORAGE_KEY),
    ).toBe(JSON.stringify(["pid"]));

    fireEvent.click(screen.getByTestId("pinned-palette-pid-unpin"));
    expect(screen.queryByTestId("engineering-pinned-palettes")).toBeNull();
    expect(
      window.localStorage.getItem(ENGINEERING_PINNED_PALETTES_STORAGE_KEY),
    ).toBe(JSON.stringify([]));
  });

  describe("shouldDockPinnedPalettesToSide", () => {
    const makeRect = (left: number, right: number) => ({
      left,
      right,
      width: Math.max(0, right - left),
    });

    it("keeps 1 or 2 palettes along the top on wide viewports", () => {
      const cols = makeRect(0, 1440);
      const toolbar = makeRect(390, 1050);
      const topRight = [makeRect(1400, 1436)];

      expect(
        shouldDockPinnedPalettesToSide({
          columnsRect: cols,
          toolbarRect: toolbar,
          topRightItemRects: topRight,
          paletteCount: 1,
        }),
      ).toBe(false);
      expect(
        shouldDockPinnedPalettesToSide({
          columnsRect: cols,
          toolbarRect: toolbar,
          topRightItemRects: topRight,
          paletteCount: 2,
        }),
      ).toBe(false);
    });

    it("docks the second palette when space fits 1 but not 2, and docks all on narrow viewports", () => {
      const mediumCols = makeRect(0, 1280);
      const mediumToolbar = makeRect(310, 970);
      const mediumTopRight = [makeRect(1240, 1276)];

      expect(
        shouldDockPinnedPalettesToSide({
          columnsRect: mediumCols,
          toolbarRect: mediumToolbar,
          topRightItemRects: mediumTopRight,
          paletteCount: 1,
        }),
      ).toBe(false);
      expect(
        shouldDockPinnedPalettesToSide({
          columnsRect: mediumCols,
          toolbarRect: mediumToolbar,
          topRightItemRects: mediumTopRight,
          paletteCount: 2,
        }),
      ).toBe(true);

      expect(
        shouldDockPinnedPalettesToSide({
          columnsRect: makeRect(0, 1020),
          toolbarRect: makeRect(180, 840),
          topRightItemRects: [makeRect(980, 1016)],
          paletteCount: 1,
        }),
      ).toBe(true);
    });

    it("uses columnsRect edge when top-right has no visible items, handles jsdom zero rects, and respects RTL", () => {
      // No top-right items (e.g., docked sidebar hides trigger)
      expect(
        shouldDockPinnedPalettesToSide({
          columnsRect: makeRect(0, 1200),
          toolbarRect: makeRect(270, 930),
          topRightItemRects: [],
          paletteCount: 1,
        }),
      ).toBe(false);

      // Unmeasurable jsdom zero rects default safely to top
      expect(
        shouldDockPinnedPalettesToSide({
          columnsRect: makeRect(0, 0),
          toolbarRect: makeRect(0, 0),
          topRightItemRects: [],
          paletteCount: 2,
        }),
      ).toBe(false);

      // RTL checks left-hand clearance from top-right cluster
      expect(
        shouldDockPinnedPalettesToSide({
          columnsRect: makeRect(0, 1440),
          toolbarRect: makeRect(390, 1050),
          topRightItemRects: [makeRect(4, 40)],
          paletteCount: 2,
          isRTL: true,
        }),
      ).toBe(false);
      expect(
        shouldDockPinnedPalettesToSide({
          columnsRect: makeRect(0, 1020),
          toolbarRect: makeRect(180, 840),
          topRightItemRects: [makeRect(4, 40)],
          paletteCount: 1,
          isRTL: true,
        }),
      ).toBe(true);
    });
  });

  it("flows pinned palettes horizontally at the top and docks vertically on the right side when window narrows", async () => {
    let viewportWidth = 1440;
    const origGetBoundingClientRect =
      HTMLElement.prototype.getBoundingClientRect;
    const rectSpy = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: HTMLElement) {
        if (
          this.classList.contains("excalidraw-container") ||
          this.classList.contains("exc-region-columns")
        ) {
          return {
            x: 0,
            y: 0,
            left: 0,
            top: 0,
            right: viewportWidth,
            bottom: 800,
            width: viewportWidth,
            height: 800,
            toJSON: () => ({}),
          } as DOMRect;
        }
        if (this.classList.contains("App-toolbar-container")) {
          const toolbarWidth = 660;
          const left = (viewportWidth - toolbarWidth) / 2;
          return {
            x: left,
            y: 16,
            left,
            top: 16,
            right: left + toolbarWidth,
            bottom: 60,
            width: toolbarWidth,
            height: 44,
            toJSON: () => ({}),
          } as DOMRect;
        }
        if (
          this.parentElement?.classList.contains("exc-region-top-right-content")
        ) {
          const left = viewportWidth - 40;
          return {
            x: left,
            y: 16,
            left,
            top: 16,
            right: viewportWidth - 4,
            bottom: 52,
            width: 36,
            height: 36,
            toJSON: () => ({}),
          } as DOMRect;
        }
        return origGetBoundingClientRect.call(this);
      });

    try {
      window.localStorage.setItem(
        ENGINEERING_PINNED_PALETTES_STORAGE_KEY,
        JSON.stringify(["electrical", "pid"]),
      );

      await render(<Excalidraw />);

      const topCenter = document.querySelector(".exc-region-top-center");
      const centerRight = document.querySelector(".exc-region-center-right");
      expect(topCenter).toBeTruthy();
      expect(centerRight).toBeTruthy();

      const topContainer = await screen.findByTestId(
        "engineering-pinned-palettes",
      );
      expect(topContainer.getAttribute("data-placement")).toBe("top");
      expect(topCenter?.contains(topContainer)).toBe(true);
      expect(centerRight?.contains(topContainer)).toBe(false);

      // Shrink window so palettes cannot fit beside the top toolbar
      viewportWidth = 1000;
      act(() => {
        window.dispatchEvent(new Event("resize"));
      });

      await waitFor(() => {
        const sideContainer = screen.getByTestId("engineering-pinned-palettes");
        expect(sideContainer.getAttribute("data-placement")).toBe("side");
        expect(
          sideContainer.classList.contains("engineering-pinned-palettes--side"),
        ).toBe(true);
        expect(centerRight?.contains(sideContainer)).toBe(true);
        expect(topCenter?.contains(sideContainer)).toBe(false);
      });

      // Clicking a symbol from the side-docked palette still works
      fireEvent.click(screen.getByTestId("pinned-pid-ball_valve"));
      expect(h.state.activeTool.type).toBe("pid_symbol");
      mouse.clickAt(480, 240);
      expect(h.app.scene.getNonDeletedElements().length).toBeGreaterThanOrEqual(
        4,
      );

      // Widen window back so palettes move back along the top
      viewportWidth = 1440;
      act(() => {
        window.dispatchEvent(new Event("resize"));
      });

      await waitFor(() => {
        const backAtTop = screen.getByTestId("engineering-pinned-palettes");
        expect(backAtTop.getAttribute("data-placement")).toBe("top");
        expect(topCenter?.contains(backAtTop)).toBe(true);
      });
    } finally {
      rectSpy.mockRestore();
    }
  });

  it("switches Electrical symbols between ANSI and IEC standards in dropdown and pinned palette", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    const trigger = document.querySelector(
      '[data-testid="toolbar-engineering-trigger"]',
    ) as HTMLElement;
    fireEvent.click(trigger);
    fireEvent.click(
      await screen.findByTestId("toolbar-electrical-symbols-trigger"),
    );

    const ansiBtn = await screen.findByTestId(
      "toolbar-electrical-standard-ansi",
    );
    const iecBtn = await screen.findByTestId("toolbar-electrical-standard-iec");
    expect(ansiBtn.getAttribute("aria-checked")).toBe("true");
    expect(iecBtn.getAttribute("aria-checked")).toBe("false");

    // Toggle to IEC inside dropdown without closing submenu
    fireEvent.click(iecBtn);
    expect(iecBtn.getAttribute("aria-checked")).toBe("true");
    expect(
      window.localStorage.getItem(ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY),
    ).toBe("iec");
    expect(screen.getByTestId("toolbar-electrical-resistor")).toBeTruthy();

    // Place IEC Resistor -> box (1 rectangle + 2 leads + 2 symbol ports)
    fireEvent.click(screen.getByTestId("toolbar-electrical-resistor"));
    mouse.clickAt(200, 200);
    const iecResistorEls = h.app.scene.getNonDeletedElements();
    expect(iecResistorEls).toHaveLength(5);
    expect(iecResistorEls.filter((el) => el.type === "rectangle")).toHaveLength(
      1,
    );
    expect(iecResistorEls.filter((el) => el.type === "line")).toHaveLength(2);
    expect(
      iecResistorEls.filter(
        (el) => el.customData?.engineering?.kind === "symbol_port",
      ),
    ).toHaveLength(2);

    // Place IEC Inductor -> filled rectangle + 2 leads
    act(() => {
      h.app.engineering.insertElectricalSymbol("inductor", [400, 200]);
    });
    const afterInductor = h.app.scene.getNonDeletedElements();
    const iecInductorEls = afterInductor.slice(iecResistorEls.length);
    const inductorRect = iecInductorEls.find((el) => el.type === "rectangle");
    expect(inductorRect).toBeTruthy();
    expect(inductorRect?.backgroundColor).toBe(inductorRect?.strokeColor);

    // Place IEC Op-Amp -> rectangular body + "∞" label
    act(() => {
      h.app.engineering.insertElectricalSymbol("opamp", [600, 200]);
    });
    const afterOpamp = h.app.scene.getNonDeletedElements();
    const iecOpampEls = afterOpamp.slice(afterInductor.length);
    expect(iecOpampEls.some((el) => el.type === "rectangle")).toBe(true);
    expect(
      iecOpampEls.some((el) => el.type === "text" && el.text === "∞"),
    ).toBe(true);

    // Pin Electrical palette and switch back to ANSI from pinned card
    fireEvent.click(trigger);
    fireEvent.click(
      await screen.findByTestId("toolbar-electrical-symbols-trigger"),
    );
    fireEvent.click(await screen.findByTestId("toolbar-electrical-pin-btn"));

    const pinnedIecBtn = await screen.findByTestId(
      "pinned-electrical-standard-iec",
    );
    const pinnedAnsiBtn = screen.getByTestId("pinned-electrical-standard-ansi");
    expect(pinnedIecBtn.getAttribute("aria-checked")).toBe("true");

    fireEvent.click(pinnedAnsiBtn);
    expect(pinnedAnsiBtn.getAttribute("aria-checked")).toBe("true");
    expect(
      window.localStorage.getItem(ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY),
    ).toBe("ansi");

    // Place ANSI Resistor from pinned card -> single zig-zag line + 2 ports
    fireEvent.click(screen.getByTestId("pinned-electrical-resistor"));
    mouse.clickAt(300, 360);
    const afterAnsiResistor = h.app.scene.getNonDeletedElements();
    const ansiResistorEls = afterAnsiResistor.slice(afterOpamp.length);
    expect(ansiResistorEls).toHaveLength(3);
    expect(ansiResistorEls.filter((el) => el.type === "line")).toHaveLength(1);
    expect(
      ansiResistorEls.filter(
        (el) => el.customData?.engineering?.kind === "symbol_port",
      ),
    ).toHaveLength(2);
  });

  it("creates bindable transparent symbol_port ellipses at all Electrical and P&ID symbol ports and snap-connects arrows", async () => {
    for (const def of [
      ...ELECTRICAL_SYMBOLS,
      ...ELECTRICAL_SYMBOLS_IEC,
      ...PID_SYMBOLS,
    ]) {
      expect(def.ports.length).toBeGreaterThanOrEqual(1);
      for (const [px, py] of def.ports) {
        expect(px).toBeGreaterThanOrEqual(0);
        expect(px).toBeLessThanOrEqual(def.width);
        expect(py).toBeGreaterThanOrEqual(0);
        expect(py).toBeLessThanOrEqual(def.height);
      }
    }

    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    // Place Resistor centered at (200, 300) -> 120x36 => ports at (140, 300) and (260, 300)
    act(() => {
      h.app.engineering.insertElectricalSymbol("resistor", [200, 300]);
    });
    const resistorEls = h.app.scene.getNonDeletedElements();
    const resistorGroupId = resistorEls[0].groupIds[0];
    const resistorPorts = resistorEls.filter(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(resistorPorts).toHaveLength(2);
    resistorPorts.forEach((port) => {
      expect(port.type).toBe("ellipse");
      expect(port.width).toBe(10);
      expect(port.height).toBe(10);
      expect(port.strokeColor).toBe("transparent");
      expect(port.backgroundColor).toBe("transparent");
      expect(port.groupIds).toContain(resistorGroupId);
    });
    expect(
      resistorPorts.map((p) => [p.x + p.width / 2, p.y + p.height / 2]),
    ).toEqual([
      [140, 300],
      [260, 300],
    ]);

    // Place Heat Exchanger centered at (500, 300) -> 104x60 => 4 ports
    act(() => {
      h.app.engineering.insertPidSymbol("heat_exchanger", [500, 300]);
    });
    const afterHx = h.app.scene.getNonDeletedElements();
    const hxEls = afterHx.slice(resistorEls.length);
    const hxGroupId = hxEls[0].groupIds[0];
    const hxPorts = hxEls.filter(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(hxPorts).toHaveLength(4);
    expect(hxPorts.every((port) => port.groupIds.includes(hxGroupId))).toBe(
      true,
    );
    expect(hxPorts.map((p) => [p.x + p.width / 2, p.y + p.height / 2])).toEqual(
      [
        [448, 300],
        [552, 300],
        [500, 270],
        [500, 330],
      ],
    );

    // Hit-testing binding targets at every port resolves to its symbol_port ellipse (not body shell)
    const elementsMap = h.app.scene.getNonDeletedElementsMap();
    for (const port of [...resistorPorts, ...hxPorts]) {
      const hovered = getHoveredElementForBinding(
        pointFrom<GlobalPoint>(
          port.x + port.width / 2,
          port.y + port.height / 2,
        ),
        afterHx,
        elementsMap,
        h.state.zoom,
      );
      expect(hovered?.id).toBe(port.id);
    }

    // Draw an arrow from resistor right port (260, 300) to heat exchanger left port (448, 300)
    act(() => {
      h.app.setActiveTool({ type: "arrow" });
    });
    mouse.downAt(260, 300);
    mouse.moveTo(448, 300);
    mouse.upAt(448, 300);

    const arrow = h.app.scene
      .getNonDeletedElements()
      .find((el) => isArrowElement(el));
    expect(arrow).toBeTruthy();
    expect(arrow?.startBinding?.elementId).toBe(resistorPorts[1].id);
    expect(arrow?.endBinding?.elementId).toBe(hxPorts[0].id);
  });

  it("centers PT, TT, FT, TC, and LC P&ID instrument text primitives inside their circles and shows menu items", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    const trigger = document.querySelector(
      '[data-testid="toolbar-engineering-trigger"]',
    ) as HTMLElement;
    fireEvent.click(trigger);
    fireEvent.click(await screen.findByTestId("toolbar-pid-symbols-trigger"));
    expect(await screen.findByTestId("toolbar-pid-thermocouple")).toBeTruthy();
    expect(await screen.findByTestId("toolbar-pid-load_cell")).toBeTruthy();

    const cases: Array<{
      id:
        | "pressure_sensor"
        | "temp_sensor"
        | "flow_meter"
        | "thermocouple"
        | "load_cell";
      label: string;
      center: [number, number];
    }> = [
      { id: "pressure_sensor", label: "PT", center: [200, 200] },
      { id: "temp_sensor", label: "TT", center: [350, 200] },
      { id: "flow_meter", label: "FT", center: [500, 200] },
      { id: "thermocouple", label: "TC", center: [650, 200] },
      { id: "load_cell", label: "LC", center: [800, 200] },
    ];

    let prevCount = 0;
    for (const testCase of cases) {
      act(() => {
        h.app.engineering.insertPidSymbol(testCase.id, testCase.center);
      });
      const allEls = h.app.scene.getNonDeletedElements();
      const symbolEls = allEls.slice(prevCount);
      prevCount = allEls.length;

      const circle = symbolEls.find(
        (el) =>
          el.type === "ellipse" &&
          el.customData?.engineering?.kind !== "symbol_port",
      );
      const labelEl = symbolEls.find(
        (el) => isTextElement(el) && el.text === testCase.label,
      );
      expect(circle).toBeTruthy();
      expect(labelEl && isTextElement(labelEl)).toBe(true);
      if (!circle || !labelEl || !isTextElement(labelEl)) {
        continue;
      }

      expect(labelEl.textAlign).toBe("center");
      expect(labelEl.verticalAlign).toBe("middle");
      expect(labelEl.x + labelEl.width / 2).toBeCloseTo(
        circle.x + circle.width / 2,
        1,
      );
      expect(labelEl.y + labelEl.height / 2).toBeCloseTo(
        circle.y + circle.height / 2,
        1,
      );
    }
  });

  it("computes finite dragged layouts and preserves ports across all Electrical (ANSI/IEC) and P&ID symbols", () => {
    const drags: Array<[[number, number], [number, number]]> = [
      [
        [100, 100],
        [340, 100],
      ],
      [
        [100, 100],
        [100, 340],
      ],
      [
        [100, 100],
        [280, 220],
      ],
    ];

    for (const def of [
      ...ELECTRICAL_SYMBOLS,
      ...ELECTRICAL_SYMBOLS_IEC,
      ...PID_SYMBOLS,
    ]) {
      for (const [start, end] of drags) {
        const layout = computeDraggedSchematicLayout(def, start, end);
        expect(layout.ports).toHaveLength(def.ports.length);
        expect(layout.primitives.length).toBeGreaterThanOrEqual(
          def.primitives.length,
        );
        for (const [px, py] of layout.ports) {
          expect(Number.isFinite(px)).toBe(true);
          expect(Number.isFinite(py)).toBe(true);
        }
        for (const prim of layout.primitives) {
          if (prim.kind === "line" || prim.kind === "arrow") {
            expect(prim.points.length).toBeGreaterThanOrEqual(2);
            for (const [x, y] of prim.points) {
              expect(Number.isFinite(x)).toBe(true);
              expect(Number.isFinite(y)).toBe(true);
            }
          } else if (prim.kind === "rectangle" || prim.kind === "ellipse") {
            expect(Number.isFinite(prim.cx)).toBe(true);
            expect(Number.isFinite(prim.cy)).toBe(true);
            expect(Number.isFinite(prim.angle)).toBe(true);
          } else {
            expect(Number.isFinite(prim.cx)).toBe(true);
            expect(Number.isFinite(prim.cy)).toBe(true);
          }
        }
      }
    }
  });

  it("places Falstad-style dragged Electrical symbols with extendable leads, live preview, rotation, and port snapping", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    // 1. ANSI Resistor horizontal drag 240px: single continuous polyline + ports at start/end + live preview
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    mouse.downAt(100, 200);
    mouse.moveTo(340, 200);

    const previewOverlay = h.app.engineering.getLiveOverlay();
    expect(previewOverlay?.kind).toBe("schematic_preview");
    if (previewOverlay?.kind === "schematic_preview") {
      expect(previewOverlay.ports).toHaveLength(2);
      expect(previewOverlay.ports[0][0]).toBeCloseTo(100, 1);
      expect(previewOverlay.ports[0][1]).toBeCloseTo(200, 1);
      expect(previewOverlay.ports[1][0]).toBeCloseTo(340, 1);
      expect(previewOverlay.ports[1][1]).toBeCloseTo(200, 1);
    }

    mouse.upAt(340, 200);
    expect(h.app.engineering.getLiveOverlay()).toBeNull();

    const resistorEls = h.app.scene.getNonDeletedElements();
    const resistorLines = resistorEls.filter((el) => el.type === "line");
    expect(resistorLines).toHaveLength(1);
    expect(resistorLines[0].x).toBeCloseTo(100, 1);
    expect(resistorLines[0].width).toBeCloseTo(240, 1);
    const resistorPorts = resistorEls.filter(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(resistorPorts).toHaveLength(2);
    expect(resistorPorts[0].x + resistorPorts[0].width / 2).toBeCloseTo(100, 1);
    expect(resistorPorts[0].y + resistorPorts[0].height / 2).toBeCloseTo(
      200,
      1,
    );
    expect(resistorPorts[1].x + resistorPorts[1].width / 2).toBeCloseTo(340, 1);
    expect(resistorPorts[1].y + resistorPorts[1].height / 2).toBeCloseTo(
      200,
      1,
    );

    // 2. Port-to-port snap: start Capacitor 5px away from Resistor's right port (340, 200) -> snaps to (340, 200)
    act(() => {
      h.app.engineering.selectElectricalSymbol("capacitor");
    });
    mouse.downAt(340, 205);
    mouse.moveTo(540, 200);
    const capPreview = h.app.engineering.getLiveOverlay();
    expect(capPreview?.kind).toBe("schematic_preview");
    if (capPreview?.kind === "schematic_preview") {
      expect(capPreview.snappedStart).toEqual([340, 200]);
    }
    mouse.upAt(540, 200);

    const afterCap = h.app.scene.getNonDeletedElements();
    const capPorts = afterCap
      .slice(resistorEls.length)
      .filter((el) => el.customData?.engineering?.kind === "symbol_port");
    expect(capPorts).toHaveLength(2);
    expect(capPorts[0].x + capPorts[0].width / 2).toBeCloseTo(340, 1);
    expect(capPorts[0].y + capPorts[0].height / 2).toBeCloseTo(200, 1);
    expect(capPorts[1].x + capPorts[1].width / 2).toBeCloseTo(540, 1);
    expect(capPorts[1].y + capPorts[1].height / 2).toBeCloseTo(200, 1);

    // 3. IEC Resistor vertical drag 220px downward -> rotated rectangle body + vertical leads
    act(() => {
      h.app.engineering.setElectricalStandard("iec");
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    mouse.downAt(420, 140);
    mouse.moveTo(420, 360);
    mouse.upAt(420, 360);

    const afterIec = h.app.scene.getNonDeletedElements();
    const iecEls = afterIec.slice(afterCap.length);
    const iecRect = iecEls.find((el) => el.type === "rectangle");
    expect(iecRect).toBeTruthy();
    expect(iecRect?.angle).toBeCloseTo(Math.PI / 2, 2);
    const iecPorts = iecEls.filter(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(
      iecPorts.map((p) => [p.x + p.width / 2, p.y + p.height / 2]),
    ).toEqual([
      [420, 140],
      [420, 360],
    ]);

    // 4. Ground horizontal drag rightward -> port 0 at start, ground bars rotated vertically at end
    act(() => {
      h.app.engineering.selectElectricalSymbol("ground");
    });
    mouse.downAt(540, 360);
    mouse.moveTo(640, 360);
    mouse.upAt(640, 360);

    const afterGnd = h.app.scene.getNonDeletedElements();
    const gndEls = afterGnd.slice(afterIec.length);
    const gndPort = gndEls.find(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(gndPort && gndPort.x + gndPort.width / 2).toBeCloseTo(540, 1);
    expect(gndPort && gndPort.y + gndPort.height / 2).toBeCloseTo(360, 1);
    const [, , gMaxX] = getCommonBounds(gndEls);
    expect(gMaxX).toBeGreaterThanOrEqual(660);

    // 5. Small click/jitter (< 12px) preserves original click-to-place behavior
    act(() => {
      h.app.engineering.setElectricalStandard("ansi");
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    mouse.downAt(160, 440);
    mouse.moveTo(164, 442);
    mouse.upAt(164, 442);

    const afterClick = h.app.scene.getNonDeletedElements();
    const clickEls = afterClick.slice(afterGnd.length);
    const [cMinX, cMinY, cMaxX, cMaxY] = getCommonBounds(clickEls);
    expect((cMinX + cMaxX) / 2).toBeCloseTo(160, 1);
    expect((cMinY + cMaxY) / 2).toBeCloseTo(440, 1);
  });

  it("places Falstad-style dragged P&ID symbols (solenoid_valve, tank, pressure_sensor) with upright sensors and extended stems", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    // 1. Solenoid Valve horizontal drag 220px -> pipe ports at ends, solenoid coil port 2 stays at midpoint
    act(() => {
      h.app.engineering.selectPidSymbol("solenoid_valve");
    });
    mouse.downAt(100, 200);
    mouse.moveTo(320, 200);
    mouse.upAt(320, 200);

    const solenoidEls = h.app.scene.getNonDeletedElements();
    const solenoidPorts = solenoidEls.filter(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(solenoidPorts).toHaveLength(3);
    expect(solenoidPorts[0].x + solenoidPorts[0].width / 2).toBeCloseTo(100, 1);
    expect(solenoidPorts[0].y + solenoidPorts[0].height / 2).toBeCloseTo(
      200,
      1,
    );
    expect(solenoidPorts[1].x + solenoidPorts[1].width / 2).toBeCloseTo(320, 1);
    expect(solenoidPorts[1].y + solenoidPorts[1].height / 2).toBeCloseTo(
      200,
      1,
    );
    expect(solenoidPorts[2].x + solenoidPorts[2].width / 2).toBeCloseTo(210, 1);
    expect(solenoidPorts[2].y + solenoidPorts[2].height / 2).toBeCloseTo(
      144,
      1,
    );

    // 2. Pressure Vessel / Tank vertical drag 220px downward -> extends top/bottom ports while staying upright
    act(() => {
      h.app.engineering.selectPidSymbol("tank");
    });
    mouse.downAt(460, 100);
    mouse.moveTo(460, 320);
    mouse.upAt(460, 320);

    const afterTank = h.app.scene.getNonDeletedElements();
    const tankPorts = afterTank
      .slice(solenoidEls.length)
      .filter((el) => el.customData?.engineering?.kind === "symbol_port");
    expect(tankPorts).toHaveLength(2);
    expect(tankPorts[0].x + tankPorts[0].width / 2).toBeCloseTo(460, 1);
    expect(tankPorts[0].y + tankPorts[0].height / 2).toBeCloseTo(100, 1);
    expect(tankPorts[1].x + tankPorts[1].width / 2).toBeCloseTo(460, 1);
    expect(tankPorts[1].y + tankPorts[1].height / 2).toBeCloseTo(320, 1);

    // 3. PT sensor diagonal drag from pipe tap -> upright circle + centered text at end, port 0 at start
    act(() => {
      h.app.engineering.selectPidSymbol("pressure_sensor");
    });
    mouse.downAt(210, 360);
    mouse.moveTo(270, 300);
    mouse.upAt(270, 300);

    const afterPt = h.app.scene.getNonDeletedElements();
    const ptEls = afterPt.slice(afterTank.length);
    const ptCircle = ptEls.find(
      (el) =>
        el.type === "ellipse" &&
        el.customData?.engineering?.kind !== "symbol_port",
    );
    const ptLabel = ptEls.find((el) => isTextElement(el) && el.text === "PT");
    const ptPort = ptEls.find(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(ptCircle).toBeTruthy();
    expect(ptLabel).toBeTruthy();
    expect(ptPort).toBeTruthy();
    if (ptCircle && ptLabel && isTextElement(ptLabel) && ptPort) {
      expect(ptCircle.angle).toBe(0);
      expect(ptCircle.x + ptCircle.width / 2).toBeCloseTo(270, 1);
      expect(ptCircle.y + ptCircle.height / 2).toBeCloseTo(300, 1);
      expect(ptLabel.angle).toBe(0);
      expect(ptLabel.textAlign).toBe("center");
      expect(ptLabel.x + ptLabel.width / 2).toBeCloseTo(270, 1);
      expect(ptLabel.y + ptLabel.height / 2).toBeCloseTo(300, 1);
      expect(ptPort.x + ptPort.width / 2).toBeCloseTo(210, 1);
      expect(ptPort.y + ptPort.height / 2).toBeCloseTo(360, 1);
    }
  });

  it("populates default Ω/H suffix and white inductor text when double-clicking IEC resistor or inductor body", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    act(() => {
      h.app.engineering.setElectricalStandard("iec");
      h.app.engineering.insertElectricalSymbol("resistor", [200, 200]);
    });
    const resistorRect = h.app.scene
      .getNonDeletedElements()
      .find((el) => el.type === "rectangle");
    expect(resistorRect).toBeTruthy();
    expect(resistorRect?.height).toBe(24);

    // Double-click center of IEC Resistor body -> pre-populated with "Ω" and caret at start
    mouse.doubleClickAt(200, 200);
    const resistorEditor = await waitFor(() => {
      const el = document.querySelector(
        ".excalidraw-wysiwyg",
      ) as HTMLTextAreaElement | null;
      expect(el).toBeTruthy();
      return el!;
    });
    expect(resistorEditor.value).toBe("Ω");
    await waitFor(() => {
      expect(resistorEditor.selectionStart).toBe(0);
      expect(resistorEditor.selectionEnd).toBe(0);
    });

    fireEvent.input(resistorEditor, { target: { value: "10kΩ" } });
    fireEvent.keyDown(resistorEditor, { key: KEYS.ESCAPE });

    await waitFor(() => {
      expect(document.querySelector(".excalidraw-wysiwyg")).toBeNull();
    });
    const boundResistorText = getBoundTextElement(
      resistorRect!,
      h.app.scene.getNonDeletedElementsMap(),
    );
    expect(boundResistorText?.originalText).toBe("10kΩ");
    expect(resistorRect?.height).toBe(24);

    // Re-double-click edits existing "10kΩ" without duplicating "Ω"
    mouse.doubleClickAt(200, 200);
    const resistorReEdit = await waitFor(() => {
      const el = document.querySelector(
        ".excalidraw-wysiwyg",
      ) as HTMLTextAreaElement | null;
      expect(el).toBeTruthy();
      return el!;
    });
    expect(resistorReEdit.value).toBe("10kΩ");
    fireEvent.keyDown(resistorReEdit, { key: KEYS.ESCAPE });
    await waitFor(() => {
      expect(document.querySelector(".excalidraw-wysiwyg")).toBeNull();
    });

    // Place IEC Inductor centered at (440, 200) -> pre-populated with "H" and white strokeColor
    const beforeInductorCount = h.app.scene.getNonDeletedElements().length;
    act(() => {
      h.app.engineering.insertElectricalSymbol("inductor", [440, 200]);
    });
    const inductorRect = h.app.scene
      .getNonDeletedElements()
      .slice(beforeInductorCount)
      .find((el) => el.type === "rectangle");
    expect(inductorRect).toBeTruthy();
    expect(inductorRect?.height).toBe(20);

    mouse.doubleClickAt(440, 200);
    const inductorEditor = await waitFor(() => {
      const el = document.querySelector(
        ".excalidraw-wysiwyg",
      ) as HTMLTextAreaElement | null;
      expect(el).toBeTruthy();
      return el!;
    });
    expect(inductorEditor.value).toBe("H");
    await waitFor(() => {
      expect(inductorEditor.selectionStart).toBe(0);
      expect(inductorEditor.selectionEnd).toBe(0);
    });

    const editingInductorText = h.app.state.editingTextElement;
    expect(editingInductorText?.strokeColor).toBe("#ffffff");
    expect(editingInductorText?.fontSize).toBeLessThanOrEqual(12);

    fireEvent.input(inductorEditor, { target: { value: "10mH" } });
    fireEvent.keyDown(inductorEditor, { key: KEYS.ESCAPE });

    await waitFor(() => {
      expect(document.querySelector(".excalidraw-wysiwyg")).toBeNull();
    });
    const boundInductorText = getBoundTextElement(
      inductorRect!,
      h.app.scene.getNonDeletedElementsMap(),
    );
    expect(boundInductorText?.originalText).toBe("10mH");
    expect(boundInductorText?.strokeColor).toBe("#ffffff");
    expect(inductorRect?.height).toBe(20);
  });

  it("parses balloon labels cleanly and tracks highest balloon across deletions, renames, manual overrides, and prefix switches", async () => {
    // Unit checks for parsing helpers & getNextBalloonNumber
    expect(fromAlphaSequence("A")).toBe(1);
    expect(fromAlphaSequence("Z")).toBe(26);
    expect(fromAlphaSequence("AA")).toBe(27);
    expect(fromAlphaSequence("B-1")).toBeNull();

    expect(parseBalloonLabel("12", "", "numeric")).toBe(12);
    expect(parseBalloonLabel("B-04", "B-", "numeric")).toBe(4);
    expect(parseBalloonLabel("D-AB", "D-", "alpha")).toBe(28);
    expect(parseBalloonLabel("4", "B-", "numeric")).toBeNull();

    expect(
      getNextBalloonNumber(
        [
          {
            id: "b1",
            type: "ellipse",
            customData: {
              engineering: {
                kind: "balloon",
                number: 1,
                prefix: "",
                style: "numeric",
              },
            },
            boundElements: [{ type: "text", id: "t1" }],
          },
          {
            id: "t1",
            type: "text",
            containerId: "b1",
            originalText: "9",
            text: "9",
          },
          {
            id: "b2",
            type: "ellipse",
            isDeleted: true,
            customData: {
              engineering: {
                kind: "balloon",
                number: 42,
                prefix: "",
                style: "numeric",
              },
            },
          },
        ],
        "",
        "numeric",
      ),
    ).toBe(10);

    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    const getBalloons = () =>
      h.app.scene
        .getNonDeletedElements()
        .filter((el) => el.customData?.engineering?.kind === "balloon");

    // 1. Place balloons 1, 2, 3 -> counter becomes 4
    act(() => {
      h.app.setActiveTool({ type: "balloon" });
    });
    mouse.clickAt(100, 120);
    mouse.clickAt(180, 120);
    mouse.clickAt(260, 120);
    expect(getBalloons()).toHaveLength(3);
    expect(h.state.engineeringBalloonCounter).toBe(4);

    // 2. Delete balloon 3 -> counter drops to 3, placing next creates "3"
    Keyboard.keyPress(KEYS.ESCAPE, GlobalTestState.interactiveCanvas);
    const balloon3 = getBalloons()[2];
    API.setSelectedElements([balloon3]);
    Keyboard.keyPress(KEYS.DELETE, GlobalTestState.interactiveCanvas);
    expect(getBalloons()).toHaveLength(2);
    expect(h.state.engineeringBalloonCounter).toBe(3);

    act(() => {
      h.app.setActiveTool({ type: "balloon" });
    });
    mouse.clickAt(260, 120);
    expect(getBalloons()).toHaveLength(3);
    expect(
      getBoundTextElement(
        getBalloons()[2],
        h.app.scene.getNonDeletedElementsMap(),
      )?.text,
    ).toBe("3");
    expect(h.state.engineeringBalloonCounter).toBe(4);

    // 3. Delete middle balloon 2 -> highest is still 3, so counter remains 4
    Keyboard.keyPress(KEYS.ESCAPE, GlobalTestState.interactiveCanvas);
    API.setSelectedElements([getBalloons()[1]]);
    Keyboard.keyPress(KEYS.DELETE, GlobalTestState.interactiveCanvas);
    expect(getBalloons()).toHaveLength(2);
    expect(h.state.engineeringBalloonCounter).toBe(4);

    // 4. Double-click balloon 3 and rename to "10" -> counter updates to 11 + metadata syncs
    mouse.doubleClickAt(260, 120);
    const renameUpEditor = await waitFor(() => {
      const el = document.querySelector(
        ".excalidraw-wysiwyg",
      ) as HTMLTextAreaElement | null;
      expect(el).toBeTruthy();
      return el!;
    });
    fireEvent.input(renameUpEditor, { target: { value: "10" } });
    fireEvent.keyDown(renameUpEditor, { key: KEYS.ESCAPE });
    await waitFor(() => {
      expect(document.querySelector(".excalidraw-wysiwyg")).toBeNull();
    });
    expect(h.state.engineeringBalloonCounter).toBe(11);
    expect(getBalloons()[1].customData?.engineering?.number).toBe(10);

    // 5. Rename "10" down to "2" -> counter drops to 3, next placement creates "3"
    mouse.doubleClickAt(260, 120);
    const renameDownEditor = await waitFor(() => {
      const el = document.querySelector(
        ".excalidraw-wysiwyg",
      ) as HTMLTextAreaElement | null;
      expect(el).toBeTruthy();
      return el!;
    });
    fireEvent.input(renameDownEditor, { target: { value: "2" } });
    fireEvent.keyDown(renameDownEditor, { key: KEYS.ESCAPE });
    await waitFor(() => {
      expect(document.querySelector(".excalidraw-wysiwyg")).toBeNull();
    });
    expect(h.state.engineeringBalloonCounter).toBe(3);

    act(() => {
      h.app.setActiveTool({ type: "balloon" });
    });
    mouse.clickAt(340, 120);
    expect(
      getBoundTextElement(
        getBalloons()[2],
        h.app.scene.getNonDeletedElementsMap(),
      )?.text,
    ).toBe("3");
    expect(h.state.engineeringBalloonCounter).toBe(4);

    // 6. Prefix switch in sidebar updates counter per prefix and restores on return
    Keyboard.keyPress(KEYS.ESCAPE, GlobalTestState.interactiveCanvas);
    API.setAppState({
      openSidebar: {
        name: DEFAULT_SIDEBAR.name,
        tab: ENGINEERING_SIDEBAR_TAB,
      },
    });
    const prefixInput = await screen.findByPlaceholderText("B-");
    fireEvent.change(prefixInput, { target: { value: "B-" } });
    expect(h.state.engineeringBalloonPrefix).toBe("B-");
    expect(h.state.engineeringBalloonCounter).toBe(1);

    fireEvent.change(prefixInput, { target: { value: "" } });
    expect(h.state.engineeringBalloonPrefix).toBe("");
    expect(h.state.engineeringBalloonCounter).toBe(4);

    // 7. Manual number override is preserved across unrelated scene additions
    API.setAppState({ engineeringBalloonCounter: 8 });
    act(() => {
      h.app.insertNewElement(
        API.createElement({
          type: "rectangle",
          x: 500,
          y: 300,
          width: 40,
          height: 40,
        }),
      );
    });
    expect(h.state.engineeringBalloonCounter).toBe(8);
    act(() => {
      h.app.setActiveTool({ type: "balloon" });
    });
    mouse.clickAt(420, 120);
    expect(
      getBoundTextElement(
        getBalloons()[3],
        h.app.scene.getNonDeletedElementsMap(),
      )?.text,
    ).toBe("8");
    expect(h.state.engineeringBalloonCounter).toBe(9);

    // 8. Deleting all balloons resets counter to 1
    Keyboard.keyPress(KEYS.ESCAPE, GlobalTestState.interactiveCanvas);
    API.setSelectedElements(getBalloons());
    Keyboard.keyPress(KEYS.DELETE, GlobalTestState.interactiveCanvas);
    expect(getBalloons()).toHaveLength(0);
    expect(h.state.engineeringBalloonCounter).toBe(1);
  });

  it("places CG and CP markers under Electrical and P&ID symbols, cancels on Escape, and snap-connects arrows to their datum ports", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    const trigger = document.querySelector(
      '[data-testid="toolbar-engineering-trigger"]',
    ) as HTMLElement;
    fireEvent.click(trigger);

    const elecTrigger = await screen.findByTestId(
      "toolbar-electrical-symbols-trigger",
    );
    const pidTrigger = await screen.findByTestId("toolbar-pid-symbols-trigger");
    const cgItem = await screen.findByTestId("toolbar-cg_marker");
    const cpItem = await screen.findByTestId("toolbar-cp_marker");

    expect(
      elecTrigger.compareDocumentPosition(pidTrigger) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      pidTrigger.compareDocumentPosition(cgItem) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      cgItem.compareDocumentPosition(cpItem) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Selecting CG arms cg_marker without placing elements until click
    fireEvent.click(cgItem);
    expect(h.state.activeTool.type).toBe("cg_marker");
    expect(h.app.scene.getNonDeletedElements()).toHaveLength(0);

    // Click at (220, 260) -> places grouped CG marker with port at exact (220, 260) & reverts to selection
    mouse.clickAt(220, 260);
    expect(h.state.activeTool.type).toBe("selection");

    const cgEls = h.app.scene.getNonDeletedElements();
    const cgGroupId = cgEls[0].groupIds[0];
    expect(cgGroupId).toBeTruthy();
    expect(cgEls.every((el) => el.groupIds.includes(cgGroupId))).toBe(true);

    const cgFilledWedges = cgEls.filter(
      (el) =>
        el.type === "line" &&
        "polygon" in el &&
        el.polygon &&
        el.backgroundColor === el.strokeColor,
    );
    expect(cgFilledWedges).toHaveLength(2);
    expect(
      cgEls.some(
        (el) =>
          el.type === "ellipse" &&
          el.customData?.engineering?.kind !== "symbol_port" &&
          el.width === 32 &&
          el.height === 32,
      ),
    ).toBe(true);
    expect(
      cgEls.some(
        (el) =>
          isTextElement(el) && el.text === "CG" && el.textAlign === "center",
      ),
    ).toBe(true);

    const cgPort = cgEls.find(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(cgPort).toBeTruthy();
    expect(cgPort && cgPort.x + cgPort.width / 2).toBeCloseTo(220, 1);
    expect(cgPort && cgPort.y + cgPort.height / 2).toBeCloseTo(260, 1);

    // Selecting CP then pressing Escape cancels cleanly without adding elements
    fireEvent.click(trigger);
    fireEvent.click(await screen.findByTestId("toolbar-cp_marker"));
    expect(h.state.activeTool.type).toBe("cp_marker");
    Keyboard.keyPress(KEYS.ESCAPE, GlobalTestState.interactiveCanvas);
    expect(h.state.activeTool.type).toBe("selection");
    expect(h.app.scene.getNonDeletedElements()).toHaveLength(cgEls.length);

    // Select CP again and click (360, 260) -> places grouped CP marker with bullseye dot & port
    fireEvent.click(trigger);
    fireEvent.click(await screen.findByTestId("toolbar-cp_marker"));
    mouse.clickAt(360, 260);
    expect(h.state.activeTool.type).toBe("selection");

    const afterCp = h.app.scene.getNonDeletedElements();
    const cpEls = afterCp.slice(cgEls.length);
    const cpGroupId = cpEls[0].groupIds[0];
    expect(cpEls.every((el) => el.groupIds.includes(cpGroupId))).toBe(true);
    expect(
      cpEls.some(
        (el) =>
          el.type === "ellipse" &&
          el.customData?.engineering?.kind !== "symbol_port" &&
          el.width === 10 &&
          el.height === 10 &&
          el.backgroundColor === el.strokeColor,
      ),
    ).toBe(true);
    expect(
      cpEls.some(
        (el) =>
          isTextElement(el) && el.text === "CP" && el.textAlign === "center",
      ),
    ).toBe(true);

    const cpPort = cpEls.find(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(cpPort).toBeTruthy();
    expect(cpPort && cpPort.x + cpPort.width / 2).toBeCloseTo(360, 1);
    expect(cpPort && cpPort.y + cpPort.height / 2).toBeCloseTo(260, 1);

    // Draw an arrow between CG port (220, 260) and CP port (360, 260) -> snap-binds both ends
    act(() => {
      h.app.setActiveTool({ type: "arrow" });
    });
    mouse.downAt(220, 260);
    mouse.moveTo(360, 260);
    mouse.upAt(360, 260);

    const arrow = h.app.scene
      .getNonDeletedElements()
      .find((el) => isArrowElement(el));
    expect(arrow).toBeTruthy();
    expect(arrow?.startBinding?.elementId).toBe(cgPort?.id);
    expect(arrow?.endBinding?.elementId).toBe(cpPort?.id);
  });

  it("provides a Wire / Pipe tool with identical left-panel options to arrow, isolated defaults, proximity snapping, associative binding, and T-junctions", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    // 1. Compare left-panel shapeActionPredicates for arrow vs wire
    act(() => {
      h.app.setActiveTool({ type: "arrow" });
    });
    const arrowPredicates = getShapeActionPredicates(
      h.state,
      [],
      h.app.scene.getNonDeletedElementsMap(),
      h.app,
    );
    expect(h.state.currentItemArrowType).toBe(ARROW_TYPE.round);
    expect(h.state.currentItemEndArrowhead).toBe("arrow");

    const trigger = document.querySelector(
      '[data-testid="toolbar-engineering-trigger"]',
    ) as HTMLElement;
    fireEvent.click(trigger);
    const wireItem = await screen.findByTestId("toolbar-wire");
    fireEvent.click(wireItem);

    expect(h.state.activeTool.type).toBe("wire");
    // Wire defaults to orthogonal elbow routing with no arrowheads
    expect(h.state.currentItemArrowType).toBe(ARROW_TYPE.elbow);
    expect(h.state.currentItemStartArrowhead).toBeNull();
    expect(h.state.currentItemEndArrowhead).toBeNull();

    const wirePredicates = getShapeActionPredicates(
      h.state,
      [],
      h.app.scene.getNonDeletedElementsMap(),
      h.app,
    );
    expect(wirePredicates).toEqual(arrowPredicates);

    // Customize wire left-panel preference -> switching back to arrow preserves standard arrow prefs
    API.setAppState({
      currentItemArrowType: ARROW_TYPE.sharp,
      currentItemEndArrowhead: "circle",
    });
    act(() => {
      h.app.setActiveTool({ type: "arrow" });
    });
    expect(h.state.currentItemArrowType).toBe(ARROW_TYPE.round);
    expect(h.state.currentItemEndArrowhead).toBe("arrow");

    // Re-activating wire restores user's customized wire preference; reset back to elbow/none for routing tests
    act(() => {
      h.app.setActiveTool({ type: "wire" });
    });
    expect(h.state.currentItemArrowType).toBe(ARROW_TYPE.sharp);
    expect(h.state.currentItemEndArrowhead).toBe("circle");

    API.setAppState({
      currentItemArrowType: ARROW_TYPE.elbow,
      currentItemStartArrowhead: null,
      currentItemEndArrowhead: null,
    });

    // 2. Place two resistors via insertElectricalSymbol and verify hover snap + drag snap + move follow
    act(() => {
      h.app.engineering.insertElectricalSymbol("resistor", [160, 200]);
      h.app.engineering.insertElectricalSymbol("resistor", [420, 320]);
    });
    const ports = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.customData?.engineering?.kind === "symbol_port");
    expect(ports).toHaveLength(4);
    const startPort = ports[1]; // right port of resistor 1
    const endPort = ports[2]; // left port of resistor 2
    const pStartCenter: [number, number] = [
      startPort.x + startPort.width / 2,
      startPort.y + startPort.height / 2,
    ];
    const pEndCenter: [number, number] = [
      endPort.x + endPort.width / 2,
      endPort.y + endPort.height / 2,
    ];

    // Hover near startPort -> snap_point indicator centers on startPort
    mouse.moveTo(pStartCenter[0] + 5, pStartCenter[1] - 4);
    expect(h.app.engineering.getLiveOverlay()).toEqual({
      kind: "snap_point",
      point: pStartCenter,
      snapKind: "center",
    });

    // Drag wire from slightly off startPort to slightly off endPort
    mouse.downAt(pStartCenter[0] + 5, pStartCenter[1] - 4);
    mouse.moveTo(pEndCenter[0] - 4, pEndCenter[1] + 5);
    mouse.upAt(pEndCenter[0] - 4, pEndCenter[1] + 5);

    // Finalizing unlocked wire restores arrow prefs & creates wire element
    expect(h.state.activeTool.type).toBe("selection");
    expect(h.state.currentItemArrowType).toBe(ARROW_TYPE.round);
    expect(h.state.currentItemEndArrowhead).toBe("arrow");

    const wires = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.customData?.engineering?.kind === "wire") as any[];
    expect(wires).toHaveLength(1);
    const wire1 = wires[0];
    expect(wire1.elbowed).toBe(true);
    expect(wire1.startArrowhead).toBeNull();
    expect(wire1.endArrowhead).toBeNull();
    expect(wire1.startBinding).toEqual({
      elementId: startPort.id,
      fixedPoint: [0.5001, 0.5001],
      mode: "inside",
    });
    expect(wire1.endBinding).toEqual({
      elementId: endPort.id,
      fixedPoint: [0.5001, 0.5001],
      mode: "inside",
    });
    expect(wire1.x).toBeCloseTo(pStartCenter[0], 0);
    expect(wire1.y).toBeCloseTo(pStartCenter[1], 0);
    expect(wire1.x + wire1.points[wire1.points.length - 1][0]).toBeCloseTo(
      pEndCenter[0],
      0,
    );
    expect(wire1.y + wire1.points[wire1.points.length - 1][1]).toBeCloseTo(
      pEndCenter[1],
      0,
    );

    // Move endPort by (+60, +40) -> connected wire updates end endpoint
    h.app.scene.mutateElement(endPort, {
      x: endPort.x + 60,
      y: endPort.y + 40,
    });
    updateBoundElements(endPort, h.app.scene);
    const updatedWire1 = h.app.scene
      .getNonDeletedElementsMap()
      .get(wire1.id) as any;
    expect(
      updatedWire1.x + updatedWire1.points[updatedWire1.points.length - 1][0],
    ).toBeCloseTo(pEndCenter[0] + 60, 0);
    expect(
      updatedWire1.y + updatedWire1.points[updatedWire1.points.length - 1][1],
    ).toBeCloseTo(pEndCenter[1] + 40, 0);

    // 3. T-junction snap: start a 2nd wire near the first segment of wire1 and end on resistor 2's right port
    const endPortRight = ports[3];
    const seg0Start: [number, number] = [
      updatedWire1.x + updatedWire1.points[0][0],
      updatedWire1.y + updatedWire1.points[0][1],
    ];
    const seg0End: [number, number] = [
      updatedWire1.x + updatedWire1.points[1][0],
      updatedWire1.y + updatedWire1.points[1][1],
    ];
    const segMidX = (seg0Start[0] + seg0End[0]) / 2;
    const segMidY = (seg0Start[1] + seg0End[1]) / 2;
    const isHorizontalSeg = Math.abs(seg0Start[1] - seg0End[1]) < 1;
    const clickJunctionX = segMidX + (isHorizontalSeg ? 0 : 4);
    const clickJunctionY = segMidY + (isHorizontalSeg ? 4 : 0);

    act(() => {
      h.app.setActiveTool({ type: "wire" });
    });
    mouse.downAt(clickJunctionX, clickJunctionY);
    mouse.moveTo(
      endPortRight.x + endPortRight.width / 2,
      endPortRight.y + endPortRight.height / 2,
    );
    mouse.upAt(
      endPortRight.x + endPortRight.width / 2,
      endPortRight.y + endPortRight.height / 2,
    );

    const wiresAfterT = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.customData?.engineering?.kind === "wire") as any[];
    expect(wiresAfterT).toHaveLength(2);
    const wire2 = wiresAfterT[1];
    expect(wire2.x).toBeCloseTo(segMidX, 0);
    expect(wire2.y).toBeCloseTo(segMidY, 0);
    expect(wire2.endBinding?.elementId).toBe(endPortRight.id);

    // 4. Holding Ctrl disables proximity snap and binding
    act(() => {
      h.app.setActiveTool({ type: "wire" });
    });
    Keyboard.withModifierKeys({ ctrl: true }, () => {
      mouse.downAt(pStartCenter[0] + 5, pStartCenter[1] - 4);
      mouse.moveTo(pStartCenter[0] + 120, pStartCenter[1] - 4);
      mouse.upAt(pStartCenter[0] + 120, pStartCenter[1] - 4);
    });
    const wiresAfterCtrl = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.customData?.engineering?.kind === "wire") as any[];
    expect(wiresAfterCtrl).toHaveLength(3);
    const wire3 = wiresAfterCtrl[2];
    expect(wire3.startBinding).toBeNull();
    expect(wire3.endBinding).toBeNull();
    expect(wire3.x).toBe(pStartCenter[0] + 5);
  });

  it("toggles optional P&ID designator label boxes from both dropdown and pinned palette", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    const trigger = document.querySelector(
      '[data-testid="toolbar-engineering-trigger"]',
    ) as HTMLElement;

    // 1. Electrical submenu does NOT show a label toggle button; P&ID submenu shows it off by default
    fireEvent.click(trigger);
    fireEvent.click(
      await screen.findByTestId("toolbar-electrical-symbols-trigger"),
    );
    await screen.findByTestId("toolbar-electrical-pin-btn");
    expect(screen.queryByTestId("toolbar-electrical-label-btn")).toBeNull();
    expect(screen.queryByTestId("toolbar-pid-label-btn")).toBeNull();

    fireEvent.click(await screen.findByTestId("toolbar-pid-symbols-trigger"));
    const pidLabelBtn = await screen.findByTestId("toolbar-pid-label-btn");
    const pidPinBtn = await screen.findByTestId("toolbar-pid-pin-btn");
    expect(pidLabelBtn.getAttribute("aria-pressed")).toBe("false");
    expect(pidLabelBtn.parentElement).toBe(pidPinBtn.parentElement);

    // 2. With label toggle OFF (default), click and drag P&ID placements do not add a label box
    fireEvent.click(await screen.findByTestId("toolbar-pid-solenoid_valve"));
    mouse.clickAt(200, 180);

    expect(
      h.app.scene
        .getNonDeletedElements()
        .filter((el) => el.customData?.engineering?.kind === "pid_label"),
    ).toHaveLength(0);

    // Re-open P&ID dropdown, toggle label ON, and pin P&ID palette to check synced state
    fireEvent.click(trigger);
    fireEvent.click(await screen.findByTestId("toolbar-pid-symbols-trigger"));
    const labelBtnDropdown = await screen.findByTestId("toolbar-pid-label-btn");
    fireEvent.click(labelBtnDropdown);
    expect(labelBtnDropdown.getAttribute("aria-pressed")).toBe("true");
    expect(h.app.engineering.getPidLabelsEnabled()).toBe(true);

    // Dropdown stays open cleanly so user can immediately pin P&ID palette
    fireEvent.click(await screen.findByTestId("toolbar-pid-pin-btn"));
    const pinnedPidPalette = await screen.findByTestId("pinned-palette-pid");
    const pinnedLabelBtn = await screen.findByTestId(
      "pinned-palette-pid-label-btn",
    );
    expect(pinnedPidPalette.contains(pinnedLabelBtn)).toBe(true);
    expect(pinnedLabelBtn.getAttribute("aria-pressed")).toBe("true");
    expect(
      screen.queryByTestId("pinned-palette-electrical-label-btn"),
    ).toBeNull();

    // 3. Click-place Solenoid Valve with label ON -> grouped rectangle below symbol bound to "SV-1"
    const beforeLabeledCount = h.app.scene.getNonDeletedElements().length;
    fireEvent.click(screen.getByTestId("pinned-pid-solenoid_valve"));
    mouse.clickAt(380, 200);

    const sv1Els = h.app.scene
      .getNonDeletedElements()
      .slice(beforeLabeledCount);
    const sv1LabelRect = sv1Els.find(
      (el) => el.customData?.engineering?.kind === "pid_label",
    );
    expect(sv1LabelRect).toBeTruthy();
    expect(sv1LabelRect?.type).toBe("rectangle");
    expect(sv1LabelRect?.groupIds.length).toBe(1);

    const sv1SymbolEls = sv1Els.filter(
      (el) =>
        el.id !== sv1LabelRect?.id &&
        !(isTextElement(el) && el.containerId === sv1LabelRect?.id) &&
        el.customData?.engineering?.kind !== "symbol_port",
    );
    const [, , , sv1SymbolMaxY] = getCommonBounds(sv1SymbolEls);
    expect(sv1LabelRect!.y).toBeGreaterThan(sv1SymbolMaxY);

    for (const el of sv1Els) {
      expect(el.groupIds).toEqual(sv1LabelRect!.groupIds);
    }

    const sv1Text = getBoundTextElement(
      sv1LabelRect!,
      h.app.scene.getNonDeletedElementsMap(),
    );
    expect(sv1Text?.text).toBe("SV-1");
    expect(sv1Text?.textAlign).toBe("center");

    // 4. Falstad click-and-drag a second Solenoid Valve -> preview & placed symbol show "SV-2"
    const beforeDraggedCount = h.app.scene.getNonDeletedElements().length;
    fireEvent.click(screen.getByTestId("pinned-pid-solenoid_valve"));
    mouse.downAt(520, 200);
    mouse.moveTo(680, 200);
    const previewOverlay = h.app.engineering.getLiveOverlay();
    expect(previewOverlay?.kind).toBe("schematic_preview");
    if (previewOverlay?.kind === "schematic_preview") {
      expect(
        previewOverlay.primitives.some(
          (prim) => prim.kind === "text" && prim.text === "SV-2",
        ),
      ).toBe(true);
    }
    mouse.upAt(680, 200);

    const sv2Els = h.app.scene
      .getNonDeletedElements()
      .slice(beforeDraggedCount);
    const sv2LabelRect = sv2Els.find(
      (el) => el.customData?.engineering?.kind === "pid_label",
    );
    expect(sv2LabelRect).toBeTruthy();
    const sv2Text = getBoundTextElement(
      sv2LabelRect!,
      h.app.scene.getNonDeletedElementsMap(),
    );
    expect(sv2Text?.text).toBe("SV-2");

    // 5. Placing another P&ID symbol type uses its own prefix ("PT-1"), and electrical symbols are unaffected
    const beforeSensorCount = h.app.scene.getNonDeletedElements().length;
    fireEvent.click(screen.getByTestId("pinned-pid-pressure_sensor"));
    mouse.clickAt(380, 380);
    const pt1Els = h.app.scene.getNonDeletedElements().slice(beforeSensorCount);
    const pt1LabelRect = pt1Els.find(
      (el) => el.customData?.engineering?.kind === "pid_label",
    );
    expect(pt1LabelRect).toBeTruthy();
    expect(
      getBoundTextElement(pt1LabelRect!, h.app.scene.getNonDeletedElementsMap())
        ?.text,
    ).toBe("PT-1");

    const beforeElecCount = h.app.scene.getNonDeletedElements().length;
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    mouse.clickAt(580, 380);
    const elecEls = h.app.scene.getNonDeletedElements().slice(beforeElecCount);
    expect(
      elecEls.some((el) => el.customData?.engineering?.kind === "pid_label"),
    ).toBe(false);

    // 6. Standard Excalidraw export compatibility keeps pid_label rectangle & bound text intact
    expect(needsEngineeringExportBaking(sv1LabelRect!)).toBe(false);
    expect(needsEngineeringExportBaking(sv1Text!)).toBe(false);
    const exported = bakeEngineeringElementsForStandardExcalidraw(
      h.app.scene.getNonDeletedElements(),
      h.state,
    );
    expect(exported.some((el) => el.id === sv1LabelRect!.id)).toBe(true);
    expect(exported.some((el) => el.id === sv1Text!.id)).toBe(true);

    // 7. Toggle back OFF via pinned palette button -> subsequent P&ID symbols omit label box, existing ones stay
    fireEvent.click(pinnedLabelBtn);
    expect(pinnedLabelBtn.getAttribute("aria-pressed")).toBe("false");
    expect(h.app.engineering.getPidLabelsEnabled()).toBe(false);

    const existingLabelCount = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.customData?.engineering?.kind === "pid_label").length;
    expect(existingLabelCount).toBe(3);

    fireEvent.click(screen.getByTestId("pinned-pid-ball_valve"));
    mouse.clickAt(200, 380);
    expect(
      h.app.scene
        .getNonDeletedElements()
        .filter((el) => el.customData?.engineering?.kind === "pid_label"),
    ).toHaveLength(3);
  });

  it("includes Needle Valve, Capacitive Fill Sensor, IMU, and Load Cell in P&ID symbols with placement and labels", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    const trigger = document.querySelector(
      '[data-testid="toolbar-engineering-trigger"]',
    ) as HTMLElement;
    fireEvent.click(trigger);
    fireEvent.click(await screen.findByTestId("toolbar-pid-symbols-trigger"));

    expect(await screen.findByTestId("toolbar-pid-needle_valve")).toBeTruthy();
    expect(
      await screen.findByTestId("toolbar-pid-capacitive_fill_sensor"),
    ).toBeTruthy();
    expect(await screen.findByTestId("toolbar-pid-imu")).toBeTruthy();
    expect(await screen.findByTestId("toolbar-pid-load_cell")).toBeTruthy();

    // Place Needle Valve cleanly -> 2 ports + needle arrow
    fireEvent.click(await screen.findByTestId("toolbar-pid-needle_valve"));
    mouse.clickAt(240, 220);

    const needleValveEls = h.app.scene.getNonDeletedElements();
    expect(
      needleValveEls.filter(
        (el) => el.customData?.engineering?.kind === "symbol_port",
      ),
    ).toHaveLength(2);
    expect(needleValveEls.some((el) => isArrowElement(el))).toBe(true);

    // Enable P&ID labels and verify NV-1, LT-1, IMU-1, LC-1 designators
    act(() => {
      h.app.engineering.setPidLabelsEnabled(true);
    });

    const placements: Array<{
      id: "needle_valve" | "capacitive_fill_sensor" | "imu" | "load_cell";
      expectedDesignator: string;
      center: [number, number];
    }> = [
      { id: "needle_valve", expectedDesignator: "NV-1", center: [400, 220] },
      {
        id: "capacitive_fill_sensor",
        expectedDesignator: "LT-1",
        center: [560, 220],
      },
      { id: "imu", expectedDesignator: "IMU-1", center: [720, 220] },
      { id: "load_cell", expectedDesignator: "LC-1", center: [880, 220] },
    ];

    let prevCount = needleValveEls.length;
    for (const item of placements) {
      act(() => {
        h.app.engineering.insertPidSymbol(item.id, item.center);
      });
      const allEls = h.app.scene.getNonDeletedElements();
      const addedEls = allEls.slice(prevCount);
      prevCount = allEls.length;

      const labelRect = addedEls.find(
        (el) => el.customData?.engineering?.kind === "pid_label",
      );
      expect(labelRect).toBeTruthy();
      const boundText = getBoundTextElement(
        labelRect!,
        h.app.scene.getNonDeletedElementsMap(),
      );
      expect(boundText?.text).toBe(item.expectedDesignator);
    }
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

  it("renders grouped Grid/List toggle on expanded viewports, switches pinned palette to named list view, and hides on narrow viewports", async () => {
    // Unit check for list width docking math
    expect(
      shouldDockPinnedPalettesToSide({
        columnsRect: { left: 0, right: 1200, width: 1200 },
        toolbarRect: { left: 260, right: 940, width: 680 },
        topRightItemRects: [{ left: 1160, right: 1196, width: 36 }],
        paletteCount: 1,
        paletteWidths: [160],
      }),
    ).toBe(false);
    expect(
      shouldDockPinnedPalettesToSide({
        columnsRect: { left: 0, right: 1200, width: 1200 },
        toolbarRect: { left: 260, right: 940, width: 680 },
        topRightItemRects: [{ left: 1160, right: 1196, width: 36 }],
        paletteCount: 1,
        paletteWidths: [PINNED_PALETTE_LIST_WIDTH_PX],
      }),
    ).toBe(true);

    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    const trigger = document.querySelector(
      '[data-testid="toolbar-engineering-trigger"]',
    ) as HTMLElement;

    // 1. Wide viewport: P&ID submenu shows grouped [Label, View, Pin] buttons
    fireEvent.click(trigger);
    fireEvent.click(await screen.findByTestId("toolbar-pid-symbols-trigger"));
    await screen.findByTestId("toolbar-pid-label-btn");
    const dropdownPidViewBtn = await screen.findByTestId(
      "toolbar-pid-view-btn",
    );
    const dropdownPidPinBtn = await screen.findByTestId("toolbar-pid-pin-btn");
    const dropdownActionsGroup = dropdownPidPinBtn.parentElement!;
    expect(
      Array.from(dropdownActionsGroup.querySelectorAll("button")).map((el) =>
        el.getAttribute("data-testid"),
      ),
    ).toEqual([
      "toolbar-pid-label-btn",
      "toolbar-pid-view-btn",
      "toolbar-pid-pin-btn",
    ]);
    expect(dropdownPidViewBtn.getAttribute("aria-pressed")).toBe("false");

    // Pin P&ID and Electrical palettes
    fireEvent.click(dropdownPidPinBtn);
    fireEvent.click(trigger);
    fireEvent.click(
      await screen.findByTestId("toolbar-electrical-symbols-trigger"),
    );
    const dropdownElecViewBtn = await screen.findByTestId(
      "toolbar-electrical-view-btn",
    );
    expect(
      Array.from(
        dropdownElecViewBtn.parentElement!.querySelectorAll("button"),
      ).map((el) => el.getAttribute("data-testid")),
    ).toEqual(["toolbar-electrical-view-btn", "toolbar-electrical-pin-btn"]);
    fireEvent.click(await screen.findByTestId("toolbar-electrical-pin-btn"));

    // 2. Pinned P&ID header has grouped [Label, View, Pin] in grid mode initially
    const pinnedPidCard = await screen.findByTestId("pinned-palette-pid");
    const pinnedElecCard = await screen.findByTestId(
      "pinned-palette-electrical",
    );
    expect(pinnedPidCard.getAttribute("data-view-mode")).toBe("grid");
    expect(pinnedElecCard.getAttribute("data-view-mode")).toBe("grid");

    const pinnedPidViewBtn = screen.getByTestId("pinned-palette-pid-view-btn");
    expect(
      Array.from(
        pinnedPidViewBtn.parentElement!.querySelectorAll("button"),
      ).map((el) => el.getAttribute("data-testid")),
    ).toEqual([
      "pinned-palette-pid-label-btn",
      "pinned-palette-pid-view-btn",
      "pinned-palette-pid-unpin",
    ]);

    // 3. Click list toggle on P&ID -> expands P&ID to list view with symbol names, leaving Electrical in grid view
    fireEvent.click(pinnedPidViewBtn);
    expect(pinnedPidCard.getAttribute("data-view-mode")).toBe("list");
    expect(pinnedPidViewBtn.getAttribute("aria-pressed")).toBe("true");
    expect(pinnedElecCard.getAttribute("data-view-mode")).toBe("grid");

    const solenoidListItem = screen.getByTestId("pinned-pid-solenoid_valve");
    expect(solenoidListItem.textContent).toContain("Solenoid Valve");
    expect(screen.getByTestId("pinned-pid-needle_valve").textContent).toContain(
      "Needle Valve",
    );

    // Selecting and placing a symbol works cleanly from list view
    fireEvent.click(solenoidListItem);
    mouse.clickAt(360, 260);
    expect(h.app.scene.getNonDeletedElements().length).toBeGreaterThanOrEqual(
      6,
    );

    // 4. Narrow viewport (<960px): hides view toggle buttons and falls back pinned palette to grid mode
    API.setAppState({ width: 800, height: 700 });
    expect(screen.queryByTestId("pinned-palette-pid-view-btn")).toBeNull();
    expect(
      screen.queryByTestId("pinned-palette-electrical-view-btn"),
    ).toBeNull();
    expect(pinnedPidCard.getAttribute("data-view-mode")).toBe("grid");

    fireEvent.click(trigger);
    fireEvent.click(await screen.findByTestId("toolbar-pid-symbols-trigger"));
    expect(await screen.findByTestId("toolbar-pid-label-btn")).toBeTruthy();
    expect(screen.queryByTestId("toolbar-pid-view-btn")).toBeNull();

    // Returning to wide viewport restores the persisted list preference and view toggle
    API.setAppState({ width: 1200, height: 800 });
    const restoredPidViewBtn = await screen.findByTestId(
      "pinned-palette-pid-view-btn",
    );
    expect(pinnedPidCard.getAttribute("data-view-mode")).toBe("list");
    fireEvent.click(restoredPidViewBtn);
    expect(pinnedPidCard.getAttribute("data-view-mode")).toBe("grid");
  });
});
