import {
  getLockedLinearCursorAlignSize,
  newArrowElement,
  newLinearElement,
} from "@excalidraw/element";
import {
  computeAngularDimensionGeometry,
  computeLinearDimensionGeometry,
  formatAngleValue,
  formatLinearValue,
  formatRadialValue,
} from "@excalidraw/engineering";
import { getGridPoint, getSizeFromPoints, KEYS } from "@excalidraw/common";
import { pointDistance, pointFrom, type LocalPoint } from "@excalidraw/math";

import type { ToolType } from "@excalidraw/element/types";

import type App from "./App";
import type { PointerDownState } from "../types";

export type EngineeringToolType =
  | "calibrate_scale"
  | "dimension_linear"
  | "dimension_angular"
  | "dimension_radial";

const ENGINEERING_TOOL_SET = new Set<string>([
  "calibrate_scale",
  "dimension_linear",
  "dimension_angular",
  "dimension_radial",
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
    };

export class AppEngineering {
  private dragState: {
    tool: "calibrate_scale" | "dimension_linear" | "dimension_radial";
    start: [number, number];
    current: [number, number];
    altKey: boolean;
  } | null = null;

  private angularState: {
    vertex: [number, number];
    rayA: [number, number] | null;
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
    Boolean(this.dragState || this.angularState);

  public cancelGesture = () => {
    this.dragState = null;
    this.angularState = null;
    this.notify();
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

    return false;
  };

  public handlePointerUp = (childEvent: PointerEvent): boolean => {
    if (this.angularState) {
      // Multi-click angular tool stays open until 3rd point is clicked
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

    return null;
  };
}
