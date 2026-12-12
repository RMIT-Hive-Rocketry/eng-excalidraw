import {
  getGridPoint,
  getSizeFromPoints,
  KEYS,
  TEXT_ALIGN,
  VERTICAL_ALIGN,
  FONT_FAMILY,
} from "@excalidraw/common";
import {
  getLockedLinearCursorAlignSize,
  newArrowElement,
  newElement,
  newLinearElement,
  newTextElement,
  redrawTextBoundingBox,
} from "@excalidraw/element";
import {
  computeAngularDimensionGeometry,
  computeLeaderPoints,
  computeLinearDimensionGeometry,
  formatAngleValue,
  formatBalloonLabel,
  formatLinearValue,
  formatRadialValue,
  getNextBalloonNumber,
  getStampPresetById,
} from "@excalidraw/engineering";
import { pointDistance, pointFrom, type LocalPoint } from "@excalidraw/math";

import type {
  ExcalidrawArrowElement,
  NonDeleted,
  ToolType,
} from "@excalidraw/element/types";

import type App from "./App";
import type { PointerDownState } from "../types";

export type EngineeringToolType =
  | "calibrate_scale"
  | "dimension_linear"
  | "dimension_angular"
  | "dimension_radial"
  | "leader"
  | "balloon"
  | "revision_cloud"
  | "stamp"
  | "latex";

const ENGINEERING_TOOL_SET = new Set<string>([
  "calibrate_scale",
  "dimension_linear",
  "dimension_angular",
  "dimension_radial",
  "leader",
  "balloon",
  "revision_cloud",
  "stamp",
  "latex",
]);

export const isEngineeringTool = (
  type: ToolType | "custom",
): type is EngineeringToolType => ENGINEERING_TOOL_SET.has(type);

export type EngineeringLiveOverlay =
  | {
      kind: "line";
      start: [number, number];
      end: [number, number];
      label: string;
      offset?: number;
    }
  | {
      kind: "angular";
      vertex: [number, number];
      rayA: [number, number];
      rayB?: [number, number];
      label: string;
    }
  | {
      kind: "leader";
      points: readonly [number, number][];
      label: string;
    }
  | {
      kind: "rect";
      x: number;
      y: number;
      width: number;
      height: number;
      label: string;
    };

export class AppEngineering {
  private dragState: {
    tool:
      | "calibrate_scale"
      | "dimension_linear"
      | "dimension_radial"
      | "revision_cloud"
      | "balloon"
      | "stamp"
      | "latex";
    start: [number, number];
    current: [number, number];
    altKey: boolean;
  } | null = null;

  private angularState: {
    vertex: [number, number];
    rayA: [number, number] | null;
    hover: [number, number];
  } | null = null;

  private leaderState: {
    target: [number, number];
    elbow: [number, number] | null;
    hover: [number, number];
  } | null = null;

  private listeners = new Set<() => void>();

  constructor(private app: App) {}

  public subscribe = (cb: () => void): (() => void) => {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  };

  private notify = () => {
    this.listeners.forEach((cb) => cb());
  };

  public hasPendingGesture = (): boolean =>
    Boolean(this.dragState || this.angularState || this.leaderState);

  public cancelGesture = () => {
    const wasActive = this.hasPendingGesture();
    this.dragState = null;
    this.angularState = null;
    this.leaderState = null;
    if (wasActive) {
      this.notify();
    }
  };

  private snapScenePoint = (
    x: number,
    y: number,
    ctrlOrCmd: boolean,
  ): [number, number] => {
    const [gx, gy] = getGridPoint(
      x,
      y,
      ctrlOrCmd ? null : this.app.getEffectiveGridSize(),
    );
    return [gx, gy];
  };

