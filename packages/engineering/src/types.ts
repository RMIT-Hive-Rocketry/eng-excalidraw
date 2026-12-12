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

export interface EngineeringLayer {
  id: string;
  name: string;
  color: string;
  visible: boolean;
  locked: boolean;
  opacity: number;
  dimmed: boolean;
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
  | "revision_cloud"
  | "stamp"
  | "dimension_linear"
  | "dimension_angular"
  | "dimension_radial"
  | "latex";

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
      kind: "revision_cloud";
      arcRadius: number;
    }
  | {
      kind: "stamp";
      preset: string;
      subtitle?: string;
      showDoubleBorder: boolean;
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
    };

export interface EngineeringCustomData {
  engineering?: EngineeringElementData;
  engineeringLayerId?: string;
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
