import { CaptureUpdateAction } from "@excalidraw/history";
import { getSizeFromPoints } from "@excalidraw/common";
import {
  getContainerCenter,
  getSelectedGroupIdForElement,
  isArrowElement,
  isLinearElement,
  isNonDeletedElement,
  isTextBindableContainer,
  LinearElementEditor,
  unbindBindingElement,
} from "@excalidraw/element";
import {
  DEFAULT_ANGULAR_ARC_RADIUS_PX,
  GEOMETRY_EPSILON,
  getEngineeringData,
  isDrawingScaleCalibrated,
  parseDimensionAngleInput,
  parseDimensionLengthInput,
  worldToPx,
} from "@excalidraw/engineering";
import {
  pointFrom,
  pointRotateRads,
  type GlobalPoint,
  type LocalPoint,
} from "@excalidraw/math";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { t } from "../../i18n";
import { selectGroupsForSelectedElements } from "../App.selection";

import { updateElementByIdImmutably } from "./immutableUpdate";

import type App from "../App";

const ANGULAR_FALLBACK_RAY_CLEARANCE_PX = 16;

export const isLinearDimensionBoundToObject = (
  element: ExcalidrawElement,
  elementsMap: ReturnType<App["scene"]["getNonDeletedElementsMap"]>,
): boolean => {
  if (
    !isArrowElement(element) ||
    getEngineeringData(element)?.kind !== "dimension_linear"
  ) {
    return false;
  }
  const hasLiveBinding = (binding: typeof element.startBinding) => {
    const target = binding ? elementsMap.get(binding.elementId) : undefined;
    return Boolean(target && !target.isDeleted);
  };
  return (
    hasLiveBinding(element.startBinding) || hasLiveBinding(element.endBinding)
  );
};

/**
 * Handles inline double-click dimension editing and schematic symbol body
 * value editing.
 */
export class EngineeringDimensionEditor {
  private editingDimensionId: string | null = null;

  constructor(
    private app: App,
    private callbacks: {
      notify: () => void;
      triggerScaleBoxFlash: () => void;
    },
  ) {}

  public getEditingDimensionId = (): string | null => this.editingDimensionId;

  public startEditingDimension = (elementId: string): void => {
    if (this.editingDimensionId !== elementId) {
      this.editingDimensionId = elementId;
      this.callbacks.notify();
    }
  };

  public stopEditingDimension = (): void => {
    if (this.editingDimensionId !== null) {
      this.editingDimensionId = null;
      this.callbacks.notify();
    }
  };

  public warnBoundDimensionLengthUnsupported = (): void => {
    this.app.setToast({
      message: t("engineering.boundDimensionLengthEditUnsupportedToast"),
      closable: true,
    });
  };

  public handleDimensionDoubleClick = (element: ExcalidrawElement): boolean => {
    const eng = getEngineeringData(element);
    if (
      !eng ||
      (eng.kind !== "dimension_linear" &&
        eng.kind !== "dimension_angular" &&
        eng.kind !== "dimension_radial")
    ) {
      return false;
    }

    if (eng.kind === "dimension_angular") {
      if (isLinearElement(element) && element.points.length >= 3) {
        if (!this.app.state.selectedElementIds[element.id]) {
          this.app.setState({
            selectedElementIds: { [element.id]: true },
          });
        }
        this.startEditingDimension(element.id);
      }
      return true;
    }

    if (
      eng.kind === "dimension_linear" &&
      isLinearDimensionBoundToObject(
        element,
        this.app.scene.getNonDeletedElementsMap(),
      )
    ) {
      this.stopEditingDimension();
      if (!this.app.state.selectedElementIds[element.id]) {
        this.app.setState({
          selectedElementIds: { [element.id]: true },
        });
      }
      this.warnBoundDimensionLengthUnsupported();
      return true;
    }

    if (!isDrawingScaleCalibrated(this.app.state.engineeringScale)) {
      this.stopEditingDimension();
      this.callbacks.triggerScaleBoxFlash();
      return true;
    }

    if (eng.kind === "dimension_linear") {
      if (!this.app.state.selectedElementIds[element.id]) {
        this.app.setState({
          selectedElementIds: { [element.id]: true },
        });
      }
      this.startEditingDimension(element.id);
      return true;
    }

    // Radial dimensions cannot be inline-resized yet; swallow double-click
    // so Excalidraw does not attach bound text or enter multi-point vertex editing.
    return true;
  };