  public handlePointerDown = (
    event: React.PointerEvent<HTMLElement>,
    pointerDownState: PointerDownState,
  ): boolean => {
    const tool = this.app.state.activeTool.type;
    if (!isEngineeringTool(tool)) {
      return false;
    }

    const pt = this.snapScenePoint(
      pointerDownState.origin.x,
      pointerDownState.origin.y,
      event[KEYS.CTRL_OR_CMD],
    );

    if (tool === "dimension_angular") {
      if (!this.angularState) {
        this.angularState = {
          vertex: pt,
          rayA: null,
          hover: pt,
        };
      } else if (!this.angularState.rayA) {
        if (
          pointDistance(
            pointFrom(...this.angularState.vertex),
            pointFrom(...pt),
          ) >= 4
        ) {
          this.angularState = {
            ...this.angularState,
            rayA: pt,
            hover: pt,
          };
        }
      } else {
        const { vertex, rayA } = this.angularState;
        if (pointDistance(pointFrom(...vertex), pointFrom(...pt)) >= 4) {
          const baseX = rayA[0];
          const baseY = rayA[1];
          const points: LocalPoint[] = [
            pointFrom<LocalPoint>(0, 0),
            pointFrom<LocalPoint>(vertex[0] - baseX, vertex[1] - baseY),
            pointFrom<LocalPoint>(pt[0] - baseX, pt[1] - baseY),
          ];
          const element = newLinearElement({
            type: "line",
            x: baseX,
            y: baseY,
            points,
            ...getSizeFromPoints(points),
            strokeColor: this.app.state.currentItemStrokeColor,
            backgroundColor: "transparent",
            fillStyle: this.app.state.currentItemFillStyle,
            strokeWidth: this.app.getCurrentItemStrokeWidth("line"),
            strokeStyle: this.app.state.currentItemStrokeStyle,
            roughness: this.app.state.currentItemRoughness,
            opacity: this.app.state.currentItemOpacity,
            roundness: null,
            locked: false,
            customData: {
              engineering: {
                kind: "dimension_angular",
                arcRadius: 40,
              },
            },
          });
          this.app.insertNewElement(element);
          this.app.setState({
            selectedElementIds: { [element.id]: true },
          });
          this.app.store.scheduleCapture();
          this.angularState = null;
        }
      }
      this.notify();
      return true;
    }

    if (tool === "leader") {
      if (!this.leaderState) {
        this.leaderState = {
          target: pt,
          elbow: null,
          hover: pt,
        };
      } else {
        this.leaderState = {
          ...this.leaderState,
          elbow: pt,
          hover: pt,
        };
      }
      this.notify();
      return true;
    }

    this.dragState = {
      tool,
      start: pt,
      current: pt,
      altKey: event.altKey,
    };
    this.notify();
    return true;
  };

  public handlePointerMove = (
    sceneX: number,
    sceneY: number,
    event: { shiftKey?: boolean; altKey?: boolean; [key: string]: any },
  ): boolean => {
    const pt = this.snapScenePoint(
      sceneX,
      sceneY,
      Boolean(event[KEYS.CTRL_OR_CMD]),
    );

    if (this.dragState) {
      let current = pt;
      if (event.shiftKey) {
        const aligned = getLockedLinearCursorAlignSize(
          this.dragState.start[0],
          this.dragState.start[1],
          pt[0],
          pt[1],
        );
        current = [
          this.dragState.start[0] + aligned.width,
          this.dragState.start[1] + aligned.height,
        ];
      }
      this.dragState = {
        ...this.dragState,
        current,
        altKey: Boolean(event.altKey),
      };
      this.notify();
      return true;
    }

    if (this.angularState) {
      this.angularState = {
        ...this.angularState,
        hover: pt,
      };
      this.notify();
      return true;
    }

    if (this.leaderState) {
      this.leaderState = {
        ...this.leaderState,
        hover: pt,
      };
      this.notify();
      return true;
    }

    return false;
  };

