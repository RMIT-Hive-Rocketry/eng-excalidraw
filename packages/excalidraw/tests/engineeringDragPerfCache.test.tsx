import React from "react";
import { act } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { KEYS } from "@excalidraw/common";
import { isTextElement, newElementWith } from "@excalidraw/element";
import { CaptureUpdateAction } from "@excalidraw/history";

import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { Keyboard, Pointer } from "./helpers/ui";
import { GlobalTestState, render } from "./test-utils";

const { h } = window;
const mouse = new Pointer("mouse");

describe("Schematic drag performance caches", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("symbol_port spatial hash grid", () => {
    const insertResistorAndWarmCache = async () => {
      await render(<Excalidraw handleKeyboardGlobally={true} />);
      API.setAppState({ width: 1200, height: 800 });

      act(() => {
        h.app.engineering.insertElectricalSymbol("resistor", [200, 200]);
      });

      const firstPort = h.app.scene
        .getNonDeletedElements()
        .find((el) => el.customData?.engineering?.kind === "symbol_port");
      expect(firstPort).toBeDefined();

      const px = firstPort!.x + firstPort!.width / 2;
      const py = firstPort!.y + firstPort!.height / 2;

      // warm the spatial hash grid cache for the current sceneNonce
      expect(h.app.engineering.findNearestSymbolPort(px + 2, py - 2)).toEqual([
        px,
        py,
      ]);
      expect(
        h.app.engineering.findNearestSymbolPort(px + 500, py + 500),
      ).toBeNull();

      return { firstPort: firstPort!, px, py };
    };

    it("keeps port lookups accurate across moves, edits, deletions, and undo/redo", async () => {
      const { firstPort, px, py } = await insertResistorAndWarmCache();

      // Move: moving all group elements invalidates sceneNonce and updates grid cells
      API.updateScene({
        elements: h.app.scene.getNonDeletedElements().map((el) =>
          newElementWith(el, {
            x: el.x + 150,
            y: el.y + 80,
          }),
        ),
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
      expect(h.app.engineering.findNearestSymbolPort(px, py)).toBeNull();
      expect(
        h.app.engineering.findNearestSymbolPort(px + 150, py + 80),
      ).toEqual([px + 150, py + 80]);

      // Edit: updating a port element's coordinates invalidates sceneNonce and updates grid cells
      API.updateScene({
        elements: h.app.scene.getNonDeletedElements().map((el) =>
          el.id === firstPort.id
            ? newElementWith(el, {
                x: el.x + 20,
              })
            : el,
        ),
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
      expect(
        h.app.engineering.findNearestSymbolPort(px + 150, py + 80),
      ).toBeNull();
      expect(
        h.app.engineering.findNearestSymbolPort(px + 170, py + 80),
      ).toEqual([px + 170, py + 80]);

      // Delete + Undo / Redo: grid cache stays synchronized with scene history
      API.setSelectedElements([...h.app.scene.getNonDeletedElements()]);
      Keyboard.keyPress(KEYS.DELETE, GlobalTestState.interactiveCanvas);
      expect(
        h.app.engineering.findNearestSymbolPort(px + 170, py + 80),
      ).toBeNull();

      Keyboard.undo();
      expect(
        h.app.engineering.findNearestSymbolPort(px + 170, py + 80),
      ).toEqual([px + 170, py + 80]);

      Keyboard.redo();
      expect(
        h.app.engineering.findNearestSymbolPort(px + 170, py + 80),
      ).toBeNull();
    });

    it("does not rescan the scene during a drag", async () => {
      const { px, py } = await insertResistorAndWarmCache();

      // Start drag so handlePointerDown warms initial state, then verify
      // subsequent port lookups and pointermove frames hit the spatial cache.
      act(() => {
        h.app.engineering.selectElectricalSymbol("resistor");
      });
      mouse.downAt(400, 400);

      const sceneScanSpy = vi.spyOn(h.app.scene, "getNonDeletedElements");
      sceneScanSpy.mockClear();

      for (let i = 0; i < 10; i++) {
        h.app.engineering.findNearestSymbolPort(px + (i % 3), py - (i % 2));
        h.app.engineering.findNearestSymbolPort(px + 300 + i * 10, py + 300);
      }

      mouse.moveTo(460, 400);
      mouse.moveTo(520, 400);
      mouse.moveTo(px + 2, py);
      expect(sceneScanSpy).not.toHaveBeenCalled();

      Keyboard.keyPress(KEYS.ESCAPE, GlobalTestState.interactiveCanvas);
      sceneScanSpy.mockRestore();
    });
  });

  describe("getNextPidDesignator cache", () => {
    const placeSolenoidValve = async () => {
      await render(<Excalidraw handleKeyboardGlobally={true} />);
      API.setAppState({ width: 1200, height: 800 });

      act(() => {
        h.app.engineering.setPidLabelsEnabled(true);
        h.app.engineering.selectPidSymbol("solenoid_valve");
      });
      mouse.clickAt(200, 200);

      const valveLabel = h.app.scene
        .getNonDeletedElements()
        .find(
          (el) =>
            isTextElement(el) &&
            el.customData?.engineering?.kind === "pid_label" &&
            el.customData?.engineering?.symbolId === "solenoid_valve",
        );
      expect(valveLabel).toBeDefined();
      expect(h.app.engineering.getNextPidDesignator("solenoid_valve")).toBe(
        "SV-2",
      );

      return { valveLabel: valveLabel! };
    };

    it("keeps the next designator accurate across edits, moves, deletions, and undo/redo", async () => {
      const { valveLabel } = await placeSolenoidValve();

      // Edit: updating the valve's designator text invalidates the designator cache
      API.updateScene({
        elements: h.app.scene.getNonDeletedElements().map((el) =>
          el.id === valveLabel.id && isTextElement(el)
            ? newElementWith(el, {
                text: "SV-5",
                originalText: "SV-5",
              })
            : el,
        ),
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
      expect(h.app.engineering.getNextPidDesignator("solenoid_valve")).toBe(
        "SV-6",
      );

      // Move: moving all elements preserves accurate numbering after cache rebuild
      API.updateScene({
        elements: h.app.scene.getNonDeletedElements().map((el) =>
          newElementWith(el, {
            x: el.x + 60,
            y: el.y + 40,
          }),
        ),
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
      expect(h.app.engineering.getNextPidDesignator("solenoid_valve")).toBe(
        "SV-6",
      );

      // Delete + Undo / Redo: designator cache stays synchronized with scene history
      API.setSelectedElements([...h.app.scene.getNonDeletedElements()]);
      Keyboard.keyPress(KEYS.DELETE, GlobalTestState.interactiveCanvas);
      expect(h.app.engineering.getNextPidDesignator("solenoid_valve")).toBe(
        "SV-1",
      );

      Keyboard.undo();
      expect(h.app.engineering.getNextPidDesignator("solenoid_valve")).toBe(
        "SV-6",
      );

      Keyboard.redo();
      expect(h.app.engineering.getNextPidDesignator("solenoid_valve")).toBe(
        "SV-1",
      );
    });

    it("does not rescan the scene during a drag", async () => {
      await placeSolenoidValve();

      // Start dragging another solenoid valve and warm caches on first move
      act(() => {
        h.app.engineering.selectPidSymbol("solenoid_valve");
      });
      mouse.downAt(350, 300);
      mouse.moveTo(470, 300);
      expect(h.app.engineering.getLiveOverlay()?.kind).toBe(
        "schematic_preview",
      );

      // Subsequent drag frames at the same sceneNonce must reuse cached designator
      const sceneScanSpy = vi.spyOn(h.app.scene, "getNonDeletedElements");
      sceneScanSpy.mockClear();

      for (const dragX of [490, 510, 530]) {
        mouse.moveTo(dragX, 300);
        const overlay = h.app.engineering.getLiveOverlay();
        expect(overlay?.kind).toBe("schematic_preview");
        expect(
          overlay?.kind === "schematic_preview" &&
            overlay.primitives.some(
              (prim) => prim.kind === "text" && prim.text === "SV-2",
            ),
        ).toBe(true);
      }
      expect(sceneScanSpy).not.toHaveBeenCalled();

      Keyboard.keyPress(KEYS.ESCAPE, GlobalTestState.interactiveCanvas);
      sceneScanSpy.mockRestore();
    });
  });
});
