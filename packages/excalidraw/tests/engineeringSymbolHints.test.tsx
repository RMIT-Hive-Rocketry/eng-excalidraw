import React from "react";
import { act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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

const altClickAt = (x: number, y: number) => {
  Keyboard.withModifierKeys({ alt: true }, () => {
    mouse.clickAt(x, y);
  });
};

const ALT_REPEAT_TOOLS = [
  {
    tool: "electrical_symbol",
    arm: () => h.app.engineering.selectElectricalSymbol("resistor"),
  },
  {
    tool: "pid_symbol",
    arm: () => h.app.engineering.selectPidSymbol("manual_valve"),
  },
  {
    tool: "cg_marker",
    arm: () => h.app.setActiveTool({ type: "cg_marker" }),
  },
] as const;

describe("engineering symbol placement hints", () => {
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

  describe("Alt-hold repeat placement", () => {
    it.each(ALT_REPEAT_TOOLS)(
      "keeps the $tool tool armed and unlocked after an Alt+click placement",
      async ({ tool, arm }) => {
        await render(<Excalidraw />);
        API.setAppState({ width: 1200, height: 800 });
        act(() => {
          arm();
        });
        expect(h.state.activeTool.type).toBe(tool);
        expect(h.state.activeTool.locked).toBe(false);

        altClickAt(260, 440);

        expect(h.state.activeTool.type).toBe(tool);
        expect(h.state.activeTool.locked).toBe(false);
      },
    );

    it.each(ALT_REPEAT_TOOLS)(
      "places an Alt+clicked $tool placement without selecting it",
      async ({ arm }) => {
        await render(<Excalidraw />);
        API.setAppState({ width: 1200, height: 800 });
        act(() => {
          arm();
        });

        altClickAt(260, 440);

        expect(h.app.scene.getNonDeletedElements().length).toBeGreaterThan(0);
        expect(h.state.selectedElementIds).toEqual({});
        expect(h.state.selectedGroupIds).toEqual({});
      },
    );

    it.each(ALT_REPEAT_TOOLS)(
      "reverts from $tool to the selection tool and selects the placement on a plain click after an Alt placement",
      async ({ arm }) => {
        await render(<Excalidraw />);
        API.setAppState({ width: 1200, height: 800 });
        act(() => {
          arm();
        });
        altClickAt(260, 440);
        const countAfterAltClick = h.app.scene.getNonDeletedElements().length;

        mouse.clickAt(440, 440);

        expect(h.state.activeTool.type).toBe("selection");
        expect(h.app.scene.getNonDeletedElements().length).toBeGreaterThan(
          countAfterAltClick,
        );
        expect(Object.keys(h.state.selectedElementIds).length).toBeGreaterThan(
          0,
        );
        expect(Object.keys(h.state.selectedGroupIds)).toHaveLength(1);
      },
    );

    it("places a complete resistor on Alt+click", async () => {
      await render(<Excalidraw />);
      API.setAppState({ width: 1200, height: 800 });
      act(() => {
        h.app.engineering.selectElectricalSymbol("resistor");
      });

      altClickAt(160, 200);

      expect(h.app.scene.getNonDeletedElements()).toHaveLength(3);
    });

    it("keeps showing the hover ghost after an Alt+click placement", async () => {
      await render(<Excalidraw />);
      API.setAppState({ width: 1200, height: 800 });
      act(() => {
        h.app.engineering.selectElectricalSymbol("resistor");
      });

      altClickAt(160, 200);

      expect(h.app.engineering.getLiveOverlay()?.kind).toBe(
        "schematic_preview",
      );
    });

    it("keeps the electrical symbol tool armed and unlocked after an Alt+drag placement", async () => {
      await render(<Excalidraw />);
      API.setAppState({ width: 1200, height: 800 });
      act(() => {
        h.app.engineering.selectElectricalSymbol("resistor");
      });

      Keyboard.withModifierKeys({ alt: true }, () => {
        mouse.downAt(340, 200);
        mouse.moveTo(500, 200);
        mouse.up();
      });

      expect(h.state.activeTool.type).toBe("electrical_symbol");
      expect(h.state.activeTool.locked).toBe(false);
    });

    it("places an Alt+dragged symbol without selecting it", async () => {
      await render(<Excalidraw />);
      API.setAppState({ width: 1200, height: 800 });
      act(() => {
        h.app.engineering.selectElectricalSymbol("resistor");
      });

      Keyboard.withModifierKeys({ alt: true }, () => {
        mouse.downAt(340, 200);
        mouse.moveTo(500, 200);
        mouse.up();
      });

      expect(h.app.scene.getNonDeletedElements().length).toBeGreaterThan(0);
      expect(h.state.selectedElementIds).toEqual({});
      expect(h.state.selectedGroupIds).toEqual({});
    });

    it("hides the hover ghost after a plain click ends an Alt placement streak", async () => {
      await render(<Excalidraw />);
      API.setAppState({ width: 1200, height: 800 });
      act(() => {
        h.app.engineering.selectElectricalSymbol("resistor");
      });
      altClickAt(160, 200);

      mouse.clickAt(160, 360);

      expect(h.app.engineering.getLiveOverlay()).toBeNull();
    });
  });

  describe("repeat hint toast", () => {
    let now = 0;
    const altLabel = getShortcutKey("Alt");

    const placeElectricalSymbol = (
      id: Parameters<typeof h.app.engineering.selectElectricalSymbol>[0],
      [x, y]: [number, number],
    ) => {
      act(() => {
        h.app.engineering.selectElectricalSymbol(id);
      });
      mouse.clickAt(x, y);
    };

    beforeEach(() => {
      window.localStorage.setItem(
        ENGINEERING_SYMBOL_ROTATE_HINT_SEEN_STORAGE_KEY,
        "1",
      );
      now = 1_000_000;
      vi.spyOn(Date, "now").mockImplementation(() => now);
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("shows no repeat hint when two different symbols are placed in quick succession", async () => {
      await render(<Excalidraw />);
      API.setAppState({ width: 1200, height: 800 });
      placeElectricalSymbol("resistor", [160, 200]);
      now += 1_000;

      placeElectricalSymbol("capacitor", [320, 200]);

      expect(h.state.toast).toBeNull();
    });

    it("shows no repeat hint when a non-symbol tool interrupts two identical placements", async () => {
      await render(<Excalidraw />);
      API.setAppState({ width: 1200, height: 800 });
      placeElectricalSymbol("capacitor", [320, 200]);
      now += 1_000;

      act(() => {
        h.app.setActiveTool({ type: "wire" });
      });
      placeElectricalSymbol("capacitor", [480, 200]);

      expect(h.state.toast).toBeNull();
    });

    it("shows no repeat hint when the same symbol is placed again outside the quick-succession window", async () => {
      await render(<Excalidraw />);
      API.setAppState({ width: 1200, height: 800 });
      placeElectricalSymbol("capacitor", [480, 200]);
      now += ENGINEERING_SYMBOL_REPEAT_HINT_WINDOW_MS + 1;

      placeElectricalSymbol("capacitor", [160, 340]);

      expect(h.state.toast).toBeNull();
    });

    it("shows a closable Alt-hold hint when the same symbol is placed twice within the window", async () => {
      await render(<Excalidraw />);
      API.setAppState({ width: 1200, height: 800 });
      placeElectricalSymbol("capacitor", [160, 340]);
      now += 2_000;

      placeElectricalSymbol("capacitor", [320, 340]);

      expect(h.state.toast?.message).toContain(altLabel);
      expect(h.state.toast?.closable).toBe(true);
    });

    it("records the repeat hint as seen once it has been shown", async () => {
      await render(<Excalidraw />);
      API.setAppState({ width: 1200, height: 800 });
      placeElectricalSymbol("capacitor", [160, 340]);
      now += 2_000;

      placeElectricalSymbol("capacitor", [320, 340]);

      expect(
        window.localStorage.getItem(
          ENGINEERING_SYMBOL_REPEAT_HINT_SEEN_STORAGE_KEY,
        ),
      ).toBe("1");
    });

    it("shows the repeat hint only once", async () => {
      await render(<Excalidraw />);
      API.setAppState({ width: 1200, height: 800 });
      placeElectricalSymbol("capacitor", [160, 340]);
      now += 2_000;
      placeElectricalSymbol("capacitor", [320, 340]);
      expect(h.state.toast).not.toBeNull();
      API.setAppState({ toast: null });
      now += 1_000;

      placeElectricalSymbol("capacitor", [480, 340]);

      expect(h.state.toast).toBeNull();
    });

    it("shows no repeat hint when tool lock is used for consecutive placements", async () => {
      await render(<Excalidraw />);
      API.setAppState({ width: 1200, height: 800 });
      act(() => {
        h.app.toggleLock();
        h.app.engineering.selectPidSymbol("manual_valve");
      });

      mouse.clickAt(200, 220);
      mouse.clickAt(380, 220);

      expect(h.state.toast).toBeNull();
    });

    it("leaves the repeat hint unseen when tool lock is used for consecutive placements", async () => {
      await render(<Excalidraw />);
      API.setAppState({ width: 1200, height: 800 });
      act(() => {
        h.app.toggleLock();
        h.app.engineering.selectPidSymbol("manual_valve");
      });

      mouse.clickAt(200, 220);
      mouse.clickAt(380, 220);

      expect(
        window.localStorage.getItem(
          ENGINEERING_SYMBOL_REPEAT_HINT_SEEN_STORAGE_KEY,
        ),
      ).toBeNull();
    });

    it("shows no repeat hint when Alt is used to place repeatedly", async () => {
      await render(<Excalidraw />);
      API.setAppState({ width: 1200, height: 800 });
      act(() => {
        h.app.engineering.selectElectricalSymbol("resistor");
      });

      altClickAt(200, 360);
      mouse.clickAt(380, 360);

      expect(h.state.toast).toBeNull();
    });

    it("records the repeat hint as seen when Alt is used to place repeatedly", async () => {
      await render(<Excalidraw />);
      API.setAppState({ width: 1200, height: 800 });
      act(() => {
        h.app.engineering.selectElectricalSymbol("resistor");
      });

      altClickAt(200, 360);
      mouse.clickAt(380, 360);

      expect(
        window.localStorage.getItem(
          ENGINEERING_SYMBOL_REPEAT_HINT_SEEN_STORAGE_KEY,
        ),
      ).toBe("1");
    });

    it("stays silent on later quick repeats once Alt has been used", async () => {
      await render(<Excalidraw />);
      API.setAppState({ width: 1200, height: 800 });
      act(() => {
        h.app.engineering.selectElectricalSymbol("resistor");
      });
      altClickAt(200, 360);
      mouse.clickAt(380, 360);

      placeElectricalSymbol("resistor", [560, 360]);

      expect(h.state.toast).toBeNull();
    });
  });
});