  public handlePointerUp = (childEvent: PointerEvent): boolean => {
    if (this.angularState) {
      // Multi-click angular tool stays open until 3rd point is clicked
      return true;
    }

    if (this.leaderState) {
      if (childEvent.type !== "pointerup") {
        this.leaderState = null;
        this.notify();
        return true;
      }
      if (!this.leaderState.elbow) {
        // Waiting for 2nd click (elbow/landing position)
        return true;
      }
      const { target, elbow } = this.leaderState;
      this.leaderState = null;
      const landingLength = 48;
      const rawPoints = computeLeaderPoints(target, elbow, landingLength);
      const points: LocalPoint[] = rawPoints.map((p) =>
        pointFrom<LocalPoint>(p[0], p[1]),
      );
      const element = newArrowElement({
        type: "arrow",
        x: target[0],
        y: target[1],
        points,
        ...getSizeFromPoints(points),
        strokeColor: this.app.state.currentItemStrokeColor,
        backgroundColor: "transparent",
        fillStyle: this.app.state.currentItemFillStyle,
        strokeWidth: this.app.getCurrentItemStrokeWidth("arrow"),
        strokeStyle: this.app.state.currentItemStrokeStyle,
        roughness: this.app.state.currentItemRoughness,
        opacity: this.app.state.currentItemOpacity,
        roundness: null,
        elbowed: false,
        startArrowhead: "arrow",
        endArrowhead: null,
        locked: false,
        customData: {
          engineering: {
            kind: "leader",
            landingLength,
            tipStyle: "arrow",
          },
        },
      });
      this.app.insertNewElement(element);
      this.app.setState({
        selectedElementIds: { [element.id]: true },
      });
      this.app.store.scheduleCapture();
      this.notify();

      const landingEndX = target[0] + points[2][0];
      const landingEndY = target[1] + points[2][1];
      this.app.text.startTextEditing({
        sceneX: landingEndX,
        sceneY: landingEndY,
        arrowEndpoint: {
          arrow: element as NonDeleted<ExcalidrawArrowElement>,
          startOrEnd: "end",
        },
        autoEdit: false,
        textElement: null,
      });
      return true;
    }

    if (!this.dragState) {
      return false;
    }

    const drag = this.dragState;
    this.dragState = null;

    if (childEvent.type !== "pointerup") {
      this.notify();
      return true;
    }

    if (drag.tool === "balloon") {
      const prefix = this.app.state.engineeringBalloonPrefix || "";
      const style = this.app.state.engineeringBalloonStyle || "numeric";
      const nextExisting = getNextBalloonNumber(
        this.app.scene.getNonDeletedElements(),
        prefix,
      );
      const num = Math.max(
        this.app.state.engineeringBalloonCounter,
        nextExisting,
      );
      const label = formatBalloonLabel(num, prefix, style);
      const size = Math.max(38, Math.ceil((label.length * 10 + 18) / 0.7));
      const fontSize = 14;
      const strokeColor = this.app.state.currentItemStrokeColor;
      const container = newElement({
        type: "ellipse",
        x: drag.start[0] - size / 2,
        y: drag.start[1] - size / 2,
        width: size,
        height: size,
        strokeColor,
        backgroundColor: this.app.state.currentItemBackgroundColor,
        fillStyle: this.app.state.currentItemFillStyle,
        strokeWidth: this.app.getCurrentItemStrokeWidth("ellipse"),
        strokeStyle: this.app.state.currentItemStrokeStyle,
        roughness: this.app.state.currentItemRoughness,
        opacity: this.app.state.currentItemOpacity,
        roundness: null,
        locked: false,
        customData: {
          engineering: {
            kind: "balloon",
            number: num,
            prefix,
            style,
          },
        },
      });
      const textEl = newTextElement({
        x: container.x,
        y: container.y,
        text: label,
        fontSize,
        fontFamily: FONT_FAMILY.Cascadia,
        strokeColor,
        textAlign: TEXT_ALIGN.CENTER,
        verticalAlign: VERTICAL_ALIGN.MIDDLE,
        containerId: container.id,
        locked: false,
      });
      const boundContainer = {
        ...container,
        boundElements: [{ type: "text" as const, id: textEl.id }],
      };
      this.app.insertNewElements([boundContainer, textEl]);
      redrawTextBoundingBox(textEl, boundContainer, this.app.scene);
      this.app.setState({
        selectedElementIds: { [boundContainer.id]: true },
        engineeringBalloonCounter: num + 1,
      });
      this.app.store.scheduleCapture();
      this.notify();
      return true;
    }

    if (drag.tool === "stamp") {
      const preset = getStampPresetById(this.app.state.engineeringStampPreset);
      const width = 148;
      const height = 42;
      const rect = newElement({
        type: "rectangle",
        x: drag.start[0] - width / 2,
        y: drag.start[1] - height / 2,
        width,
        height,
        strokeColor: preset.strokeColor,
        backgroundColor: preset.backgroundColor,
        fillStyle: "solid",
        strokeWidth: 2,
        strokeStyle: "solid",
        roughness: 0,
        opacity: this.app.state.currentItemOpacity,
        roundness: null,
        locked: false,
        customData: {
          engineering: {
            kind: "stamp",
            preset: preset.id,
            showDoubleBorder: true,
          },
        },
      });
      const textEl = newTextElement({
        x: rect.x,
        y: rect.y,
        text: preset.label,
        fontSize: 18,
        fontFamily: FONT_FAMILY.Cascadia,
        strokeColor: preset.strokeColor,
        textAlign: TEXT_ALIGN.CENTER,
        verticalAlign: VERTICAL_ALIGN.MIDDLE,
        containerId: rect.id,
        locked: false,
      });
      const boundRect = {
        ...rect,
        boundElements: [{ type: "text" as const, id: textEl.id }],
      };
      this.app.insertNewElements([boundRect, textEl]);
      redrawTextBoundingBox(textEl, boundRect, this.app.scene);
      this.app.setState({
        selectedElementIds: { [boundRect.id]: true },
      });
      this.app.store.scheduleCapture();
      this.notify();
      return true;
    }

    if (drag.tool === "latex") {
      this.app.setState({
        openDialog: {
          name: "engineeringLatex",
          x: drag.start[0],
          y: drag.start[1],
        },
      });
      this.notify();
      return true;
    }

    if (drag.tool === "revision_cloud") {
      const x = Math.min(drag.start[0], drag.current[0]);
      const y = Math.min(drag.start[1], drag.current[1]);
      const width = Math.abs(drag.current[0] - drag.start[0]);
      const height = Math.abs(drag.current[1] - drag.start[1]);
      if (width < 8 || height < 8) {
        this.notify();
        return true;
      }
      const element = newElement({
        type: "rectangle",
        x,
        y,
        width,
        height,
        strokeColor: this.app.state.currentItemStrokeColor,
        backgroundColor: this.app.state.currentItemBackgroundColor,
        fillStyle: this.app.state.currentItemFillStyle,
        strokeWidth: this.app.getCurrentItemStrokeWidth("rectangle"),
        strokeStyle: this.app.state.currentItemStrokeStyle,
        roughness: this.app.state.currentItemRoughness,
        opacity: this.app.state.currentItemOpacity,
        roundness: null,
        locked: false,
        customData: {
          engineering: {
            kind: "revision_cloud",
            arcRadius: 12,
          },
        },
      });
      this.app.insertNewElement(element);
      this.app.setState({
        selectedElementIds: { [element.id]: true },
      });
      this.app.store.scheduleCapture();
      this.notify();
      return true;
    }

    const span = Math.hypot(
      drag.current[0] - drag.start[0],
      drag.current[1] - drag.start[1],
    );
    if (span < 4) {
      this.notify();
      return true;
    }

    if (drag.tool === "calibrate_scale") {
      this.app.setState({
        openDialog: {
          name: "engineeringScaleCalibration",
          measuredPx: Math.round(span * 100) / 100,
        },
      });
      this.notify();
      return true;
    }

    const dx = drag.current[0] - drag.start[0];
    const dy = drag.current[1] - drag.start[1];
    const points: LocalPoint[] = [
      pointFrom<LocalPoint>(0, 0),
      pointFrom<LocalPoint>(dx, dy),
    ];

    if (drag.tool === "dimension_linear") {
      const element = newArrowElement({
        type: "arrow",
        x: drag.start[0],
        y: drag.start[1],
        points,
        ...getSizeFromPoints(points),
        strokeColor: this.app.state.currentItemStrokeColor,
        backgroundColor: "transparent",
        fillStyle: this.app.state.currentItemFillStyle,
        strokeWidth: this.app.getCurrentItemStrokeWidth("arrow"),
        strokeStyle: this.app.state.currentItemStrokeStyle,
        roughness: this.app.state.currentItemRoughness,
        opacity: this.app.state.currentItemOpacity,
        roundness: null,
        elbowed: false,
        startArrowhead: "arch_tick",
        endArrowhead: "arch_tick",
        locked: false,
        customData: {
          engineering: {
            kind: "dimension_linear",
            offset: 32,
            extGap: 6,
            extOvershoot: 6,
          },
        },
      });
      this.app.insertNewElement(element);
      this.app.setState({
        selectedElementIds: { [element.id]: true },
      });
      this.app.store.scheduleCapture();
      this.notify();
      return true;
    }

    if (drag.tool === "dimension_radial") {
      const isDiameter = Boolean(childEvent.altKey || drag.altKey);
      const element = newArrowElement({
        type: "arrow",
        x: drag.start[0],
        y: drag.start[1],
        points,
        ...getSizeFromPoints(points),
        strokeColor: this.app.state.currentItemStrokeColor,
        backgroundColor: "transparent",
        fillStyle: this.app.state.currentItemFillStyle,
        strokeWidth: this.app.getCurrentItemStrokeWidth("arrow"),
        strokeStyle: this.app.state.currentItemStrokeStyle,
        roughness: this.app.state.currentItemRoughness,
        opacity: this.app.state.currentItemOpacity,
        roundness: null,
        elbowed: false,
        startArrowhead: isDiameter ? "arrow" : null,
        endArrowhead: "arrow",
        locked: false,
        customData: {
          engineering: {
            kind: "dimension_radial",
            mode: isDiameter ? "diameter" : "radius",
          },
        },
      });
      this.app.insertNewElement(element);
      this.app.setState({
        selectedElementIds: { [element.id]: true },
      });
      this.app.store.scheduleCapture();
      this.notify();
      return true;
    }

    return true;
  };

