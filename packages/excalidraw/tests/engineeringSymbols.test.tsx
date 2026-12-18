import React from "react";
import { act } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { computeWireJunctionDots } from "@excalidraw/element";

import {
  ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY,
  ENGINEERING_PINNED_PALETTES_STORAGE_KEY,
  ENGINEERING_PINNED_PALETTE_VIEW_MODES_STORAGE_KEY,
  ENGINEERING_SYMBOL_REPEAT_HINT_SEEN_STORAGE_KEY,
  ENGINEERING_SYMBOL_ROTATE_HINT_SEEN_STORAGE_KEY,
} from "../components/App.engineering";
import { ENGINEERING_TOOLS_SEEN_STORAGE_KEY } from "../components/Engineering/EngineeringToolsDropdown";
import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { Pointer } from "./helpers/ui";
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
