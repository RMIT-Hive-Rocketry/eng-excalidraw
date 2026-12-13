import React from "react";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getCommonBounds, isTextElement } from "@excalidraw/element";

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
import {
  bakeEngineeringElementsForStandardExcalidraw,
  needsEngineeringExportBaking,
} from "../data/engineeringCompat";
import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { Pointer } from "./helpers/ui";
import { render } from "./test-utils";

const { h } = window;
const mouse = new Pointer("mouse");

describe("Pinned engineering symbol palettes & responsive controls", () => {
  beforeEach(() => {
    window.localStorage.removeItem(ENGINEERING_TOOLS_SEEN_STORAGE_KEY);
    window.localStorage.removeItem(ENGINEERING_PINNED_PALETTES_STORAGE_KEY);
    window.localStorage.removeItem(
      ENGINEERING_PINNED_PALETTE_VIEW_MODES_STORAGE_KEY,
    );
    window.localStorage.removeItem(ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY);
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
    const resistorPorts = afterResistor.filter(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(resistorPorts).toHaveLength(2);
    expect(resistorPorts[0].x + resistorPorts[0].width / 2).toBeCloseTo(320, 1);
    expect(resistorPorts[0].y + resistorPorts[0].height / 2).toBeCloseTo(
      240,
      1,
    );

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
    const ballPorts = ballValveEls.filter(
      (el) => el.customData?.engineering?.kind === "symbol_port",
    );
    expect(ballPorts).toHaveLength(2);
    expect(ballPorts[0].x + ballPorts[0].width / 2).toBeCloseTo(480, 1);
    expect(ballPorts[0].y + ballPorts[0].height / 2).toBeCloseTo(240, 1);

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

    // 3. Click-place Solenoid Valve with label ON -> grouped ISO 10628 unboxed text below valve body ("SV-1")
    const beforeLabeledCount = h.app.scene.getNonDeletedElements().length;
    fireEvent.click(screen.getByTestId("pinned-pid-solenoid_valve"));
    mouse.clickAt(380, 200);

    const sv1Els = h.app.scene
      .getNonDeletedElements()
      .slice(beforeLabeledCount);
    const sv1Label = sv1Els.find(
      (el) => el.customData?.engineering?.kind === "pid_label",
    );
    expect(sv1Label).toBeTruthy();
    expect(isTextElement(sv1Label ?? null)).toBe(true);
    expect(sv1Label?.groupIds.length).toBe(1);

    const sv1SymbolEls = sv1Els.filter(
      (el) =>
        el.id !== sv1Label?.id &&
        el.customData?.engineering?.kind !== "symbol_port",
    );
    const [, , , sv1SymbolMaxY] = getCommonBounds(sv1SymbolEls);
    expect(sv1Label!.y).toBeGreaterThan(sv1SymbolMaxY);

    for (const el of sv1Els) {
      expect(el.groupIds).toEqual(sv1Label!.groupIds);
    }

    expect(
      isTextElement(sv1Label ?? null) ? (sv1Label as any).text : null,
    ).toBe("SV-1");
    expect(
      isTextElement(sv1Label ?? null) ? (sv1Label as any).textAlign : null,
    ).toBe("center");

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
    const sv2Label = sv2Els.find(
      (el) => el.customData?.engineering?.kind === "pid_label",
    );
    expect(sv2Label).toBeTruthy();
    expect(
      isTextElement(sv2Label ?? null) ? (sv2Label as any).text : null,
    ).toBe("SV-2");

    // 5. Placing a Pressure Transmitter splits its bubble with a divider line, "PT" above, and "01" below;
    // a second Pressure Transmitter auto-increments to "02", while electrical symbols are unaffected
    const beforeSensorCount = h.app.scene.getNonDeletedElements().length;
    fireEvent.click(screen.getByTestId("pinned-pid-pressure_sensor"));
    mouse.clickAt(380, 380);
    const pt1Els = h.app.scene.getNonDeletedElements().slice(beforeSensorCount);
    const pt1Circle = pt1Els.find(
      (el) =>
        el.type === "ellipse" &&
        el.customData?.engineering?.kind !== "symbol_port",
    )!;
    const pt1MidY = pt1Circle.y + pt1Circle.height / 2;
    const pt1Divider = pt1Els.find(
      (el) =>
        el.type === "line" &&
        Math.abs(el.width - pt1Circle.width) < 1e-3 &&
        Math.abs(el.y - pt1MidY) < 1e-3,
    );
    expect(pt1Divider).toBeTruthy();
    const pt1Code = pt1Els.find((el) => isTextElement(el) && el.text === "PT")!;
    const pt1Tag = pt1Els.find(
      (el) => el.customData?.engineering?.kind === "pid_label",
    )!;
    expect(isTextElement(pt1Tag) ? pt1Tag.text : null).toBe("01");
    expect(pt1Code.y + pt1Code.height / 2).toBeLessThan(pt1MidY);
    expect(pt1Tag.y + pt1Tag.height / 2).toBeGreaterThan(pt1MidY);

    const beforeSensor2Count = h.app.scene.getNonDeletedElements().length;
    fireEvent.click(screen.getByTestId("pinned-pid-pressure_sensor"));
    mouse.clickAt(480, 380);
    const pt2Els = h.app.scene
      .getNonDeletedElements()
      .slice(beforeSensor2Count);
    const pt2Tag = pt2Els.find(
      (el) => el.customData?.engineering?.kind === "pid_label",
    );
    expect(isTextElement(pt2Tag ?? null) ? (pt2Tag as any).text : null).toBe(
      "02",
    );

    const beforeElecCount = h.app.scene.getNonDeletedElements().length;
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    mouse.clickAt(580, 380);
    const elecEls = h.app.scene.getNonDeletedElements().slice(beforeElecCount);
    expect(
      elecEls.some((el) => el.customData?.engineering?.kind === "pid_label"),
    ).toBe(false);

    // 6. Standard Excalidraw export compatibility keeps pid_label text intact without baking
    expect(needsEngineeringExportBaking(sv1Label!)).toBe(false);
    expect(needsEngineeringExportBaking(pt1Tag)).toBe(false);
    const exported = bakeEngineeringElementsForStandardExcalidraw(
      h.app.scene.getNonDeletedElements(),
      h.state,
    );
    expect(exported.some((el) => el.id === sv1Label!.id)).toBe(true);
    expect(exported.some((el) => el.id === pt1Tag.id)).toBe(true);

    // 7. Toggle back OFF via pinned palette button -> subsequent P&ID symbols omit labels, existing ones stay
    fireEvent.click(pinnedLabelBtn);
    expect(pinnedLabelBtn.getAttribute("aria-pressed")).toBe("false");
    expect(h.app.engineering.getPidLabelsEnabled()).toBe(false);

    const existingLabelCount = h.app.scene
      .getNonDeletedElements()
      .filter((el) => el.customData?.engineering?.kind === "pid_label").length;
    expect(existingLabelCount).toBe(4);

    fireEvent.click(screen.getByTestId("pinned-pid-ball_valve"));
    mouse.clickAt(200, 380);
    expect(
      h.app.scene
        .getNonDeletedElements()
        .filter((el) => el.customData?.engineering?.kind === "pid_label"),
    ).toHaveLength(4);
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
    expect(screen.queryByTestId("pinned-pid-category-valves")).toBeNull();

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
    expect(solenoidListItem.textContent).toContain("Solenoid valve");
    expect(screen.getByTestId("pinned-pid-needle_valve").textContent).toContain(
      "Needle valve",
    );

    const valvesCat = screen.getByTestId("pinned-pid-category-valves");
    const safetyCat = screen.getByTestId("pinned-pid-category-safety");
    const equipmentCat = screen.getByTestId("pinned-pid-category-equipment");
    const sensorsCat = screen.getByTestId("pinned-pid-category-sensors");
    expect(valvesCat.textContent).toContain("Valves & flow control");
    expect(safetyCat.textContent).toContain("Safety & relief");
    expect(equipmentCat.textContent).toContain("Equipment & vessels");
    expect(sensorsCat.textContent).toContain("Sensors & instrumentation");
    expect(valvesCat.contains(solenoidListItem)).toBe(true);
    expect(
      safetyCat.contains(screen.getByTestId("pinned-pid-relief_valve")),
    ).toBe(true);
    expect(
      equipmentCat.contains(screen.getByTestId("pinned-pid-heat_exchanger")),
    ).toBe(true);
    expect(sensorsCat.contains(screen.getByTestId("pinned-pid-imu"))).toBe(
      true,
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
    expect(screen.queryByTestId("pinned-pid-category-valves")).toBeNull();
  });
});
