import {
  FONT_FAMILY,
  TEXT_ALIGN,
  VERTICAL_ALIGN,
  getSizeFromPoints,
  randomId,
} from "@excalidraw/common";
import {
  isBindableElement,
  newArrowElement,
  newElement,
  newLinearElement,
  newTextElement,
  type RenderEnvironment,
} from "@excalidraw/element";
import {
  normalizeRadians,
  pointFrom,
  type LocalPoint,
  type Radians,
} from "@excalidraw/math";

import type {
  ExcalidrawBindableElement,
  FillStyle,
  NonDeleted,
  NonDeletedExcalidrawElement,
} from "@excalidraw/element/types";
import type { ResolvedSchematicLayout } from "@excalidraw/engineering";

export const SYMBOL_PORT_SIZE = 10;

export interface BuildSchematicElementsOptions {
  layout: ResolvedSchematicLayout;
  symbolId?: string;
  strokeColor: string;
  strokeWidth: number;
  roughness: number;
  opacity: number;
  fillStyle: FillStyle;
  renderEnvironment?: RenderEnvironment;
  groupId?: string;
}

export interface BuiltSchematicElements {
  elements: NonDeletedExcalidrawElement[];
  ports: NonDeleted<ExcalidrawBindableElement>[];
  groupId: string;
}

/**
 * Converts a resolved schematic symbol layout into grouped Excalidraw elements
 * plus invisible `symbol_port` bindable ellipses for wire/pipe snapping.
 */
export const buildSchematicElementsFromLayout = ({
  layout,
  symbolId,
  strokeColor,
  strokeWidth,
  roughness,
  opacity,
  fillStyle,
  renderEnvironment,
  groupId: providedGroupId,
}: BuildSchematicElementsOptions): BuiltSchematicElements => {
  const groupId = providedGroupId ?? randomId();
  const created: NonDeletedExcalidrawElement[] = [];

  for (const prim of layout.primitives) {
    if (prim.kind === "line") {
      const [firstX, firstY] = prim.points[0];
      const localPts: LocalPoint[] = prim.points.map(([px, py]) =>
        pointFrom<LocalPoint>(px - firstX, py - firstY),
      );
      created.push(
        newLinearElement({
          type: "line",
          x: firstX,
          y: firstY,
          points: localPts,
          ...getSizeFromPoints(localPts),
          polygon: Boolean(prim.polygon),
          strokeColor,
          backgroundColor: prim.filled ? strokeColor : "transparent",
          fillStyle: prim.filled ? "solid" : fillStyle,
          strokeWidth,
          strokeStyle: prim.strokeStyle ?? "solid",
          roughness,
          opacity,
          roundness: null,
          groupIds: [groupId],
          locked: false,
        }),
      );
    } else if (prim.kind === "rectangle") {
      created.push(
        newElement({
          type: "rectangle",
          x: prim.cx - prim.width / 2,
          y: prim.cy - prim.height / 2,
          width: prim.width,
          height: prim.height,
          angle: normalizeRadians(prim.angle as Radians),
          strokeColor,
          backgroundColor: prim.filled ? strokeColor : "transparent",
          fillStyle: prim.filled ? "solid" : fillStyle,
          strokeWidth,
          strokeStyle: prim.strokeStyle ?? "solid",
          roughness,
          opacity,
          roundness: null,
          groupIds: [groupId],
          locked: false,
          customData: prim.boundTextDefaults
            ? {
                engineering: {
                  kind: "symbol_body",
                  symbolId: symbolId ?? "",
                  defaultTextSuffix: prim.boundTextDefaults.suffix,
                  defaultTextColor: prim.boundTextDefaults.strokeColor,
                  defaultTextFontSize: prim.boundTextDefaults.fontSize,
                },
              }
            : undefined,
        }),
      );
    } else if (prim.kind === "ellipse") {
      created.push(
        newElement({
          type: "ellipse",
          x: prim.cx - prim.width / 2,
          y: prim.cy - prim.height / 2,
          width: prim.width,
          height: prim.height,
          angle: normalizeRadians(prim.angle as Radians),
          strokeColor,
          backgroundColor: prim.filled ? strokeColor : "transparent",
          fillStyle: prim.filled ? "solid" : fillStyle,
          strokeWidth,
          strokeStyle: prim.strokeStyle ?? "solid",
          roughness,
          opacity,
          roundness: null,
          groupIds: [groupId],
          locked: false,
          customData: prim.boundTextDefaults
            ? {
                engineering: {
                  kind: "symbol_body",
                  symbolId: symbolId ?? "",
                  defaultTextSuffix: prim.boundTextDefaults.suffix,
                  defaultTextColor: prim.boundTextDefaults.strokeColor,
                  defaultTextFontSize: prim.boundTextDefaults.fontSize,
                },
              }
            : undefined,
        }),
      );
    } else if (prim.kind === "arrow") {
      const [firstX, firstY] = prim.points[0];
      const localPts: LocalPoint[] = prim.points.map(([px, py]) =>
        pointFrom<LocalPoint>(px - firstX, py - firstY),
      );
      created.push(
        newArrowElement({
          type: "arrow",
          x: firstX,
          y: firstY,
          points: localPts,
          ...getSizeFromPoints(localPts),
          strokeColor,
          backgroundColor: "transparent",
          fillStyle,
          strokeWidth,
          strokeStyle: "solid",
          roughness,
          opacity,
          roundness: null,
          elbowed: false,
          startArrowhead: null,
          endArrowhead: "arrow",
          groupIds: [groupId],
          locked: false,
        }),
      );
    } else if (prim.kind === "text") {
      const textEl = newTextElement({
        x: prim.cx,
        y: prim.cy,
        text: prim.text,
        fontSize: prim.fontSize,
        fontFamily: FONT_FAMILY.Cascadia,
        strokeColor,
        textAlign: prim.textAlign ?? TEXT_ALIGN.LEFT,
        verticalAlign: prim.verticalAlign ?? VERTICAL_ALIGN.TOP,
        groupIds: [groupId],
        locked: false,
        renderEnvironment,
        customData: prim.isPidLabel
          ? {
              engineering: {
                kind: "pid_label",
                symbolId: symbolId ?? "",
              },
            }
          : undefined,
      });
      created.push(
        prim.centeredAtPoint
          ? {
              ...textEl,
              x: prim.cx - textEl.width / 2,
              y: prim.cy - textEl.height / 2,
            }
          : textEl,
      );
    }
  }

  const createdPorts: NonDeleted<ExcalidrawBindableElement>[] = [];

  for (const [px, py] of layout.ports) {
    const portEl = newElement({
      type: "ellipse",
      x: px - SYMBOL_PORT_SIZE / 2,
      y: py - SYMBOL_PORT_SIZE / 2,
      width: SYMBOL_PORT_SIZE,
      height: SYMBOL_PORT_SIZE,
      strokeColor: "transparent",
      backgroundColor: "transparent",
      fillStyle: "solid",
      strokeWidth: 1,
      strokeStyle: "solid",
      roughness: 0,
      opacity: 100,
      roundness: null,
      groupIds: [groupId],
      locked: false,
      customData: {
        engineering: {
          kind: "symbol_port",
        },
      },
    });
    created.push(portEl);
    if (isBindableElement(portEl)) {
      createdPorts.push(portEl);
    }
  }

  return {
    elements: created,
    ports: createdPorts,
    groupId,
  };
};