  public getLiveOverlay = (): EngineeringLiveOverlay | null => {
    const scale = this.app.state.engineeringScale;

    if (this.dragState) {
      const { tool, start, current, altKey } = this.dragState;
      const span = Math.hypot(current[0] - start[0], current[1] - start[1]);

      if (tool === "calibrate_scale") {
        return {
          kind: "line",
          start,
          end: current,
          label: `${span.toFixed(1)} px`,
        };
      }
      if (tool === "dimension_linear") {
        const geom = computeLinearDimensionGeometry(start, current, 32, 6, 6);
        return {
          kind: "line",
          start: geom.dimStart,
          end: geom.dimEnd,
          label: formatLinearValue(span, scale),
          offset: 32,
        };
      }
      if (tool === "dimension_radial") {
        return {
          kind: "line",
          start,
          end: current,
          label: formatRadialValue(span, altKey ? "diameter" : "radius", scale),
        };
      }
      if (tool === "revision_cloud") {
        const x = Math.min(start[0], current[0]);
        const y = Math.min(start[1], current[1]);
        const width = Math.abs(current[0] - start[0]);
        const height = Math.abs(current[1] - start[1]);
        return {
          kind: "rect",
          x,
          y,
          width,
          height,
          label: "Revision Cloud",
        };
      }
    }

    if (this.angularState) {
      const { vertex, rayA, hover } = this.angularState;
      if (!rayA) {
        return {
          kind: "angular",
          vertex,
          rayA: hover,
          label: "Pick 1st ray",
        };
      }
      const geom = computeAngularDimensionGeometry(rayA, vertex, hover, 40);
      return {
        kind: "angular",
        vertex,
        rayA,
        rayB: hover,
        label: formatAngleValue(geom.angleRad, scale.precision),
      };
    }

    if (this.leaderState) {
      const { target, hover } = this.leaderState;
      const localPts = computeLeaderPoints(target, hover, 48);
      return {
        kind: "leader",
        points: localPts.map((p) => [target[0] + p[0], target[1] + p[1]]),
        label: "Pick elbow",
      };
    }

    return null;
  };
}
