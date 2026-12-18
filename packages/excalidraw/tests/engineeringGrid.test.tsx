import React from "react";
import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { DEFAULT_SIDEBAR, ENGINEERING_SIDEBAR_TAB } from "@excalidraw/common";

import {
  actionSetEngineeringGridMode,
  actionToggleCleanCadPreset,
} from "../actions/actionEngineering";
import {
  ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY,
  ENGINEERING_PINNED_PALETTES_STORAGE_KEY,
  ENGINEERING_PINNED_PALETTE_VIEW_MODES_STORAGE_KEY,
} from "../components/App.engineering";
import { ENGINEERING_TOOLS_SEEN_STORAGE_KEY } from "../components/Engineering/EngineeringToolsDropdown";
import { t } from "../i18n";
import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { render } from "./test-utils";

import type { TranslationKeys } from "../i18n";

const { h } = window;

const renderWithEngineeringSidebar = async () => {
  await render(<Excalidraw />);
  API.setAppState({
    width: 1200,
    height: 800,
    openSidebar: {
      name: DEFAULT_SIDEBAR.name,
      tab: ENGINEERING_SIDEBAR_TAB,
    },
  });
  await screen.findByTestId("engineering-grid-none");
};

const gridButtons = () => ({
  sidebarNone: screen.getByTestId("engineering-grid-none"),
  sidebarCartesian: screen.getByTestId("engineering-grid-cartesian"),
  sidebarIsometric: screen.getByTestId("engineering-grid-isometric"),
  sidebarPolar: screen.getByTestId("engineering-grid-polar"),
  statusNone: screen.getByTestId("engineering-status-grid-none"),
  statusCartesian: screen.getByTestId("engineering-status-grid-cartesian"),
  statusIsometric: screen.getByTestId("engineering-status-grid-isometric"),
  statusPolar: screen.getByTestId("engineering-status-grid-polar"),
});

