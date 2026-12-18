import React from "react";
import { act } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { computeWireJunctionDots } from "@excalidraw/element";

import {
  ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY,
  ENGINEERING_PINNED_PALETTES_STORAGE_KEY,
  ENGINEERING_PINNED_PALETTE_VIEW_MODES_STORAGE_KEY,
  ENGINEERING_SYMBOL_REPEAT_HINT_SEEN_STORAGE_KEY,
  ENGINEERING_SYMBOL_REPEAT_HINT_WINDOW_MS,
  ENGINEERING_SYMBOL_ROTATE_HINT_SEEN_STORAGE_KEY,
} from "../components/App.engineering";
import { ENGINEERING_TOOLS_SEEN_STORAGE_KEY } from "../components/Engineering/EngineeringToolsDropdown";
import { getShortcutKey } from "../shortcut";
import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { Keyboard, Pointer } from "./helpers/ui";
import { render } from "./test-utils";

const { h } = window;
const mouse = new Pointer("mouse");

describe("Electrical, P&ID, and aerospace engineering symbols", () => {
  beforeEach(() => {
    window.localStorage.removeItem(ENGINEERING_TOOLS_SEEN_STORAGE_KEY);
    window.localStorage.removeItem(ENGINEERING_PINNED_PALETTES_STORAGE_KEY);
    window.localStorage.removeItem(
      ENGINEERING_PINNED_PALETTE_VIEW_MODES_STORAGE_KEY,
    );
    window.localStorage.removeItem(ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY);
    window.localStorage.removeItem(
      ENGINEERING_SYMBOL_ROTATE_HINT_SEEN_STORAGE_KEY,
    );
    window.localStorage.removeItem(
      ENGINEERING_SYMBOL_REPEAT_HINT_SEEN_STORAGE_KEY,
    );
  });

  it("keeps electrical, P&ID, and aerospace symbol tools armed while holding Alt and reverts to selection on a non-Alt placement", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    // 1. Electrical symbol: Alt+click places without selecting and keeps ghost active
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    expect(h.state.activeTool.type).toBe("electrical_symbol");
    expect(h.state.activeTool.locked).toBe(false);

    Keyboard.withModifierKeys({ alt: true }, () => {
      mouse.clickAt(160, 200);
    });
    expect(h.state.activeTool.type).toBe("electrical_symbol");
    expect(h.state.activeTool.locked).toBe(false);
    expect(h.state.selectedElementIds).toEqual({});
    expect(h.state.selectedGroupIds).toEqual({});
    const countAfterFirst = h.app.scene.getNonDeletedElements().length;
    expect(countAfterFirst).toBe(3);

    const ghostAfterAltClick = h.app.engineering.getLiveOverlay();
    expect(ghostAfterAltClick?.kind).toBe("schematic_preview");

    // Alt+drag also keeps the tool active and unselected
    Keyboard.withModifierKeys({ alt: true }, () => {
      mouse.downAt(340, 200);
      mouse.moveTo(500, 200);
      mouse.up();
    });
    expect(h.state.activeTool.type).toBe("electrical_symbol");
    expect(h.state.activeTool.locked).toBe(false);
    expect(h.state.selectedElementIds).toEqual({});
    expect(h.state.selectedGroupIds).toEqual({});
    const countAfterDrag = h.app.scene.getNonDeletedElements().length;
    expect(countAfterDrag).toBeGreaterThan(countAfterFirst);

    // Final click without Alt places, selects the new symbol, and reverts to selection
    mouse.clickAt(160, 360);
    expect(h.state.activeTool.type).toBe("selection");
    expect(Object.keys(h.state.selectedElementIds).length).toBeGreaterThan(0);
    expect(Object.keys(h.state.selectedGroupIds).length).toBe(1);
    expect(h.app.engineering.getLiveOverlay()).toBeNull();

    // 2. P&ID symbol: Alt+click repeats cleanly, non-Alt click reverts
    const beforePidCount = h.app.scene.getNonDeletedElements().length;
    act(() => {
      h.app.engineering.selectPidSymbol("manual_valve");
    });
    Keyboard.withModifierKeys({ alt: true }, () => {
      mouse.clickAt(260, 440);
    });
    expect(h.state.activeTool.type).toBe("pid_symbol");
    expect(h.state.activeTool.locked).toBe(false);
    expect(h.state.selectedElementIds).toEqual({});
    expect(h.app.scene.getNonDeletedElements().length).toBeGreaterThan(
      beforePidCount,
    );

    const afterFirstPidCount = h.app.scene.getNonDeletedElements().length;
    mouse.clickAt(440, 440);
    expect(h.state.activeTool.type).toBe("selection");
    expect(h.app.scene.getNonDeletedElements().length).toBeGreaterThan(
      afterFirstPidCount,
    );
    expect(Object.keys(h.state.selectedElementIds).length).toBeGreaterThan(0);

    // 3. Aerospace marker (cg_marker): Alt+click repeats cleanly, non-Alt click reverts
    const beforeCgCount = h.app.scene.getNonDeletedElements().length;
    act(() => {
      h.app.setActiveTool({ type: "cg_marker" });
    });
    Keyboard.withModifierKeys({ alt: true }, () => {
      mouse.clickAt(620, 260);
    });
    expect(h.state.activeTool.type).toBe("cg_marker");
    expect(h.state.activeTool.locked).toBe(false);
    expect(h.state.selectedElementIds).toEqual({});
    expect(h.app.scene.getNonDeletedElements().length).toBeGreaterThan(
      beforeCgCount,
    );

    const afterFirstCgCount = h.app.scene.getNonDeletedElements().length;
    mouse.clickAt(720, 260);
    expect(h.state.activeTool.type).toBe("selection");
    expect(h.app.scene.getNonDeletedElements().length).toBeGreaterThan(
      afterFirstCgCount,
    );
    expect(Object.keys(h.state.selectedElementIds).length).toBeGreaterThan(0);
  });

  it("shows a one-time Alt-hold repeat hint toast when placing the same symbol consecutively in quick succession", async () => {
    window.localStorage.setItem(
      ENGINEERING_SYMBOL_ROTATE_HINT_SEEN_STORAGE_KEY,
      "1",
    );
    let now = 1_000_000;
    const nowSpy = vi.spyOn(Date, "now").mockImplementation(() => now);
    try {
      await render(<Excalidraw />);
      API.setAppState({ width: 1200, height: 800 });

      const altLabel = getShortcutKey("Alt");

      // 1. Placing two DIFFERENT symbols in quick succession -> no repeat hint
      act(() => {
        h.app.engineering.selectElectricalSymbol("resistor");
      });
      mouse.clickAt(160, 200);
      expect(h.state.toast).toBeNull();

      now += 1_000;
      act(() => {
        h.app.engineering.selectElectricalSymbol("capacitor");
      });
      mouse.clickAt(320, 200);
      expect(h.state.toast).toBeNull();

      // 2. Switching to a non-symbol tool (wire) breaks the quick-succession streak
      now += 1_000;
      act(() => {
        h.app.setActiveTool({ type: "wire" });
        h.app.engineering.selectElectricalSymbol("capacitor");
      });
      mouse.clickAt(480, 200);
      expect(h.state.toast).toBeNull();

      // 3. Placing the same symbol outside the quick-succession window -> no repeat hint
      now += ENGINEERING_SYMBOL_REPEAT_HINT_WINDOW_MS + 1;
      act(() => {
        h.app.engineering.selectElectricalSymbol("capacitor");
      });
      mouse.clickAt(160, 340);
      expect(h.state.toast).toBeNull();

      // 4. Placing the same symbol again within the window -> shows closable hint toast once
      now += 2_000;
      act(() => {
        h.app.engineering.selectElectricalSymbol("capacitor");
      });
      mouse.clickAt(320, 340);
      expect(h.state.toast?.message).toContain(altLabel);
      expect(h.state.toast?.closable).toBe(true);
      expect(
        window.localStorage.getItem(
          ENGINEERING_SYMBOL_REPEAT_HINT_SEEN_STORAGE_KEY,
        ),
      ).toBe("1");

      // 5. Subsequent quick-succession placements do NOT show the hint again
      API.setAppState({ toast: null });
      now += 1_000;
      act(() => {
        h.app.engineering.selectElectricalSymbol("capacitor");
      });
      mouse.clickAt(480, 340);
      expect(h.state.toast).toBeNull();
    } finally {
      nowSpy.mockRestore();
    }
  });

  it("suppresses the repeat hint toast when already using Alt or tool lock and marks the hint seen when Alt is used", async () => {
    window.localStorage.setItem(
      ENGINEERING_SYMBOL_ROTATE_HINT_SEEN_STORAGE_KEY,
      "1",
    );
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    // 1. Using tool lock to place the same symbol repeatedly does not trigger the Alt toast
    act(() => {
      h.app.toggleLock();
      h.app.engineering.selectPidSymbol("manual_valve");
    });
    mouse.clickAt(200, 220);
    mouse.clickAt(380, 220);
    expect(h.state.toast).toBeNull();
    expect(
      window.localStorage.getItem(
        ENGINEERING_SYMBOL_REPEAT_HINT_SEEN_STORAGE_KEY,
      ),
    ).toBeNull();

    // 2. Using Alt to multi-place suppresses the toast AND marks it seen for future sessions
    act(() => {
      h.app.toggleLock();
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    Keyboard.withModifierKeys({ alt: true }, () => {
      mouse.clickAt(200, 360);
    });
    mouse.clickAt(380, 360);
    expect(h.state.toast).toBeNull();
    expect(
      window.localStorage.getItem(
        ENGINEERING_SYMBOL_REPEAT_HINT_SEEN_STORAGE_KEY,
      ),
    ).toBe("1");

    // 3. Re-arming and placing the same symbol twice normally afterwards stays silent
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    mouse.clickAt(560, 360);
    expect(h.state.toast).toBeNull();
  });

  it("renders a junction dot when 3 symbols meet at a port and preserves it when adding a wire", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    // 1. Place Resistor 1 horizontally from (100, 200) to (300, 200)
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    mouse.downAt(100, 200);
    mouse.moveTo(300, 200);
    mouse.upAt(300, 200);

    // 2. Place Resistor 2 from (300, 200) to (480, 200) -> 2 symbols at (300, 200): no junction dot
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    mouse.downAt(300, 200);
    mouse.moveTo(480, 200);
    mouse.upAt(480, 200);

    expect(
      computeWireJunctionDots(h.app.scene.getNonDeletedElements()),
    ).toHaveLength(0);

    // 3. Place Capacitor 3 downwards from (300, 200) to (300, 340) -> 3 symbols at (300, 200): 1 junction dot
    act(() => {
      h.app.engineering.selectElectricalSymbol("capacitor");
    });
    mouse.downAt(300, 200);
    mouse.moveTo(300, 340);
    mouse.upAt(300, 340);

    const dotsThreeSymbols = computeWireJunctionDots(
      h.app.scene.getNonDeletedElements(),
    );
    expect(dotsThreeSymbols).toHaveLength(1);
    expect(dotsThreeSymbols[0].x).toBeCloseTo(300, 1);
    expect(dotsThreeSymbols[0].y).toBeCloseTo(200, 1);
    expect(dotsThreeSymbols[0].strokeColor).not.toBe("transparent");

    // 4. Add a wire starting at (300, 200) and routing to (300, 100) -> junction dot remains
    act(() => {
      h.app.setActiveTool({ type: "wire" });
    });
    mouse.downAt(300, 200);
    mouse.moveTo(300, 100);
    mouse.upAt(300, 100);

    const dotsWithWire = computeWireJunctionDots(
      h.app.scene.getNonDeletedElements(),
    );
    expect(dotsWithWire).toHaveLength(1);
    expect(dotsWithWire[0].x).toBeCloseTo(300, 1);
    expect(dotsWithWire[0].y).toBeCloseTo(200, 1);
    expect(dotsWithWire[0].strokeColor).not.toBe("transparent");
  });
});
