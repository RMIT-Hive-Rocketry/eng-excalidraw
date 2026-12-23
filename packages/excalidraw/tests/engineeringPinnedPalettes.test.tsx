import React from "react";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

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
import { defaultLang, setLanguage } from "../i18n";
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

  it("pins both Electrical and P&ID symbol palettes open by default and persists unpinning", async () => {
    const { unmount } = await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    const topCenter = document.querySelector(".exc-region-top-center");
    expect(topCenter).toBeTruthy();

    const electricalPalette = await screen.findByTestId(
      "pinned-palette-electrical",
    );
    const pidPalette = await screen.findByTestId("pinned-palette-pid");
    expect(topCenter?.contains(electricalPalette)).toBe(true);
    expect(topCenter?.contains(pidPalette)).toBe(true);

    const pinnedContainer = screen.getByTestId("engineering-pinned-palettes");
    expect(pinnedContainer.getAttribute("data-placement")).toBe("top");
    expect(
      pinnedContainer.classList.contains("engineering-pinned-palettes--top"),
    ).toBe(true);
    expect(
      window.localStorage.getItem(ENGINEERING_PINNED_PALETTES_STORAGE_KEY),
    ).toBeNull();

    // Unpin both and verify the empty preference persists across remount
    fireEvent.click(screen.getByTestId("pinned-palette-electrical-unpin"));
    fireEvent.click(screen.getByTestId("pinned-palette-pid-unpin"));
    expect(screen.queryByTestId("engineering-pinned-palettes")).toBeNull();
    expect(
      window.localStorage.getItem(ENGINEERING_PINNED_PALETTES_STORAGE_KEY),
    ).toBe(JSON.stringify([]));

    unmount();
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    expect(screen.queryByTestId("engineering-pinned-palettes")).toBeNull();
  });

  it("pins and unpins Electrical and P&ID symbol palettes beside the top toolbar and places symbols on canvas click", async () => {
    window.localStorage.setItem(
      ENGINEERING_PINNED_PALETTES_STORAGE_KEY,
      JSON.stringify([]),
    );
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

    it("measures clearance from the columnsRect edge when top-right has no visible items", () => {
      // e.g. a docked sidebar hides the trigger
      expect(
        shouldDockPinnedPalettesToSide({
          columnsRect: makeRect(0, 1200),
          toolbarRect: makeRect(270, 930),
          topRightItemRects: [],
          paletteCount: 1,
        }),
      ).toBe(false);
    });

    it("defaults to the top when jsdom reports unmeasurable zero rects", () => {
      expect(
        shouldDockPinnedPalettesToSide({
          columnsRect: makeRect(0, 0),
          toolbarRect: makeRect(0, 0),
          topRightItemRects: [],
          paletteCount: 2,
        }),
      ).toBe(false);
    });

    it("keeps palettes at the top in RTL when left-hand clearance fits", () => {
      expect(
        shouldDockPinnedPalettesToSide({
          columnsRect: makeRect(0, 1440),
          toolbarRect: makeRect(390, 1050),
          topRightItemRects: [makeRect(4, 40)],
          paletteCount: 2,
          isRTL: true,
        }),
      ).toBe(false);
    });

    it("docks palettes in RTL when left-hand clearance is too small", () => {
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

    it("keeps a grid-width palette at the top where a list-width one must dock", () => {
      const layout = {
        columnsRect: makeRect(0, 1200),
        toolbarRect: makeRect(260, 940),
        topRightItemRects: [makeRect(1160, 1196)],
        paletteCount: 1,
      };

      expect(
        shouldDockPinnedPalettesToSide({ ...layout, paletteWidths: [160] }),
      ).toBe(false);
      expect(
        shouldDockPinnedPalettesToSide({
          ...layout,
          paletteWidths: [PINNED_PALETTE_LIST_WIDTH_PX],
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

    // Electrical palette is already pinned by default; verify it mirrors IEC and switch back to ANSI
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
  });

  it("re-measures pinned palette docking when langCode switches between LTR and RTL", async () => {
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
            right: 1440,
            bottom: 800,
            width: 1440,
            height: 800,
            toJSON: () => ({}),
          } as DOMRect;
        }
        if (this.classList.contains("App-toolbar-container")) {
          // Asymmetric position: right side fits both pinned palettes (580px),
          // left side does not (120px).
          return {
            x: 160,
            y: 16,
            left: 160,
            top: 16,
            right: 820,
            bottom: 60,
            width: 660,
            height: 44,
            toJSON: () => ({}),
          } as DOMRect;
        }
        if (
          this.parentElement?.classList.contains("exc-region-top-right-content")
        ) {
          const isRTL = document.documentElement.dir === "rtl";
          const left = isRTL ? 4 : 1400;
          return {
            x: left,
            y: 16,
            left,
            top: 16,
            right: left + 36,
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

      const { rerender } = await render(<Excalidraw langCode="en" />);

      const topContainer = await screen.findByTestId(
        "engineering-pinned-palettes",
      );
      expect(topContainer.getAttribute("data-placement")).toBe("top");

      rerender(<Excalidraw langCode="ar-SA" />);
      await waitFor(() => {
        expect(document.documentElement.dir).toBe("rtl");
        expect(
          screen
            .getByTestId("engineering-pinned-palettes")
            .getAttribute("data-placement"),
        ).toBe("side");
      });

      rerender(<Excalidraw langCode="en" />);
      await waitFor(() => {
        expect(document.documentElement.dir).toBe("ltr");
        expect(
          screen
            .getByTestId("engineering-pinned-palettes")
            .getAttribute("data-placement"),
        ).toBe("top");
      });
    } finally {
      rectSpy.mockRestore();
      await act(() => setLanguage(defaultLang));
    }
  });
});
