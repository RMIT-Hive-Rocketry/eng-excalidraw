import type { ArrowType, FontFamily } from "@excalidraw/common";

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
  | "symbol_port"
  | "symbol_body"
  | "wire"
  | "elbow_style";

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
      useLargerAngle?: boolean;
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
    }
  | {
      kind: "symbol_body";
      symbolId: string;
      defaultTextSuffix?: string;
      defaultTextColor?: string;
      defaultTextFontSize?: number;
    }
  | {
      kind: "pid_label";
      symbolId: string;
    }
  | {
      kind: "wire";
      sharpElbow?: boolean;
    }
  | {
      kind: "elbow_style";
      sharpElbow?: boolean;
    };

export interface SchematicBoundTextDefaults {
  suffix?: string;
  strokeColor?: string;
  fontSize?: number;
}

export interface EngineeringCustomData {
  engineering?: EngineeringElementData;
}

export type SchematicStrokeStyle = "solid" | "dashed" | "dotted";

export type SchematicSymbolPrimitive =
  | {
      kind: "line";
      points: readonly [number, number][];
      polygon?: boolean;
      filled?: boolean;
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
      boundTextDefaults?: SchematicBoundTextDefaults;
    }
  | {
      kind: "ellipse";
      x: number;
      y: number;
      width: number;
      height: number;
      filled?: boolean;
      strokeStyle?: SchematicStrokeStyle;
      boundTextDefaults?: SchematicBoundTextDefaults;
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

export type SchematicLabelPlacement =
  | {
      mode: "bubble_split";
      bubbleCenter: readonly [number, number];
      bubbleRadius: number;
      variant?: "standard" | "capacitive";
    }
  | {
      mode: "anchor";
      point: readonly [number, number];
      normal?: readonly [number, number];
    };

export type SchematicDragPlacement =
  | {
      mode: "inline";
      startAnchor: readonly [number, number];
      endAnchor: readonly [number, number];
      startPortIndices?: readonly number[];
      endPortIndices?: readonly number[];
      minSpan?: number;
      /**
       * When true, dragging in reverse (`cos(theta) < 0`) normalizes rotation by π
       * so the symbol stays right-side-up instead of flipping upside down.
       */
      nonPolarized?: boolean;
    }
  | {
      mode: "stem";
      terminalAnchor: readonly [number, number];
      bodyAnchor: readonly [number, number];
      keepBodyUpright?: boolean;
      bodyRadius?: number;
    }
  | {
      mode: "rotate";
      referenceAngle?: number;
    };

export type ResolvedSchematicPrimitive =
  | {
      kind: "line";
      points: readonly [number, number][];
      polygon?: boolean;
      filled?: boolean;
      strokeStyle?: SchematicStrokeStyle;
    }
  | {
      kind: "rectangle";
      cx: number;
      cy: number;
      width: number;
      height: number;
      angle: number;
      filled?: boolean;
      strokeStyle?: SchematicStrokeStyle;
      boundTextDefaults?: SchematicBoundTextDefaults;
    }
  | {
      kind: "ellipse";
      cx: number;
      cy: number;
      width: number;
      height: number;
      angle: number;
      filled?: boolean;
      strokeStyle?: SchematicStrokeStyle;
      boundTextDefaults?: SchematicBoundTextDefaults;
    }
  | {
      kind: "arrow";
      points: readonly [number, number][];
    }
  | {
      kind: "text";
      cx: number;
      cy: number;
      text: string;
      fontSize: number;
      textAlign?: "left" | "center" | "right";
      verticalAlign?: "top" | "middle" | "bottom";
      centeredAtPoint: boolean;
      isPidLabel?: boolean;
    };

export interface ResolvedSchematicLayout {
  primitives: readonly ResolvedSchematicPrimitive[];
  ports: readonly [number, number][];
  labelPlacement?: SchematicLabelPlacement;
}

export interface SchematicSymbolDefinition<TId extends string = string> {
  id: TId;
  label: string;
  width: number;
  height: number;
  ports: readonly [number, number][];
  dragPlacement?: SchematicDragPlacement;
  labelPlacement?: SchematicLabelPlacement;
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

export const isSharpElbowElement = (
  element: { customData?: Record<string, any> } | null | undefined,
): boolean => {
  const eng = getEngineeringData(element);
  return (
    (eng?.kind === "wire" || eng?.kind === "elbow_style") &&
    Boolean(eng.sharpElbow)
  );
};
