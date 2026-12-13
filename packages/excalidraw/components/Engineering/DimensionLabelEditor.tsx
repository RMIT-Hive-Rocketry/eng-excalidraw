import clsx from "clsx";
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

import { sceneCoordsToViewportCoords } from "@excalidraw/common";
import { getDimensionLabelInfo, isLinearElement } from "@excalidraw/element";
import {
  computeLinearDimensionGeometry,
  getEngineeringData,
  isDrawingScaleCalibrated,
  pxToWorld,
} from "@excalidraw/engineering";
import { pointFrom, pointRotateRads, type GlobalPoint } from "@excalidraw/math";

import { t } from "../../i18n";

import type App from "../App";

export const DimensionLabelEditor = ({ app }: { app: App }) => {
  const editingDimensionId = useSyncExternalStore(
    app.engineering.subscribe,
    app.engineering.getEditingDimensionId,
  );

  const [draftValue, setDraftValue] = useState("");
  const [isInvalid, setIsInvalid] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const element = editingDimensionId
    ? app.scene.getElement(editingDimensionId)
    : null;
  const eng = element ? getEngineeringData(element) : null;
  const scale = app.state.engineeringScale;

  const isVisible = Boolean(
    element &&
      !element.isDeleted &&
      isLinearElement(element) &&
      element.points.length >= 2 &&
      eng?.kind === "dimension_linear" &&
      !app.state.viewModeEnabled &&
      isDrawingScaleCalibrated(scale),
  );

  useLayoutEffect(() => {
    if (
      !editingDimensionId ||
      !element ||
      element.isDeleted ||
      !isLinearElement(element) ||
      element.points.length < 2 ||
      eng?.kind !== "dimension_linear" ||
      !isDrawingScaleCalibrated(scale)
    ) {
      return;
    }

    const geom = computeLinearDimensionGeometry(
      element.points[0],
      element.points[element.points.length - 1],
      eng.offset,
      eng.extGap,
      eng.extOvershoot,
    );
    setDraftValue(pxToWorld(geom.lengthPx, scale).toFixed(scale.precision));
    setIsInvalid(false);

    const input = inputRef.current;
    if (input) {
      input.focus({ preventScroll: true });
      input.select();
    }
  }, [editingDimensionId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (
    !isVisible ||
    !element ||
    !isLinearElement(element) ||
    eng?.kind !== "dimension_linear"
  ) {
    return null;
  }

  const dimLabel = getDimensionLabelInfo(element, scale);
  if (!dimLabel) {
    return null;
  }

  let sceneX = element.x + dimLabel.x;
  let sceneY = element.y + dimLabel.y;
  if (element.angle) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [px, py] of element.points) {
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
    const center = pointFrom<GlobalPoint>(
      element.x + (minX + maxX) / 2,
      element.y + (minY + maxY) / 2,
    );
    const rotated = pointRotateRads(
      pointFrom<GlobalPoint>(sceneX, sceneY),
      center,
      element.angle,
    );
    sceneX = rotated[0];
    sceneY = rotated[1];
  }

  const { x: viewX, y: viewY } = sceneCoordsToViewportCoords(
    { sceneX, sceneY },
    app.state,
  );

  return (
    <div
      className={clsx("engineering-dim-editor", { "is-invalid": isInvalid })}
      data-testid="engineering-dim-label-editor"
      style={{
        left: `${viewX - app.state.offsetLeft}px`,
        top: `${viewY - app.state.offsetTop}px`,
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <input
        ref={inputRef}
        type="text"
        className="engineering-dim-editor__input"
        data-testid="engineering-dim-label-input"
        aria-label={t("engineering.editDimensionLengthLabel")}
        value={draftValue}
        style={{ width: `${Math.max(4, draftValue.length + 1)}ch` }}
        onChange={(e) => {
          setDraftValue(e.target.value);
          if (isInvalid) {
            setIsInvalid(false);
          }
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") {
            e.preventDefault();
            const ok = app.engineering.commitLinearDimensionLength(
              element.id,
              draftValue,
            );
            if (!ok) {
              setIsInvalid(true);
            }
          } else if (e.key === "Escape") {
            e.preventDefault();
            app.engineering.stopEditingLinearDimension();
            app.focusContainer();
          }
        }}
        onBlur={() => {
          app.engineering.stopEditingLinearDimension();
        }}
      />
      <span className="engineering-dim-editor__unit">{scale.unit}</span>
    </div>
  );
};