  public handleSymbolBodyDoubleClick = (
    sceneX: number,
    sceneY: number,
    hitElement: ExcalidrawElement | null,
  ): boolean => {
    const candidate =
      hitElement && getEngineeringData(hitElement)?.kind === "symbol_body"
        ? hitElement
        : (() => {
            const containerHit =
              this.app.text.getTextBindableContainerAtPosition(sceneX, sceneY);
            return containerHit &&
              getEngineeringData(containerHit)?.kind === "symbol_body"
              ? containerHit
              : null;
          })();

    if (!candidate || !isTextBindableContainer(candidate, false)) {
      return false;
    }

    const selectedGroupId = getSelectedGroupIdForElement(
      candidate,
      this.app.state.selectedGroupIds,
    );
    if (selectedGroupId) {
      this.app.store.scheduleCapture();
      this.app.setState((prevState) => ({
        ...prevState,
        ...selectGroupsForSelectedElements(
          {
            editingGroupId: selectedGroupId,
            selectedElementIds: { [candidate.id]: true },
          },
          this.app.scene.getNonDeletedElements(),
          prevState,
          this.app,
        ),
      }));
    }

    const midPoint = getContainerCenter(
      candidate,
      this.app.scene.getNonDeletedElementsMap(),
    );
    this.app.text.startTextEditing({
      sceneX: midPoint.x,
      sceneY: midPoint.y,
      insertAtParentCenter: true,
      container: candidate,
    });
    return true;
  };

  public commitLinearDimensionLength = (
    elementId: string,
    rawInput: string,
    options?: { focusCanvas?: boolean },
  ): boolean => {
    const element = this.app.scene.getElement(elementId);
    if (!element || element.isDeleted || !isLinearElement(element)) {
      this.stopEditingDimension();
      return false;
    }
    const eng = getEngineeringData(element);
    const scale = this.app.state.engineeringScale;
    const elementsMap = this.app.scene.getNonDeletedElementsMap();
    if (
      eng?.kind !== "dimension_linear" ||
      element.points.length < 2 ||
      !isDrawingScaleCalibrated(scale)
    ) {
      this.stopEditingDimension();
      return false;
    }
    if (isLinearDimensionBoundToObject(element, elementsMap)) {
      this.stopEditingDimension();
      this.warnBoundDimensionLengthUnsupported();
      return false;
    }

    const worldLength = parseDimensionLengthInput(rawInput, scale.unit);
    if (worldLength === null) {
      return false;
    }
    const targetPx = worldToPx(worldLength, scale);
    if (!Number.isFinite(targetPx) || targetPx < 1) {
      return false;
    }

    const oldPoints = element.points;
    const p0 = oldPoints[0];
    const pLast = oldPoints[oldPoints.length - 1];
    const dx = pLast[0] - p0[0];
    const dy = pLast[1] - p0[1];
    const span = Math.hypot(dx, dy);
    const ux = span > GEOMETRY_EPSILON ? dx / span : 1;
    const uy = span > GEOMETRY_EPSILON ? dy / span : 0;

    const newPoints: LocalPoint[] = [
      pointFrom<LocalPoint>(0, 0),
      pointFrom<LocalPoint>(ux * targetPx, uy * targetPx),
    ];

    this.finalizeDimensionPointsEdit(
      element,
      eng,
      p0,
      newPoints,
      true,
      options?.focusCanvas ?? true,
    );
    return true;
  };

