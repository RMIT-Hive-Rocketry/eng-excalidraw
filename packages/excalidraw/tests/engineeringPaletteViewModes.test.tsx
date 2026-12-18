import React from "react";
import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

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

const openEngineeringDropdown = () => {
  fireEvent.click(
    document.querySelector(
      '[data-testid="toolbar-engineering-trigger"]',
    ) as HTMLElement,
  );
};

const openPidSubmenu = async () => {
  openEngineeringDropdown();
  fireEvent.click(await screen.findByTestId("toolbar-pid-symbols-trigger"));
};

const openElectricalSubmenu = async () => {
  openEngineeringDropdown();
  fireEvent.click(
    await screen.findByTestId("toolbar-electrical-symbols-trigger"),
  );
};

const testIdsOf = (container: HTMLElement) =>
  Array.from(container.querySelectorAll("button")).map((el) =>
    el.getAttribute("data-testid"),
  );

/** Renders a wide viewport with both the P&ID and Electrical palettes pinned. */
const renderWithBothPalettesPinned = async () => {
  await render(<Excalidraw />);
  API.setAppState({ width: 1200, height: 800 });

  await openPidSubmenu();
  fireEvent.click(await screen.findByTestId("toolbar-pid-pin-btn"));

  await openElectricalSubmenu();
  fireEvent.click(await screen.findByTestId("toolbar-electrical-pin-btn"));

  return {
    pidCard: await screen.findByTestId("pinned-palette-pid"),
    electricalCard: await screen.findByTestId("pinned-palette-electrical"),
  };
};

