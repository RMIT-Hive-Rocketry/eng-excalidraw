import React from "react";
import { describe, expect, it } from "vitest";

import { MIME_TYPES, randomId } from "@excalidraw/common";
import {
  getCommonBounds,
  getNonDeletedElements,
  newElementWith,
  newImageElement,
  newLinearElement,
} from "@excalidraw/element";
import { pointFrom, type LocalPoint } from "@excalidraw/math";

import { DEFAULT_DRAWING_SCALE } from "@excalidraw/engineering";

import type { FileId, ExcalidrawElement } from "@excalidraw/element/types";

import { getDefaultAppState } from "../appState";
import { loadFromBlob } from "../data/blob";
import {
  INCOMPATIBLE_ENGINEERING_KINDS,
  STANDARD_EXCALIDRAW_ARROWHEADS,
  STANDARD_EXCALIDRAW_ELEMENT_TYPES,
  STANDARD_EXCALIDRAW_STROKE_STYLES,
  bakeEngineeringElementsForStandardExcalidraw,
} from "../data/engineeringCompat";
import { serializeAsJSON } from "../data/json";
import { isValidExcalidrawData } from "../data/validate";
import { Excalidraw } from "../index";
import { exportScene } from "../scene/export";

import { API } from "./helpers/api";
import { render } from "./test-utils";

import type { BinaryFiles } from "../types";

const { h } = window;