  public commitAngularDimensionAngle = (
    elementId: string,
    rawInput: string,
    options?: { focusCanvas?: boolean },
  ): boolean => {
    const element = this.app.scene.getElement(elementId);
    if (!element || element.isDeleted || !isLinearElement(element)) {
      this.stopEditingDimension();
      return false;
    }
    const eng = getEngineeringData(element);
    if (eng?.kind !== "dimension_angular" || element.points.length < 3) {
      this.stopEditingDimension();
      return false;
    }

    const targetDeg = parseDimensionAngleInput(rawInput, {
      allowReflex: Boolean(eng.useLargerAngle),
    });
    if (targetDeg === null) {
      return false;
    }
    const targetRad = (targetDeg * Math.PI) / 180;

    // Points are stored in `[rayA, vertex, rayB]` order (`p1` is the vertex).
    const [p0, p1, p2] = element.points;
    const dxA = p0[0] - p1[0];
    const dyA = p0[1] - p1[1];
    const lenA = Math.hypot(dxA, dyA);
    const angleA = lenA > GEOMETRY_EPSILON ? Math.atan2(dyA, dxA) : 0;

    const dxB = p2[0] - p1[0];
    const dyB = p2[1] - p1[1];
    const lenB = Math.hypot(dxB, dyB);
    const angleB = lenB > GEOMETRY_EPSILON ? Math.atan2(dyB, dxB) : Math.PI / 4;

    const ccwDelta =
      (((angleB - angleA) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const nextUseLargerAngle = Boolean(eng.useLargerAngle) && targetDeg >= 180;
    const interiorRad = nextUseLargerAngle
      ? Math.PI * 2 - targetRad
      : targetRad;
    const nextAngleB =
      ccwDelta > Math.PI ? angleA - interiorRad : angleA + interiorRad;
    const nextLenB =
      lenB > GEOMETRY_EPSILON
        ? lenB
        : Math.max(
            eng.arcRadius + ANGULAR_FALLBACK_RAY_CLEARANCE_PX,
            DEFAULT_ANGULAR_ARC_RADIUS_PX,
          );

    const vx = p1[0] - p0[0];
    const vy = p1[1] - p0[1];
    const newPoints: LocalPoint[] = [
      pointFrom<LocalPoint>(0, 0),
      pointFrom<LocalPoint>(vx, vy),
      pointFrom<LocalPoint>(
        vx + Math.cos(nextAngleB) * nextLenB,
        vy + Math.sin(nextAngleB) * nextLenB,
      ),
    ];

    const nextEng =
      nextUseLargerAngle === Boolean(eng.useLargerAngle)
        ? eng
        : { ...eng, useLargerAngle: nextUseLargerAngle };

    this.finalizeDimensionPointsEdit(
      element,
      nextEng,
      p0,
      newPoints,
      false,
      options?.focusCanvas ?? true,
    );
    return true;
  };

  private finalizeDimensionPointsEdit = (
    element: ReturnType<App["scene"]["getElement"]> & {},
    eng: NonNullable<ReturnType<typeof getEngineeringData>>,
    p0: LocalPoint,
    newPoints: LocalPoint[],
    unbindEnd: boolean,
    focusCanvas = true,
  ): void => {
    if (!isLinearElement(element)) {
      return;
    }
    const oldPoints = element.points;
    let nextX = element.x + p0[0];
    let nextY = element.y + p0[1];
    if (element.angle) {
      const boundsOf = (pts: readonly LocalPoint[]) => {
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const [px, py] of pts) {
          if (px < minX) {
            minX = px;
          }
          if (py < minY) {
            minY = py;
          }
          if (px > maxX) {
            maxX = px;
          }
          if (py > maxY) {
            maxY = py;
          }
        }
        return [minX, minY, maxX, maxY] as const;
      };
      const [oldMinX, oldMinY, oldMaxX, oldMaxY] = boundsOf(oldPoints);
      const oldCenter = pointFrom<GlobalPoint>(
        element.x + (oldMinX + oldMaxX) / 2,
        element.y + (oldMinY + oldMaxY) / 2,
      );
      const oldP0Scene = pointRotateRads(
        pointFrom<GlobalPoint>(element.x + p0[0], element.y + p0[1]),
        oldCenter,
        element.angle,
      );

      const [newMinX, newMinY, newMaxX, newMaxY] = boundsOf(newPoints);
      const newCenter = pointFrom<GlobalPoint>(
        nextX + (newMinX + newMaxX) / 2,
        nextY + (newMinY + newMaxY) / 2,
      );
      const newP0Scene = pointRotateRads(
        pointFrom<GlobalPoint>(nextX, nextY),
        newCenter,
        element.angle,
      );

      nextX += oldP0Scene[0] - newP0Scene[0];
      nextY += oldP0Scene[1] - newP0Scene[1];
    }

    const engChanged = eng !== getEngineeringData(element);
    const hasOverrideText =
      "overrideText" in eng && eng.overrideText !== undefined;
    let nextCustomData = element.customData;
    if (engChanged || hasOverrideText) {
      let nextEng = eng;
      if (hasOverrideText) {
        const { overrideText: _removed, ...restEng } = eng;
        nextEng = restEng;
      }
      nextCustomData = {
        ...element.customData,
        engineering: nextEng,
      };
    }

    if (unbindEnd && isArrowElement(element) && element.endBinding) {
      unbindBindingElement(element, "end", this.app.scene);
    }
    const updated = updateElementByIdImmutably<typeof element>(
      this.app,
      element.id,
      {
        x: nextX,
        y: nextY,
        points: newPoints,
        ...getSizeFromPoints(newPoints),
        ...(engChanged || hasOverrideText
          ? { customData: nextCustomData }
          : {}),
      },
      CaptureUpdateAction.IMMEDIATELY,
    );

    if (
      this.app.state.selectedLinearElement?.elementId === element.id &&
      updated &&
      isNonDeletedElement(updated) &&
      isLinearElement(updated)
    ) {
      this.app.setState({
        selectedLinearElement: new LinearElementEditor(
          updated,
          this.app.scene.getNonDeletedElementsMap(),
        ),
      });
    }

    this.editingDimensionId = null;
    this.callbacks.notify();
    if (focusCanvas) {
      this.app.focusContainer();
    }
  };
}
