import React from "react";
import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DrawingScaleConfig } from "@excalidraw/engineering";

import {
  ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY,
  ENGINEERING_PINNED_PALETTES_STORAGE_KEY,
  ENGINEERING_PINNED_PALETTE_VIEW_MODES_STORAGE_KEY,
} from "../components/App.engineering";
import { ENGINEERING_TOOLS_SEEN_STORAGE_KEY } from "../components/Engineering/EngineeringToolsDropdown";
import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { Pointer } from "./helpers/ui";
import { render } from "./test-utils";

const { h } = window;
const mouse = new Pointer("mouse");

const MM_SCALE: DrawingScaleConfig = {
  pixelsPerUnit: 10,
  unit: "mm",
  precision: 1,
  showScaleBar: false,
};
const INCH_SCALE: DrawingScaleConfig = {
  pixelsPerUnit: 100,
  unit: "in",
  precision: 2,
  showScaleBar: false,
};
const PX_SCALE: DrawingScaleConfig = {
  pixelsPerUnit: 1,
  unit: "px",
  precision: 1,
  showScaleBar: false,
};

const setScale = (engineeringScale: DrawingScaleConfig) =>
  API.setAppState({ width: 1200, height: 800, engineeringScale });

/**
 * Renders the editor with requestAnimationFrame under test control, so the
 * readout's per-frame coalescing can be driven deterministically.
 */
const setupCursorReadout = async () => {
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
    const pending = Array.from(rafCallbacks.values());
    rafCallbacks.clear();
    for (const cb of pending) {
      cb(performance.now());
    }
  };
  const getComputedStyleSpy = vi.spyOn(window, "getComputedStyle");

  const { unmount } = await render(<Excalidraw />);
  const readout = screen.getByTestId(
    "engineering-status-cursor-coords",
  ) as HTMLCanvasElement;
  const ctx = readout.getContext("2d")!;
  const fillTextSpy = vi.spyOn(ctx, "fillText");

  return {
    cancelRafSpy,
    fillTextSpy,
    flushRaf,
    getComputedStyleSpy,
    rafCallbacks,
    rafSpy,
    readout,
    unmount,
  };
};

