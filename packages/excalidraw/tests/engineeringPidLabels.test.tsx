import React from "react";
import { act, fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { getCommonBounds, isTextElement } from "@excalidraw/element";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import type { PidSymbolId } from "@excalidraw/engineering";

import {
  ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY,
  ENGINEERING_PINNED_PALETTES_STORAGE_KEY,
  ENGINEERING_PINNED_PALETTE_VIEW_MODES_STORAGE_KEY,
} from "../components/App.engineering";
import { ENGINEERING_TOOLS_SEEN_STORAGE_KEY } from "../components/Engineering/EngineeringToolsDropdown";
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

const renderEditor = async () => {
  await render(<Excalidraw />);
  API.setAppState({ width: 1200, height: 800 });
};

const renderEditorWithPidLabels = async () => {
  await renderEditor();
  act(() => {
    h.app.engineering.setPidLabelsEnabled(true);
  });
};

/** Places a P&ID symbol by click and returns only the elements it added. */
const placePidSymbol = (symbolId: PidSymbolId, x: number, y: number) => {
  const before = h.app.scene.getNonDeletedElements().length;
  act(() => {
    h.app.engineering.selectPidSymbol(symbolId);
  });
  mouse.clickAt(x, y);
  return h.app.scene.getNonDeletedElements().slice(before);
};

const findPidLabel = (elements: readonly ExcalidrawElement[]) =>
  elements.find((el) => el.customData?.engineering?.kind === "pid_label");

const countPidLabels = () =>
  h.app.scene
    .getNonDeletedElements()
    .filter((el) => el.customData?.engineering?.kind === "pid_label").length;

describe("P&ID designator labels", () => {
  beforeEach(() => {
    window.localStorage.removeItem(ENGINEERING_TOOLS_SEEN_STORAGE_KEY);
    window.localStorage.removeItem(ENGINEERING_PINNED_PALETTES_STORAGE_KEY);
    window.localStorage.removeItem(
      ENGINEERING_PINNED_PALETTE_VIEW_MODES_STORAGE_KEY,
    );
    window.localStorage.removeItem(ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY);
  });

  it("omits the designator label toggle from the Electrical symbols submenu", async () => {
    await renderEditor();

    openEngineeringDropdown();
    fireEvent.click(
      await screen.findByTestId("toolbar-electrical-symbols-trigger"),
    );
    await screen.findByTestId("toolbar-electrical-pin-btn");

    expect(screen.queryByTestId("toolbar-electrical-label-btn")).toBeNull();
    expect(screen.queryByTestId("toolbar-pid-label-btn")).toBeNull();
  });

  it("defaults the P&ID designator label toggle to off beside the pin button", async () => {
    await renderEditor();

    await openPidSubmenu();
    const pidLabelBtn = await screen.findByTestId("toolbar-pid-label-btn");
    const pidPinBtn = await screen.findByTestId("toolbar-pid-pin-btn");

    expect(pidLabelBtn.getAttribute("aria-pressed")).toBe("false");
    expect(pidLabelBtn.parentElement).toBe(pidPinBtn.parentElement);
  });

  it("mirrors the enabled designator label toggle onto the pinned P&ID palette", async () => {
    await renderEditor();

    await openPidSubmenu();
    const dropdownLabelBtn = await screen.findByTestId("toolbar-pid-label-btn");
    fireEvent.click(dropdownLabelBtn);
    expect(dropdownLabelBtn.getAttribute("aria-pressed")).toBe("true");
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
  });

  it("omits designator labels from placed P&ID symbols while the toggle is off", async () => {
    await renderEditor();

    expect(h.app.engineering.getPidLabelsEnabled()).toBe(false);
    expect(findPidLabel(placePidSymbol("solenoid_valve", 200, 180))).toBe(
      undefined,
    );
  });

  it("places a centered ISO designator label below the symbol body, grouped with it", async () => {
    await renderEditorWithPidLabels();

    const sv1Els = placePidSymbol("solenoid_valve", 380, 200);
    const sv1Label = findPidLabel(sv1Els);
    expect(sv1Label).toBeTruthy();
    expect(isTextElement(sv1Label ?? null)).toBe(true);
    expect(
      isTextElement(sv1Label ?? null) ? (sv1Label as any).text : null,
    ).toBe("SV-1");
    expect(
      isTextElement(sv1Label ?? null) ? (sv1Label as any).textAlign : null,
    ).toBe("center");

    const sv1SymbolEls = sv1Els.filter(
      (el) =>
        el.id !== sv1Label?.id &&
        el.customData?.engineering?.kind !== "symbol_port",
    );
    const [, , , sv1SymbolMaxY] = getCommonBounds(sv1SymbolEls);
    expect(sv1Label!.y).toBeGreaterThan(sv1SymbolMaxY);

    expect(sv1Label?.groupIds.length).toBe(1);
    expect(sv1Els.map((el) => el.groupIds)).toEqual(
      sv1Els.map(() => sv1Label!.groupIds),
    );
  });

  it("auto-increments the designator for the next symbol of the same type", async () => {
    await renderEditorWithPidLabels();

    placePidSymbol("solenoid_valve", 380, 200);
    const sv2Label = findPidLabel(placePidSymbol("solenoid_valve", 520, 200));

    expect(sv2Label).toBeTruthy();
    expect(
      isTextElement(sv2Label ?? null) ? (sv2Label as any).text : null,
    ).toBe("SV-2");
  });

  it("shows the auto-incremented designator in the click-and-drag preview", async () => {
    await renderEditorWithPidLabels();

    placePidSymbol("solenoid_valve", 380, 200);

    act(() => {
      h.app.engineering.selectPidSymbol("solenoid_valve");
    });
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
  });

  it("splits the sensor bubble with a divider line, code above and tag below", async () => {
    await renderEditorWithPidLabels();

    const pt1Els = placePidSymbol("pressure_sensor", 380, 380);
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
    const pt1Tag = findPidLabel(pt1Els)!;
    expect(isTextElement(pt1Tag) ? pt1Tag.text : null).toBe("01");
    expect(pt1Code.y + pt1Code.height / 2).toBeLessThan(pt1MidY);
    expect(pt1Tag.y + pt1Tag.height / 2).toBeGreaterThan(pt1MidY);
  });

  it("auto-increments the sensor bubble tag for the next sensor", async () => {
    await renderEditorWithPidLabels();

    placePidSymbol("pressure_sensor", 380, 380);
    const pt2Tag = findPidLabel(placePidSymbol("pressure_sensor", 480, 380));

    expect(isTextElement(pt2Tag ?? null) ? (pt2Tag as any).text : null).toBe(
      "02",
    );
  });

  it("leaves electrical symbols unlabelled while P&ID labels are enabled", async () => {
    await renderEditorWithPidLabels();

    const before = h.app.scene.getNonDeletedElements().length;
    act(() => {
      h.app.engineering.selectElectricalSymbol("resistor");
    });
    mouse.clickAt(580, 380);

    expect(
      findPidLabel(h.app.scene.getNonDeletedElements().slice(before)),
    ).toBe(undefined);
  });

  it("stops labelling newly placed symbols once the pinned toggle is switched off", async () => {
    await renderEditorWithPidLabels();

    await openPidSubmenu();
    fireEvent.click(await screen.findByTestId("toolbar-pid-pin-btn"));
    const pinnedLabelBtn = await screen.findByTestId(
      "pinned-palette-pid-label-btn",
    );

    placePidSymbol("solenoid_valve", 380, 200);
    expect(countPidLabels()).toBe(1);

    fireEvent.click(pinnedLabelBtn);
    expect(pinnedLabelBtn.getAttribute("aria-pressed")).toBe("false");
    expect(h.app.engineering.getPidLabelsEnabled()).toBe(false);

    placePidSymbol("ball_valve", 200, 380);
    // the previously placed SV-1 label survives the toggle
    expect(countPidLabels()).toBe(1);
  });

  it("exports P&ID designator labels to standard Excalidraw without baking them", async () => {
    await renderEditorWithPidLabels();

    const sv1Label = findPidLabel(placePidSymbol("solenoid_valve", 380, 200))!;
    const pt1Tag = findPidLabel(placePidSymbol("pressure_sensor", 380, 380))!;

    expect(needsEngineeringExportBaking(sv1Label)).toBe(false);
    expect(needsEngineeringExportBaking(pt1Tag)).toBe(false);

    const exported = bakeEngineeringElementsForStandardExcalidraw(
      h.app.scene.getNonDeletedElements(),
      h.state,
    );
    expect(exported.some((el) => el.id === sv1Label.id)).toBe(true);
    expect(exported.some((el) => el.id === pt1Tag.id)).toBe(true);
  });
});
