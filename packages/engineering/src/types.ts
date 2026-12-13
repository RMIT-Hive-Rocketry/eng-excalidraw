import type { ArrowType, StrokeWidthKey, FontFamily } from "@excalidraw/common";

export type EngineeringUnit = "px" | "mm" | "cm" | "m" | "in" | "mil" | "ft";

export type EngineeringGridMode = "cartesian" | "isometric" | "polar";

export interface DrawingScaleConfig {
  /** Scene pixels per 1 `unit` (defaults to 1 when unit === "px") */
  pixelsPerUnit: number;
  unit: EngineeringUnit;
  precision: number;
  showScaleBar: boolean;
}

export interface SketchyPrefsSnapshot {
  currentItemRoughness: number;
  currentItemRoundness: "round" | "sharp";
  currentItemStrokeWidthKey: StrokeWidthKey;
  currentItemFontFamily: FontFamily;
  currentItemArrowType: ArrowType;
}

export type EngineeringElementKind =
  | "leader"
  | "balloon"
  | "dimension_linear"
  | "dimension_angular"
  | "dimension_radial"
  | "latex"
  | "symbol_port";

export type EngineeringElementData =
  | {
      kind: "leader";
      landingLength: number;
      tipStyle: "arrow" | "circle" | "circle_outline";
    }
  | {
      kind: "balloon";
      number: number;
      prefix: string;
      style: "numeric" | "alpha";
    }
  | {
      kind: "dimension_linear";
      offset: number;
      extGap: number;
      extOvershoot: number;
      tolerance?: string;
      overrideText?: string;
    }
  | {
      kind: "dimension_angular";
      arcRadius: number;
      tolerance?: string;
      overrideText?: string;
    }
  | {
      kind: "dimension_radial";
      mode: "radius" | "diameter";
      tolerance?: string;
      overrideText?: string;
    }
  | {
      kind: "latex";
      latex: string;
      color: string;
      fontSize: number;
      displayMode: boolean;
    }
  | {
      kind: "symbol_port";
    };

export interface EngineeringCustomData {
  engineering?: EngineeringElementData;
}

export type SchematicStrokeStyle = "solid" | "dashed" | "dotted";

export type SchematicSymbolPrimitive =
  | {
      kind: "line";
      points: readonly [number, number][];
      polygon?: boolean;
      strokeStyle?: SchematicStrokeStyle;
    }
  | {
      kind: "rectangle";
      x: number;
      y: number;
      width: number;
      height: number;
      filled?: boolean;
      strokeStyle?: SchematicStrokeStyle;
    }
  | {
      kind: "ellipse";
      x: number;
      y: number;
      width: number;
      height: number;
      filled?: boolean;
      strokeStyle?: SchematicStrokeStyle;
    }
  | {
      kind: "arrow";
      points: readonly [number, number][];
    }
  | {
      kind: "text";
      x: number;
      y: number;
      text: string;
      fontSize: number;
      textAlign?: "left" | "center" | "right";
      verticalAlign?: "top" | "middle" | "bottom";
    };

export interface SchematicSymbolDefinition<TId extends string = string> {
  id: TId;
  label: string;
  width: number;
  height: number;
  ports: readonly [number, number][];
  primitives: readonly SchematicSymbolPrimitive[];
}

export const getEngineeringData = (
  element: { customData?: Record<string, any> } | null | undefined,
): EngineeringElementData | null => {
  const data = element?.customData?.engineering;
  if (!data || typeof data !== "object" || typeof data.kind !== "string") {
    return null;
  }
  return data as EngineeringElementData;
};