describe("Engineering grid mode & snapping", () => {
  beforeEach(() => {
    window.localStorage.removeItem(ENGINEERING_TOOLS_SEEN_STORAGE_KEY);
    window.localStorage.removeItem(ENGINEERING_PINNED_PALETTES_STORAGE_KEY);
    window.localStorage.removeItem(
      ENGINEERING_PINNED_PALETTE_VIEW_MODES_STORAGE_KEY,
    );
    window.localStorage.removeItem(ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY);
  });

  it("uses valid i18n keys for engineering action labels", () => {
    for (const action of [
      actionToggleCleanCadPreset,
      actionSetEngineeringGridMode,
    ]) {
      expect(typeof action.label).toBe("string");
      const translated = t(action.label as TranslationKeys);
      expect(translated).toBeTruthy();
    }
  });

  it("renders a segmented Grid radiogroup in both the sidebar and the status bar", async () => {
    await renderWithEngineeringSidebar();

    expect(screen.getAllByRole("radiogroup", { name: "Grid" })).toHaveLength(2);

    const buttons = Object.values(gridButtons());
    expect(buttons.map((btn) => btn.getAttribute("role"))).toEqual(
      buttons.map(() => "radio"),
    );
  });

  it("places the status bar Grid control right after the scale button", async () => {
    await renderWithEngineeringSidebar();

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
  });

  it("starts on the Blank grid in both radiogroups", async () => {
    await renderWithEngineeringSidebar();
    const btns = gridButtons();

    expect(h.state.gridModeEnabled).toBe(false);
    expect(btns.sidebarNone.getAttribute("aria-checked")).toBe("true");
    expect(btns.statusNone.getAttribute("aria-checked")).toBe("true");
    expect(btns.sidebarCartesian.getAttribute("aria-checked")).toBe("false");
    expect(btns.statusCartesian.getAttribute("aria-checked")).toBe("false");
  });

  it("mirrors a sidebar grid selection onto the status bar", async () => {
    await renderWithEngineeringSidebar();
    const btns = gridButtons();

    fireEvent.click(btns.sidebarCartesian);

    expect(h.state.gridModeEnabled).toBe(true);
    expect(h.state.engineeringGridMode).toBe("cartesian");
    expect(btns.sidebarCartesian.getAttribute("aria-checked")).toBe("true");
    expect(btns.statusCartesian.getAttribute("aria-checked")).toBe("true");
    expect(btns.statusNone.getAttribute("aria-checked")).toBe("false");
  });

  it.each([
    ["isometric", "statusIsometric", "sidebarIsometric"],
    ["polar", "statusPolar", "sidebarPolar"],
  ] as const)(
    "mirrors the %s status bar grid selection onto the sidebar",
    async (mode, statusKey, sidebarKey) => {
      await renderWithEngineeringSidebar();
      const btns = gridButtons();

      fireEvent.click(btns[statusKey]);

      expect(h.state.gridModeEnabled).toBe(true);
      expect(h.state.engineeringGridMode).toBe(mode);
      expect(btns[statusKey].getAttribute("aria-checked")).toBe("true");
      expect(btns[sidebarKey].getAttribute("aria-checked")).toBe("true");
      expect(btns.statusNone.getAttribute("aria-checked")).toBe("false");
    },
  );

  it("turns the grid off again when Blank is selected from the status bar", async () => {
    await renderWithEngineeringSidebar();
    const btns = gridButtons();

    fireEvent.click(btns.statusPolar);
    fireEvent.click(btns.statusNone);

    expect(h.state.gridModeEnabled).toBe(false);
    expect(btns.statusNone.getAttribute("aria-checked")).toBe("true");
    expect(btns.sidebarNone.getAttribute("aria-checked")).toBe("true");
    expect(btns.statusPolar.getAttribute("aria-checked")).toBe("false");
  });

  describe("grid snapping", () => {
    const snapControls = () => ({
      sidebarCheckbox: screen.getByTestId(
        "engineering-grid-snap-checkbox",
      ) as HTMLInputElement,
      statusMagnetBtn: screen.getByTestId("engineering-status-grid-snap-btn"),
    });

    it("renders the magnet inside the status bar grid control with icons on both affordances", async () => {
      await renderWithEngineeringSidebar();
      const { sidebarCheckbox, statusMagnetBtn } = snapControls();

      expect(
        screen
          .getByTestId("engineering-status-grid-control")
          .contains(statusMagnetBtn),
      ).toBe(true);
      expect(statusMagnetBtn.querySelector("svg")).toBeTruthy();
      expect(
        sidebarCheckbox
          .closest("label")
          ?.querySelector(".engineering-sidebar__checkbox-icon svg"),
      ).toBeTruthy();
    });

    it("keeps snapping off while the Blank grid is selected", async () => {
      await renderWithEngineeringSidebar();
      const { sidebarCheckbox, statusMagnetBtn } = snapControls();

      expect(h.state.gridModeEnabled).toBe(false);
      expect(sidebarCheckbox.checked).toBe(false);
      expect(statusMagnetBtn.getAttribute("aria-pressed")).toBe("false");
      expect(h.app.getEffectiveGridSize()).toBeNull();
    });

    it("turns snapping on by default when a grid is switched on", async () => {
      await renderWithEngineeringSidebar();
      const { sidebarCheckbox, statusMagnetBtn } = snapControls();

      fireEvent.click(screen.getByTestId("engineering-grid-cartesian"));

      expect(h.state.gridModeEnabled).toBe(true);
      expect(sidebarCheckbox.checked).toBe(true);
      expect(statusMagnetBtn.getAttribute("aria-pressed")).toBe("true");
      expect(h.app.getEffectiveGridSize()).toBe(h.state.gridSize);
    });

    it("disables snapping when the sidebar checkbox is unchecked on a visible grid", async () => {
      await renderWithEngineeringSidebar();
      const { sidebarCheckbox, statusMagnetBtn } = snapControls();

      fireEvent.click(screen.getByTestId("engineering-grid-cartesian"));
      fireEvent.click(sidebarCheckbox);

      expect(h.state.gridModeEnabled).toBe(true);
      expect(sidebarCheckbox.checked).toBe(false);
      expect(statusMagnetBtn.getAttribute("aria-pressed")).toBe("false");
      expect(h.app.getEffectiveGridSize()).toBeNull();
    });

    it("preserves an explicit snapping-off override across grid mode changes", async () => {
      await renderWithEngineeringSidebar();
      const { sidebarCheckbox } = snapControls();

      fireEvent.click(screen.getByTestId("engineering-grid-cartesian"));
      fireEvent.click(sidebarCheckbox);
      fireEvent.click(screen.getByTestId("engineering-status-grid-isometric"));

      expect(h.state.gridModeEnabled).toBe(true);
      expect(h.state.engineeringGridMode).toBe("isometric");
      expect(h.app.getEffectiveGridSize()).toBeNull();
    });

    it("clears the snapping-off override when the status bar magnet is clicked", async () => {
      await renderWithEngineeringSidebar();
      const { sidebarCheckbox, statusMagnetBtn } = snapControls();

      fireEvent.click(screen.getByTestId("engineering-grid-cartesian"));
      fireEvent.click(sidebarCheckbox);
      fireEvent.click(statusMagnetBtn);

      expect(sidebarCheckbox.checked).toBe(true);
      expect(statusMagnetBtn.getAttribute("aria-pressed")).toBe("true");
      expect(h.app.getEffectiveGridSize()).toBe(h.state.gridSize);
    });

    it("turns snapping off again when returning to the Blank grid", async () => {
      await renderWithEngineeringSidebar();
      const { sidebarCheckbox } = snapControls();

      fireEvent.click(screen.getByTestId("engineering-grid-cartesian"));
      fireEvent.click(screen.getByTestId("engineering-grid-none"));

      expect(h.state.gridModeEnabled).toBe(false);
      expect(sidebarCheckbox.checked).toBe(false);
      expect(h.app.getEffectiveGridSize()).toBeNull();
    });

    it("lets the magnet force snapping on while the Blank grid is selected", async () => {
      await renderWithEngineeringSidebar();
      const { sidebarCheckbox, statusMagnetBtn } = snapControls();

      fireEvent.click(statusMagnetBtn);

      expect(h.state.gridModeEnabled).toBe(false);
      expect(sidebarCheckbox.checked).toBe(true);
      expect(statusMagnetBtn.getAttribute("aria-pressed")).toBe("true");
      expect(h.app.getEffectiveGridSize()).toBe(h.state.gridSize);
    });
  });
});