describe("Engineering cursor coordinate readout", () => {
  beforeEach(() => {
    window.localStorage.removeItem(ENGINEERING_TOOLS_SEEN_STORAGE_KEY);
    window.localStorage.removeItem(ENGINEERING_PINNED_PALETTES_STORAGE_KEY);
    window.localStorage.removeItem(
      ENGINEERING_PINNED_PALETTE_VIEW_MODES_STORAGE_KEY,
    );
    window.localStorage.removeItem(ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("formatted readout", () => {
    it("draws onto a canvas rather than DOM text", async () => {
      const { readout } = await setupCursorReadout();
      expect(readout.tagName).toBe("CANVAS");
    });

    it("shows a placeholder readout before the pointer enters the canvas", async () => {
      const { fillTextSpy } = await setupCursorReadout();

      setScale(MM_SCALE);

      expect(fillTextSpy).toHaveBeenCalledWith(
        "X: —, Y: — mm",
        expect.any(Number),
        expect.any(Number),
      );
    });

    it.each([
      ["mm at 1 decimal", MM_SCALE, "X: 30.0, Y: 15.0 mm"],
      ["inches at 2 decimals", INCH_SCALE, "X: 3.00, Y: 1.50 in"],
      ["whole pixels at 1:1", PX_SCALE, "X: 300, Y: 150 px"],
    ])(
      "formats the pointer position in %s",
      async (_label, scale, expected) => {
        const { fillTextSpy, flushRaf } = await setupCursorReadout();
        setScale(scale);
        fillTextSpy.mockClear();

        mouse.moveTo(300, 150);
        flushRaf();

        expect(fillTextSpy).toHaveBeenCalledTimes(1);
        expect(fillTextSpy).toHaveBeenLastCalledWith(
          expected,
          expect.any(Number),
          expect.any(Number),
        );
      },
    );

    it("redraws synchronously when the drawing scale changes", async () => {
      const { fillTextSpy, flushRaf } = await setupCursorReadout();
      setScale(MM_SCALE);
      mouse.moveTo(300, 150);
      flushRaf();
      fillTextSpy.mockClear();

      setScale(INCH_SCALE);

      expect(fillTextSpy).toHaveBeenCalledTimes(1);
      expect(fillTextSpy).toHaveBeenLastCalledWith(
        "X: 3.00, Y: 1.50 in",
        expect.any(Number),
        expect.any(Number),
      );
    });

    it("resets to the placeholder when the hover preview is cleared", async () => {
      const { fillTextSpy, flushRaf } = await setupCursorReadout();
      setScale(PX_SCALE);
      mouse.moveTo(300, 150);
      flushRaf();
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
    });
  });

  describe("animation frame scheduling", () => {
    it("defers the draw to an animation frame instead of drawing on pointer move", async () => {
      const { fillTextSpy, rafSpy } = await setupCursorReadout();
      setScale(MM_SCALE);
      fillTextSpy.mockClear();
      rafSpy.mockClear();

      mouse.moveTo(250, 125);

      expect(fillTextSpy).not.toHaveBeenCalled();
      expect(rafSpy).toHaveBeenCalledTimes(1);
    });

    it("coalesces several moves within one frame into a single draw", async () => {
      const { fillTextSpy, flushRaf, rafSpy } = await setupCursorReadout();
      setScale(MM_SCALE);
      fillTextSpy.mockClear();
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
    });

    it("skips the redraw when the formatted coordinates are unchanged", async () => {
      const { fillTextSpy, flushRaf } = await setupCursorReadout();
      setScale(MM_SCALE);
      mouse.moveTo(250, 125);
      flushRaf();
      fillTextSpy.mockClear();

      mouse.moveTo(250, 125);
      flushRaf();

      expect(fillTextSpy).not.toHaveBeenCalled();
    });

    it("skips the redraw when the surrounding status bar re-renders", async () => {
      const { fillTextSpy, flushRaf } = await setupCursorReadout();
      setScale(MM_SCALE);
      mouse.moveTo(250, 125);
      flushRaf();
      fillTextSpy.mockClear();

      fireEvent.click(screen.getByTestId("engineering-status-cad-btn"));

      expect(h.state.engineeringCadPresetActive).toBe(true);
      expect(fillTextSpy).not.toHaveBeenCalled();
    });

    it("cancels the pending animation frame on unmount", async () => {
      const { cancelRafSpy, flushRaf, rafCallbacks, unmount } =
        await setupCursorReadout();
      setScale(MM_SCALE);
      mouse.moveTo(250, 125);
      flushRaf();

      mouse.moveTo(100, 100);
      expect(rafCallbacks.size).toBe(1);
      const pendingId = Array.from(rafCallbacks.keys())[0];
      cancelRafSpy.mockClear();

      unmount();

      expect(cancelRafSpy).toHaveBeenCalledWith(pendingId);
      expect(rafCallbacks.size).toBe(0);
    });
  });

  describe("theme restyling", () => {
    it("does not re-read the computed canvas style while drawing frames", async () => {
      const { flushRaf, getComputedStyleSpy } = await setupCursorReadout();
      setScale(MM_SCALE);
      getComputedStyleSpy.mockClear();

      mouse.moveTo(250, 125);
      expect(getComputedStyleSpy).not.toHaveBeenCalled();

      flushRaf();
      expect(getComputedStyleSpy).not.toHaveBeenCalled();
    });

    it("re-reads the computed canvas style and redraws when the theme changes", async () => {
      const { fillTextSpy, flushRaf, getComputedStyleSpy, readout } =
        await setupCursorReadout();
      setScale(PX_SCALE);
      mouse.moveTo(300, 150);
      flushRaf();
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
    });
  });
});
