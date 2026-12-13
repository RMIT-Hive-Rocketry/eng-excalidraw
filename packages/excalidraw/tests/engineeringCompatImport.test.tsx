import React from "react";
import { describe, expect, it } from "vitest";

import { MIME_TYPES, randomId } from "@excalidraw/common";
import {
  getCommonBounds,
  getNonDeletedElements,
  newArrowElement,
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
import { restoreElements } from "../data/restore";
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

    // engineeringSource is stored once per baked element (7 non-deleted baked elements),
    // never duplicated across every primitive in a baked group
    expect(
      exportedElements.filter((el) => el.customData?.engineeringSource).length,
    ).toBe(7);

    // Strip eng-excalidraw appState properties and customData.engineeringSource
    // to simulate regular upstream Excalidraw (which ignores customData.engineeringSource)
    const strippedAppState = Object.fromEntries(
      Object.entries(parsed.appState).filter(
        ([key]) => !key.startsWith("engineering"),
      ),
    );
    const strippedElements = parsed.elements.map((el: ExcalidrawElement) => {
      if (!el.customData || !("engineeringSource" in el.customData)) {
        return el;
      }
      const { engineeringSource: _removed, ...restCustomData } = el.customData;
      return {
        ...el,
        customData:
          Object.keys(restCustomData).length > 0 ? restCustomData : undefined,
      };
    });
    const regularExcalidrawBlob = new File(
      [
        JSON.stringify(
          {
            ...parsed,
            elements: strippedElements,
            appState: strippedAppState,
          },
          null,
          2,
        ),
      ],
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

  it("losslessly unbakes customData.engineeringSource back into live editable elements on eng-excalidraw load", async () => {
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
      engineeringGridMode: "polar",
      gridModeEnabled: true,
    });

    h.app.engineering.insertElectricalSymbol("resistor", [140, 120]);
    h.app.engineering.insertPidSymbol("ball_valve", [300, 120]);

    const userGroupId = randomId();
    const centerRect = API.createElement({
      type: "rectangle",
      x: 40,
      y: 200,
      width: 120,
      height: 60,
      strokeStyle: "center",
      groupIds: [userGroupId],
    });
    const phantomEllipse = API.createElement({
      type: "ellipse",
      x: 200,
      y: 200,
      width: 90,
      height: 60,
      strokeStyle: "phantom",
    });
    const archArrow = API.createElement({
      type: "arrow",
      x: 340,
      y: 220,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(110, 0)],
      startArrowhead: "arch_tick",
      endArrowhead: "arch_tick",
      strokeStyle: "center",
    });
    const linearDim = newElementWith(
      API.createElement({
        type: "arrow",
        x: 60,
        y: 340,
        points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(200, 0)],
        startArrowhead: "arch_tick",
        endArrowhead: "arch_tick",
        groupIds: [userGroupId],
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
    const radialDim = newElementWith(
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
    const balloonEllipse = newElementWith(
      API.createElement({
        type: "ellipse",
        x: 260,
        y: 460,
        width: 40,
        height: 40,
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

    const boundRectId = randomId();
    const boundDimId = randomId();
    const boundRect = API.createElement({
      type: "rectangle",
      id: boundRectId,
      x: 420,
      y: 440,
      width: 140,
      height: 80,
      boundElements: [{ id: boundDimId, type: "arrow" }],
    });
    const boundDim = newElementWith(
      API.createElement({
        type: "arrow",
        id: boundDimId,
        x: 420,
        y: 440,
        points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(140, 0)],
        startArrowhead: "arch_tick",
        endArrowhead: "arch_tick",
        startBinding: {
          elementId: boundRectId,
          fixedPoint: [0, 0],
          mode: "inside",
        },
        endBinding: {
          elementId: boundRectId,
          fixedPoint: [1, 0],
          mode: "inside",
        },
      }),
      {
        customData: {
          engineering: {
            kind: "dimension_linear",
            offset: -32,
            extGap: 6,
            extOvershoot: 6,
          },
        },
      },
    );

    const originalElements = [
      ...h.app.scene.getNonDeletedElements(),
      centerRect,
      phantomEllipse,
      archArrow,
      linearDim,
      angularDim,
      radialDim,
      balloonEllipse,
      boundRect,
      boundDim,
    ];
    API.setElements(originalElements);

    const json = serializeAsJSON(
      h.app.scene.getElementsIncludingDeleted(),
      h.state,
      {},
      "local",
    );
    const nativeBlob = new File([json], "native-eng.excalidraw", {
      type: MIME_TYPES.excalidraw,
    });

    const restored = await loadFromBlob(nativeBlob, null, null);
    const restoredNonDeleted = getNonDeletedElements(restored.elements);

    // Exact element count restored: no leftover baked witness/arc/tick/pill primitives
    expect(restoredNonDeleted).toHaveLength(originalElements.length);

    // No restored live element keeps engineeringSource metadata
    for (const el of restoredNonDeleted) {
      expect(el.customData?.engineeringSource).toBeUndefined();
    }

    const restoredLinear = restoredNonDeleted.find(
      (el) => el.id === linearDim.id,
    ) as any;
    expect(restoredLinear).toBeTruthy();
    expect(restoredLinear.customData?.engineering).toEqual(
      linearDim.customData?.engineering,
    );
    expect(restoredLinear.startArrowhead).toBe("arch_tick");
    expect(restoredLinear.endArrowhead).toBe("arch_tick");
    expect(restoredLinear.groupIds).toEqual([userGroupId]);

    const restoredAngular = restoredNonDeleted.find(
      (el) => el.id === angularDim.id,
    ) as any;
    expect(restoredAngular?.customData?.engineering).toEqual(
      angularDim.customData?.engineering,
    );
    expect(restoredAngular?.points).toHaveLength(3);

    const restoredRadial = restoredNonDeleted.find(
      (el) => el.id === radialDim.id,
    ) as any;
    expect(restoredRadial?.customData?.engineering).toEqual(
      radialDim.customData?.engineering,
    );

    const restoredArchArrow = restoredNonDeleted.find(
      (el) => el.id === archArrow.id,
    ) as any;
    expect(restoredArchArrow?.startArrowhead).toBe("arch_tick");
    expect(restoredArchArrow?.endArrowhead).toBe("arch_tick");
    expect(restoredArchArrow?.strokeStyle).toBe("center");
    expect(restoredArchArrow?.groupIds).toEqual([]);

    const restoredCenter = restoredNonDeleted.find(
      (el) => el.id === centerRect.id,
    );
    expect(restoredCenter?.strokeStyle).toBe("center");
    expect(restoredCenter?.groupIds).toEqual([userGroupId]);

    const restoredPhantom = restoredNonDeleted.find(
      (el) => el.id === phantomEllipse.id,
    );
    expect(restoredPhantom?.strokeStyle).toBe("phantom");

    const restoredBoundRect = restoredNonDeleted.find(
      (el) => el.id === boundRectId,
    );
    const restoredBoundDim = restoredNonDeleted.find(
      (el) => el.id === boundDimId,
    ) as any;
    expect(restoredBoundDim?.startBinding).toEqual({
      elementId: boundRectId,
      fixedPoint: [0, 0],
      mode: "inside",
    });
    expect(restoredBoundDim?.endBinding).toEqual({
      elementId: boundRectId,
      fixedPoint: [1, 0],
      mode: "inside",
    });
    expect(restoredBoundRect?.boundElements).toContainEqual({
      id: boundDimId,
      type: "arrow",
    });

    // Also verify the serialized blob with engineeringSource stripped imports cleanly as regular Excalidraw
    const serializedParsed = JSON.parse(json);
    const strippedRegular = {
      ...serializedParsed,
      appState: Object.fromEntries(
        Object.entries(serializedParsed.appState).filter(
          ([key]) => !key.startsWith("engineering"),
        ),
      ),
      elements: serializedParsed.elements.map((el: ExcalidrawElement) => {
        if (!el.customData || !("engineeringSource" in el.customData)) {
          return el;
        }
        const { engineeringSource: _removed, ...restCustom } = el.customData;
        return {
          ...el,
          customData:
            Object.keys(restCustom).length > 0 ? restCustom : undefined,
        };
      }),
    };
    const regularImported = await loadFromBlob(
      new File([JSON.stringify(strippedRegular)], "regular.excalidraw", {
        type: MIME_TYPES.excalidraw,
      }),
      null,
      null,
    );
    expect(
      getNonDeletedElements(regularImported.elements).length,
    ).toBeGreaterThan(originalElements.length);

    expect(restored.appState.engineeringScale).toEqual({
      pixelsPerUnit: 2,
      unit: "mm",
      precision: 1,
      showScaleBar: true,
    });
    expect(restored.appState.engineeringGridMode).toBe("polar");

    // Edge cases via restoreElements:
    // 1. Deleted baked group stays deleted instead of resurrecting
    const parsedExport = JSON.parse(json);
    const linearCarrier = parsedExport.elements.find(
      (el: ExcalidrawElement) =>
        el.customData?.engineeringSource?.element?.id === linearDim.id,
    );
    const linearBakedGid =
      linearCarrier.customData.engineeringSource.bakedGroupId;
    const withDeletedGroup = parsedExport.elements.map(
      (el: ExcalidrawElement) =>
        el.groupIds.includes(linearBakedGid) ? { ...el, isDeleted: true } : el,
    );
    const unbakedDeleted = restoreElements(withDeletedGroup, null);
    const deletedLinearResult = unbakedDeleted.find(
      (el) => el.id === linearDim.id,
    );
    expect(deletedLinearResult?.isDeleted).toBe(true);

    // 2. Ungrouped/mismatched baked primitives (where bakedGroupId was removed) stay
    // as standard primitives and get stale engineeringSource stripped
    const withBrokenGroup = parsedExport.elements.map((el: ExcalidrawElement) =>
      el.groupIds.includes(linearBakedGid)
        ? { ...el, groupIds: [userGroupId] }
        : el,
    );
    const unbakedBroken = restoreElements(withBrokenGroup, null);
    expect(unbakedBroken.some((el) => el.id === linearDim.id)).toBe(false);
    expect(
      unbakedBroken.every(
        (el) => el.customData?.engineeringSource === undefined,
      ),
    ).toBe(true);
  });

  it("keeps exported file size compact and stable across repeated save/load round-trips", async () => {
    await render(<Excalidraw />);

    const elements: ExcalidrawElement[] = [];

    for (let i = 0; i < 10; i++) {
      elements.push(
        newElementWith(
          API.createElement({
            type: "arrow",
            x: 50,
            y: 60 + i * 80,
            points: [
              pointFrom<LocalPoint>(0, 0),
              pointFrom<LocalPoint>(160, 0),
            ],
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
        ),
      );
    }
    for (let i = 0; i < 5; i++) {
      elements.push(
        newElementWith(
          API.createElement({
            type: "line",
            x: 280,
            y: 60 + i * 100,
            points: [
              pointFrom<LocalPoint>(60, 0),
              pointFrom<LocalPoint>(0, 0),
              pointFrom<LocalPoint>(0, 60),
            ],
          }),
          {
            customData: {
              engineering: {
                kind: "dimension_angular",
                arcRadius: 32,
              },
            },
          },
        ),
      );
    }
    for (let i = 0; i < 5; i++) {
      elements.push(
        newElementWith(
          API.createElement({
            type: "arrow",
            x: 440,
            y: 60 + i * 80,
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
        ),
      );
    }
    for (let i = 0; i < 10; i++) {
      elements.push(
        API.createElement({
          type: i % 2 === 0 ? "rectangle" : "ellipse",
          x: 560,
          y: 60 + i * 70,
          width: 80,
          height: 45,
          strokeStyle: i % 2 === 0 ? "center" : "phantom",
        }),
      );
    }
    for (let i = 0; i < 5; i++) {
      elements.push(
        API.createElement({
          type: "arrow",
          x: 700,
          y: 60 + i * 70,
          points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(90, 0)],
          startArrowhead: "arch_tick",
          endArrowhead: "arch_tick",
        }),
      );
    }
    for (let i = 0; i < 10; i++) {
      elements.push(
        API.createElement({
          type: "rectangle",
          x: 840,
          y: 60 + i * 70,
          width: 70,
          height: 40,
        }),
      );
    }

    API.setElements(elements);

    const json1 = serializeAsJSON(
      h.app.scene.getElementsIncludingDeleted(),
      h.state,
      {},
      "local",
    );
    const parsed1 = JSON.parse(json1);

    // Exactly 35 baked elements -> 35 engineeringSource entries (10+5+5+10+5), 0 for plain rects
    const carriers = parsed1.elements.filter(
      (el: ExcalidrawElement) => el.customData?.engineeringSource !== undefined,
    );
    expect(carriers).toHaveLength(35);

    // Compute baseline size with engineeringSource stripped
    const stripped1 = JSON.stringify(
      {
        ...parsed1,
        elements: parsed1.elements.map((el: ExcalidrawElement) => {
          if (!el.customData || !("engineeringSource" in el.customData)) {
            return el;
          }
          const { engineeringSource: _removed, ...rest } = el.customData;
          return Object.keys(rest).length > 0
            ? { ...el, customData: rest }
            : (({ customData: _c, ...elementRest }) => elementRest)(el);
        }),
      },
      null,
      2,
    );
    expect(json1.length).toBeLessThan(300_000);
    expect(json1.length / stripped1.length).toBeLessThan(1.6);

    // Round-trip 1 -> 2 -> 3
    const loaded1 = await loadFromBlob(
      new File([json1], "size-test-1.excalidraw", {
        type: MIME_TYPES.excalidraw,
      }),
      null,
      null,
    );
    expect(loaded1.elements).toHaveLength(elements.length);
    expect(
      loaded1.elements.every(
        (el) => el.customData?.engineeringSource === undefined,
      ),
    ).toBe(true);

    const json2 = serializeAsJSON(
      loaded1.elements,
      loaded1.appState,
      loaded1.files,
      "local",
    );
    const parsed2 = JSON.parse(json2);
    for (const el of parsed2.elements) {
      if (el.customData?.engineeringSource) {
        expect(
          el.customData.engineeringSource.element.customData?.engineeringSource,
        ).toBeUndefined();
      }
    }

    const loaded2 = await loadFromBlob(
      new File([json2], "size-test-2.excalidraw", {
        type: MIME_TYPES.excalidraw,
      }),
      null,
      null,
    );
    const json3 = serializeAsJSON(
      loaded2.elements,
      loaded2.appState,
      loaded2.files,
      "local",
    );

    expect(Math.abs(json2.length - json1.length)).toBeLessThan(256);
    expect(Math.abs(json3.length - json1.length)).toBeLessThan(256);
  });

  it("bakes reflex (useLargerAngle) angular dimensions cleanly and unbakes useLargerAngle", async () => {
    const reflexAng = newElementWith(
      API.createElement({
        type: "line",
        x: 400,
        y: 200,
        points: [
          pointFrom<LocalPoint>(0, 0),
          pointFrom<LocalPoint>(-80, 0),
          pointFrom<LocalPoint>(-80, 80),
        ],
      }),
      {
        customData: {
          engineering: {
            kind: "dimension_angular",
            arcRadius: 40,
            useLargerAngle: true,
          },
        },
      },
    );

    const baked = bakeEngineeringElementsForStandardExcalidraw([reflexAng], {
      engineeringScale: DEFAULT_DRAWING_SCALE,
    });
    const bakedLabels = baked
      .filter((el) => el.type === "text")
      .map((el: any) => el.text);
    expect(bakedLabels).toContain("270.0°");

    const json = serializeAsJSON(
      [reflexAng],
      {
        engineeringScale: DEFAULT_DRAWING_SCALE,
        engineeringGridType: "cartesian",
      } as any,
      {},
      "local",
    );
    const loaded = await loadFromBlob(
      new File([json], "reflex-angle.excalidraw", {
        type: MIME_TYPES.excalidraw,
      }),
      null,
      null,
    );
    expect(loaded.elements).toHaveLength(1);
    expect(
      (loaded.elements[0].customData?.engineering as any)?.useLargerAngle,
    ).toBe(true);
  });

  it("bakes rendered wire junction dots as ellipses for regular Excalidraw and strips them on reload", async () => {
    const wireBus = newElementWith(
      newArrowElement({
        type: "arrow",
        x: 100,
        y: 200,
        points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(200, 0)],
        elbowed: true,
        startArrowhead: null,
        endArrowhead: null,
      }),
      { customData: { engineering: { kind: "wire" } } },
    );
    const wireBranch = newElementWith(
      newArrowElement({
        type: "arrow",
        x: 200,
        y: 200,
        points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(0, 80)],
        elbowed: true,
        startArrowhead: null,
        endArrowhead: null,
      }),
      { customData: { engineering: { kind: "wire" } } },
    );

    const baked = bakeEngineeringElementsForStandardExcalidraw([
      wireBus,
      wireBranch,
    ]);
    expect(baked).toHaveLength(3);
    const bakedDot = baked[2];
    expect(bakedDot.type).toBe("ellipse");
    expect(bakedDot.backgroundColor).toBe(wireBus.strokeColor);
    expect(bakedDot.fillStyle).toBe("solid");
    expect(bakedDot.customData?.engineeringBakedOnly).toBe(true);

    // Saving & reloading in eng-excalidraw strips the baked-only ellipse cleanly
    const json = serializeAsJSON(
      [wireBus, wireBranch],
      { engineeringScale: DEFAULT_DRAWING_SCALE } as any,
      {},
      "local",
    );
    const parsed = JSON.parse(json);
    expect(parsed.elements).toHaveLength(3);

    const loaded = await loadFromBlob(
      new File([json], "wire-junction.excalidraw", {
        type: MIME_TYPES.excalidraw,
      }),
      null,
      null,
    );
    expect(loaded.elements).toHaveLength(2);
    expect(
      loaded.elements.every((el) => !el.customData?.engineeringBakedOnly),
    ).toBe(true);
    expect(
      loaded.elements.every(
        (el) => el.customData?.engineering?.kind === "wire",
      ),
    ).toBe(true);
  });

  it("exports sharp elbow wires and elbow arrows as standard elbowed arrows and preserves sharpElbow on round-trip", async () => {
    const sharpWire = {
      ...API.createElement({
        type: "arrow",
        id: "compat-sharp-wire",
        x: 50,
        y: 50,
        points: [
          [0, 0],
          [80, 0],
          [80, 60],
        ] as any,
        elbowed: true,
        roundness: null,
      }),
      customData: { engineering: { kind: "wire", sharpElbow: true } },
    };
    const sharpArrow = {
      ...API.createElement({
        type: "arrow",
        id: "compat-sharp-arrow",
        x: 200,
        y: 50,
        points: [
          [0, 0],
          [80, 0],
          [80, 60],
        ] as any,
        elbowed: true,
        roundness: null,
      }),
      customData: { engineering: { kind: "elbow_style", sharpElbow: true } },
    };

    const json = serializeAsJSON(
      [sharpWire, sharpArrow],
      { engineeringScale: DEFAULT_DRAWING_SCALE } as any,
      {},
      "local",
    );
    const parsed = JSON.parse(json);
    expect(parsed.elements).toHaveLength(2);
    for (const exportedEl of parsed.elements) {
      expect(exportedEl.type).toBe("arrow");
      expect(exportedEl.elbowed).toBe(true);
      expect(exportedEl.roundness).toBeNull();
    }

    const loaded = await loadFromBlob(
      new File([json], "sharp-elbow.excalidraw", {
        type: MIME_TYPES.excalidraw,
      }),
      null,
      null,
    );
    expect(loaded.elements).toHaveLength(2);
    const loadedWire = loaded.elements.find(
      (el) => el.id === "compat-sharp-wire",
    );
    const loadedArrow = loaded.elements.find(
      (el) => el.id === "compat-sharp-arrow",
    );
    expect(loadedWire?.customData?.engineering).toEqual({
      kind: "wire",
      sharpElbow: true,
    });
    expect(loadedArrow?.customData?.engineering).toEqual({
      kind: "elbow_style",
      sharpElbow: true,
    });
  });
});