describe("Regular Excalidraw import compatibility", () => {
  it("exports all eng-excalidraw features as regular Excalidraw primitives and imports cleanly back without engineering metadata", async () => {
    await render(<Excalidraw />);

    API.setAppState({
      width: 1200,
      height: 800,
      viewBackgroundColor: "#ffffff",
      engineeringScale: {
        pixelsPerUnit: 2,
        unit: "mm",
        precision: 1,
        showScaleBar: true,
      },
      engineeringGridMode: "isometric",
      gridModeEnabled: true,
    });

    // Place native grouped schematic symbols through app.engineering (click + Falstad drag)
    h.app.engineering.insertElectricalSymbol("resistor", [160, 120]);
    h.app.engineering.setElectricalStandard("iec");
    h.app.engineering.insertDraggedElectricalSymbol(
      "resistor",
      [160, 260],
      [160, 420],
    );
    h.app.engineering.setElectricalStandard("ansi");
    h.app.engineering.insertPidSymbol("ball_valve", [320, 120]);
    h.app.engineering.insertDraggedPidSymbol(
      "solenoid_valve",
      [260, 120],
      [460, 120],
    );

    const centerRect = API.createElement({
      type: "rectangle",
      x: 40,
      y: 200,
      width: 120,
      height: 60,
      strokeStyle: "center",
    });

    const phantomEllipse = API.createElement({
      type: "ellipse",
      x: 200,
      y: 200,
      width: 90,
      height: 60,
      strokeStyle: "phantom",
    });

    const standaloneArchTickArrow = API.createElement({
      type: "arrow",
      x: 340,
      y: 220,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(110, 0)],
      startArrowhead: "arch_tick",
      endArrowhead: "arch_tick",
    });

    const linearDim = newElementWith(
      API.createElement({
        type: "arrow",
        x: 60,
        y: 340,
        points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(200, 0)],
        startArrowhead: "arch_tick",
        endArrowhead: "arch_tick",
      }),
      {
        customData: {
          engineering: {
            kind: "dimension_linear",
            offset: 32,
            extGap: 6,
            extOvershoot: 6,
            tolerance: "±0.2",
          },
        },
      },
    );

    const angularDim = newElementWith(
      API.createElement({
        type: "line",
        x: 340,
        y: 340,
        points: [
          pointFrom<LocalPoint>(80, 0),
          pointFrom<LocalPoint>(0, 0),
          pointFrom<LocalPoint>(0, 80),
        ],
      }),
      {
        customData: {
          engineering: {
            kind: "dimension_angular",
            arcRadius: 40,
          },
        },
      },
    );

    const diameterDim = newElementWith(
      API.createElement({
        type: "arrow",
        x: 520,
        y: 360,
        points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(50, 0)],
        startArrowhead: "arrow",
        endArrowhead: "arrow",
      }),
      {
        customData: {
          engineering: {
            kind: "dimension_radial",
            mode: "diameter",
          },
        },
      },
    );

    const radiusDim = newElementWith(
      API.createElement({
        type: "arrow",
        x: 680,
        y: 360,
        points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(50, 0)],
        startArrowhead: null,
        endArrowhead: "arrow",
      }),
      {
        customData: {
          engineering: {
            kind: "dimension_radial",
            mode: "radius",
          },
        },
      },
    );

    // Callout leader arrow + grouped text note
    const leaderGroupId = randomId();
    const leaderArrow = newLinearElement({
      type: "line",
      x: 60,
      y: 480,
      points: [
        pointFrom<LocalPoint>(0, 0),
        pointFrom<LocalPoint>(40, -40),
        pointFrom<LocalPoint>(110, -40),
      ],
      groupIds: [leaderGroupId],
      customData: {
        engineering: {
          kind: "leader",
          landingLength: 70,
          tipStyle: "arrow",
        },
      },
    });
    const leaderNote = API.createElement({
      type: "text",
      x: 105,
      y: 416,
      text: "Flange bolt M6",
      groupIds: [leaderGroupId],
    });

    // Numbered balloon (ellipse + bound text)
    const balloonTextId = randomId();
    const balloonEllipse = newElementWith(
      API.createElement({
        type: "ellipse",
        x: 260,
        y: 450,
        width: 40,
        height: 40,
        boundElements: [{ type: "text", id: balloonTextId }],
      }),
      {
        customData: {
          engineering: {
            kind: "balloon",
            number: 1,
            prefix: "B-",
            style: "numeric",
          },
        },
      },
    );
    const balloonText = API.createElement({
      type: "text",
      id: balloonTextId,
      x: 268,
      y: 460,
      text: "B-1",
      containerId: balloonEllipse.id,
    });

    // Engineering Unicode symbol text
    const unicodeText = API.createElement({
      type: "text",
      x: 340,
      y: 460,
      text: "R = 10 kΩ, Ø12 ±0.1",
    });

    // Pure-SVG LaTeX math image element + binary SVG file
    const latexFileId = randomId() as FileId;
    const latexSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="24"><text x="4" y="18">E = mc^2</text></svg>';
    const latexDataUrl = `data:image/svg+xml;base64,${Buffer.from(
      latexSvg,
      "utf8",
    ).toString("base64")}`;
    const latexImage = newImageElement({
      type: "image",
      x: 540,
      y: 450,
      width: 80,
      height: 24,
      fileId: latexFileId,
      status: "saved",
      customData: {
        engineering: {
          kind: "latex",
          latex: "E = mc^2",
          color: "#1e1e1e",
          fontSize: 18,
          displayMode: false,
        },
      },
    });
    const files: BinaryFiles = {
      [latexFileId]: {
        id: latexFileId,
        mimeType: MIME_TYPES.svg,
        dataURL: latexDataUrl as any,
        created: Date.now(),
      },
    };

    // Deleted element with incompatible stroke & arrowhead should normalize without resurrecting
    const deletedCompatCheck = {
      ...API.createElement({
        type: "arrow",
        x: 0,
        y: 0,
        points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(20, 0)],
        strokeStyle: "center",
        startArrowhead: "arch_tick",
        endArrowhead: "arch_tick",
      }),
      isDeleted: true,
    } as ExcalidrawElement;

    const existingElements = h.app.scene.getNonDeletedElements();
    API.setElements([
      ...existingElements,
      centerRect,
      phantomEllipse,
      standaloneArchTickArrow,
      linearDim,
      angularDim,
      diameterDim,
      radiusDim,
      leaderArrow,
      leaderNote,
      balloonEllipse,
      balloonText,
      unicodeText,
      latexImage,
      deletedCompatCheck,
    ]);

    const json = serializeAsJSON(
      h.app.scene.getElementsIncludingDeleted(),
      h.state,
      files,
      "local",
    );
    const parsed = JSON.parse(json);

    expect(isValidExcalidrawData(parsed)).toBe(true);
    expect(parsed.files[latexFileId]).toBeTruthy();

    // Every exported element must conform strictly to regular upstream Excalidraw schemas
    const exportedElements: ExcalidrawElement[] = parsed.elements;
    expect(exportedElements.length).toBeGreaterThan(15);

    for (let i = 0; i < exportedElements.length; i++) {
      const el = exportedElements[i];
      expect(STANDARD_EXCALIDRAW_ELEMENT_TYPES.has(el.type)).toBe(true);
      expect(STANDARD_EXCALIDRAW_STROKE_STYLES.has(el.strokeStyle)).toBe(true);
      expect(el.index).toBeTruthy();
      if (i > 0) {
        expect(exportedElements[i - 1].index! < el.index!).toBe(true);
      }

      if (el.type === "arrow") {
        if (el.startArrowhead !== null) {
          expect(STANDARD_EXCALIDRAW_ARROWHEADS.has(el.startArrowhead)).toBe(
            true,
          );
        }
        if (el.endArrowhead !== null) {
          expect(STANDARD_EXCALIDRAW_ARROWHEADS.has(el.endArrowhead)).toBe(
            true,
          );
        }
      }

      const engKind = el.customData?.engineering?.kind;
      if (engKind) {
        expect(INCOMPATIBLE_ENGINEERING_KINDS.has(engKind)).toBe(false);
      }
    }

    // Deleted element stayed deleted and had strokeStyle/arrowheads normalized
    const exportedDeleted = exportedElements.find(
      (el) => el.id === deletedCompatCheck.id,
    );
    expect(exportedDeleted?.isDeleted).toBe(true);
    expect(exportedDeleted?.strokeStyle).toBe("dashed");

    // Standalone arch_tick arrow became a grouped standard arrow + 2 tick lines
    const exportedStandaloneArrow = exportedElements.find(
      (el) => el.id === standaloneArchTickArrow.id,
    );
    expect(exportedStandaloneArrow).toBeTruthy();
    expect((exportedStandaloneArrow as any).startArrowhead).toBeNull();
    expect((exportedStandaloneArrow as any).endArrowhead).toBeNull();
    const standaloneTickGroupId = exportedStandaloneArrow!.groupIds[0];
    const standaloneGroup = exportedElements.filter((el) =>
      el.groupIds.includes(standaloneTickGroupId),
    );
    expect(
      standaloneGroup.filter((el) => el.type === "line").length,
    ).toBeGreaterThanOrEqual(2);

    // Strip all eng-excalidraw appState properties to simulate regular Excalidraw import
    const strippedAppState = Object.fromEntries(
      Object.entries(parsed.appState).filter(
        ([key]) => !key.startsWith("engineering"),
      ),
    );
    const regularExcalidrawBlob = new File(
      [JSON.stringify({ ...parsed, appState: strippedAppState }, null, 2)],
      "exported-from-eng.excalidraw",
      { type: MIME_TYPES.excalidraw },
    );

    const imported = await loadFromBlob(regularExcalidrawBlob, null, null);
    expect(imported.files[latexFileId]?.mimeType).toBe(MIME_TYPES.svg);

    const importedNonDeleted = getNonDeletedElements(imported.elements);
    const importedTexts = importedNonDeleted
      .filter((el) => el.type === "text")
      .map((el: any) => el.text);

    expect(importedTexts).toContain("100.0 ±0.2 mm");
    expect(importedTexts).toContain("90.0°");
    expect(importedTexts).toContain("Ø 50.0 mm");
    expect(importedTexts).toContain("R 25.0 mm");
    expect(importedTexts).toContain("Flange bolt M6");
    expect(importedTexts).toContain("B-1");
    expect(importedTexts).toContain("R = 10 kΩ, Ø12 ±0.1");

    // Verify angular dimension baked a multi-point arc line (> 10 vertices) + 2 rays + pill + text
    const angularLabelEl = importedNonDeleted.find(
      (el: any) => el.type === "text" && el.text === "90.0°",
    )!;
    const angularGroup = importedNonDeleted.filter((el) =>
      el.groupIds.includes(angularLabelEl.groupIds[0]),
    );
    expect(
      angularGroup.some(
        (el) => el.type === "line" && (el as any).points.length > 10,
      ),
    ).toBe(true);

    // Verify linear dimension group contains witness lines, arrow, arch ticks, pill, and text
    const linearLabelEl = importedNonDeleted.find(
      (el: any) => el.type === "text" && el.text === "100.0 ±0.2 mm",
    )!;
    const linearGroup = importedNonDeleted.filter((el) =>
      el.groupIds.includes(linearLabelEl.groupIds[0]),
    );
    expect(linearGroup.some((el) => el.type === "arrow")).toBe(true);
    expect(
      linearGroup.filter((el) => el.type === "line").length,
    ).toBeGreaterThanOrEqual(4);
    expect(linearGroup.some((el) => el.type === "rectangle")).toBe(true);

    // Center/phantom stroke shapes normalized to standard dashed lines
    const importedCenterRect = importedNonDeleted.find(
      (el) => el.id === centerRect.id,
    );
    const importedPhantomEllipse = importedNonDeleted.find(
      (el) => el.id === phantomEllipse.id,
    );
    expect(importedCenterRect?.strokeStyle).toBe("dashed");
    expect(importedPhantomEllipse?.strokeStyle).toBe("dashed");

    // Preserved overall scene bounds cleanly
    const [bx1, by1, bx2, by2] = getCommonBounds(importedNonDeleted);
    expect(bx2 - bx1).toBeGreaterThan(600);
    expect(by2 - by1).toBeGreaterThan(350);

    // Render imported scene with UNCALIBRATED default appState (as regular Excalidraw would)
    const defaultAppState = {
      ...getDefaultAppState(),
      width: 1200,
      height: 800,
      engineeringScale: { ...DEFAULT_DRAWING_SCALE },
    };
    const svg = await exportScene({
      type: "svg",
      data: {
        elements: importedNonDeleted,
        appState: defaultAppState as any,
        files: imported.files,
      },
    });
    const svgText = new XMLSerializer().serializeToString(svg);
    expect(svgText).toContain("100.0 ±0.2 mm");
    expect(svgText).toContain("90.0°");
    expect(svgText).toContain("Ø 50.0 mm");
    expect(svgText).toContain("R 25.0 mm");
    expect(svgText).toContain("B-1");
    expect(svgText).toContain("Flange bolt M6");
    expect(svgText).toContain("R = 10 kΩ, Ø12 ±0.1");
  });

  it("leaves plain standard Excalidraw scenes and database serialization untouched", async () => {
    await render(<Excalidraw />);

    const plainRect = API.createElement({
      type: "rectangle",
      x: 10,
      y: 10,
      width: 80,
      height: 50,
    });
    const plainArrow = API.createElement({
      type: "arrow",
      x: 120,
      y: 20,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(60, 0)],
      startArrowhead: null,
      endArrowhead: "arrow",
    });
    const plainScene = [plainRect, plainArrow];
    expect(bakeEngineeringElementsForStandardExcalidraw(plainScene)).toBe(
      plainScene,
    );

    const centerDim = newElementWith(
      API.createElement({
        type: "arrow",
        x: 0,
        y: 0,
        points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(100, 0)],
        strokeStyle: "center",
        startArrowhead: "arch_tick",
        endArrowhead: "arch_tick",
      }),
      {
        customData: {
          engineering: {
            kind: "dimension_linear",
            offset: 24,
            extGap: 6,
            extOvershoot: 6,
          },
        },
      },
    );
    const dbSerialized = JSON.parse(
      serializeAsJSON([centerDim], h.state, {}, "database"),
    );
    expect(dbSerialized.elements).toHaveLength(1);
    expect(dbSerialized.elements[0].customData.engineering.kind).toBe(
      "dimension_linear",
    );
    expect(dbSerialized.elements[0].strokeStyle).toBe("center");
  });
});