describe("Pinned palette Grid/List view toggle", () => {
  beforeEach(() => {
    window.localStorage.removeItem(ENGINEERING_TOOLS_SEEN_STORAGE_KEY);
    window.localStorage.removeItem(ENGINEERING_PINNED_PALETTES_STORAGE_KEY);
    window.localStorage.removeItem(
      ENGINEERING_PINNED_PALETTE_VIEW_MODES_STORAGE_KEY,
    );
    window.localStorage.removeItem(ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY);
  });

  it("groups the P&ID submenu actions as Label, View then Pin with View off by default", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    await openPidSubmenu();
    await screen.findByTestId("toolbar-pid-label-btn");
    const viewBtn = await screen.findByTestId("toolbar-pid-view-btn");
    const pinBtn = await screen.findByTestId("toolbar-pid-pin-btn");

    expect(testIdsOf(pinBtn.parentElement!)).toEqual([
      "toolbar-pid-label-btn",
      "toolbar-pid-view-btn",
      "toolbar-pid-pin-btn",
    ]);
    expect(viewBtn.getAttribute("aria-pressed")).toBe("false");
  });

  it("groups the Electrical submenu actions as View then Pin", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    await openElectricalSubmenu();
    const viewBtn = await screen.findByTestId("toolbar-electrical-view-btn");

    expect(testIdsOf(viewBtn.parentElement!)).toEqual([
      "toolbar-electrical-view-btn",
      "toolbar-electrical-pin-btn",
    ]);
  });

  it("groups the pinned P&ID header actions as Label, View then Unpin in grid mode", async () => {
    const { pidCard, electricalCard } = await renderWithBothPalettesPinned();

    expect(pidCard.getAttribute("data-view-mode")).toBe("grid");
    expect(electricalCard.getAttribute("data-view-mode")).toBe("grid");
    expect(screen.queryByTestId("pinned-pid-category-valves")).toBeNull();

    const viewBtn = screen.getByTestId("pinned-palette-pid-view-btn");
    expect(testIdsOf(viewBtn.parentElement!)).toEqual([
      "pinned-palette-pid-label-btn",
      "pinned-palette-pid-view-btn",
      "pinned-palette-pid-unpin",
    ]);
  });

  it("switches only the toggled palette to list view", async () => {
    const { pidCard, electricalCard } = await renderWithBothPalettesPinned();

    const viewBtn = screen.getByTestId("pinned-palette-pid-view-btn");
    fireEvent.click(viewBtn);

    expect(pidCard.getAttribute("data-view-mode")).toBe("list");
    expect(viewBtn.getAttribute("aria-pressed")).toBe("true");
    expect(electricalCard.getAttribute("data-view-mode")).toBe("grid");
  });

  it("labels list-view entries with their symbol names", async () => {
    await renderWithBothPalettesPinned();
    fireEvent.click(screen.getByTestId("pinned-palette-pid-view-btn"));

    expect(
      screen.getByTestId("pinned-pid-solenoid_valve").textContent,
    ).toContain("Solenoid valve");
    expect(screen.getByTestId("pinned-pid-needle_valve").textContent).toContain(
      "Needle valve",
    );
  });

  it.each([
    ["valves", "Valves & flow control", "pinned-pid-solenoid_valve"],
    ["safety", "Safety & relief", "pinned-pid-relief_valve"],
    ["equipment", "Equipment & vessels", "pinned-pid-heat_exchanger"],
    ["sensors", "Sensors & instrumentation", "pinned-pid-imu"],
  ])(
    "groups list view under the %s category heading",
    async (category, heading, memberTestId) => {
      await renderWithBothPalettesPinned();
      fireEvent.click(screen.getByTestId("pinned-palette-pid-view-btn"));

      const categoryEl = screen.getByTestId(`pinned-pid-category-${category}`);
      expect(categoryEl.textContent).toContain(heading);
      expect(categoryEl.contains(screen.getByTestId(memberTestId))).toBe(true);
    },
  );

  it("places a symbol selected from list view onto the canvas", async () => {
    await renderWithBothPalettesPinned();
    fireEvent.click(screen.getByTestId("pinned-palette-pid-view-btn"));

    const before = h.app.scene.getNonDeletedElements().length;
    fireEvent.click(screen.getByTestId("pinned-pid-solenoid_valve"));
    expect(h.state.activeTool.type).toBe("pid_symbol");
    mouse.clickAt(360, 260);

    expect(
      h.app.scene.getNonDeletedElements().length - before,
    ).toBeGreaterThanOrEqual(3);
  });

  it("hides the view toggles and falls back to grid mode on narrow viewports", async () => {
    const { pidCard } = await renderWithBothPalettesPinned();
    fireEvent.click(screen.getByTestId("pinned-palette-pid-view-btn"));

    API.setAppState({ width: 800, height: 700 });

    expect(screen.queryByTestId("pinned-palette-pid-view-btn")).toBeNull();
    expect(
      screen.queryByTestId("pinned-palette-electrical-view-btn"),
    ).toBeNull();
    expect(pidCard.getAttribute("data-view-mode")).toBe("grid");
  });

  it("hides the submenu view toggle on narrow viewports while keeping the label toggle", async () => {
    await renderWithBothPalettesPinned();
    API.setAppState({ width: 800, height: 700 });

    await openPidSubmenu();

    expect(await screen.findByTestId("toolbar-pid-label-btn")).toBeTruthy();
    expect(screen.queryByTestId("toolbar-pid-view-btn")).toBeNull();
  });

  it("restores the persisted list preference when returning to a wide viewport", async () => {
    const { pidCard } = await renderWithBothPalettesPinned();
    fireEvent.click(screen.getByTestId("pinned-palette-pid-view-btn"));

    API.setAppState({ width: 800, height: 700 });
    API.setAppState({ width: 1200, height: 800 });

    const restoredViewBtn = await screen.findByTestId(
      "pinned-palette-pid-view-btn",
    );
    expect(pidCard.getAttribute("data-view-mode")).toBe("list");

    fireEvent.click(restoredViewBtn);
    expect(pidCard.getAttribute("data-view-mode")).toBe("grid");
    expect(screen.queryByTestId("pinned-pid-category-valves")).toBeNull();
  });
});
