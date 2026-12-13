import clsx from "clsx";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { sceneCoordsToViewportCoords } from "@excalidraw/common";
import { getDimensionLabelInfo, isLinearElement } from "@excalidraw/element";
import {
  computeAngularDimensionGeometry,
  computeLinearDimensionGeometry,
  getEngineeringData,
  isDrawingScaleCalibrated,
  pxToWorld,
} from "@excalidraw/engineering";
import {
  clamp,
  pointFrom,
  pointRotateRads,
  type GlobalPoint,
} from "@excalidraw/math";

import { t } from "../../i18n";

import type App from "../App";

export const DimensionLabelEditor = ({ app }: { app: App }) => {
  const editingDimensionId = useSyncExternalStore(
    app.engineering.subscribe,
    app.engineering.getEditingDimensionId,
  );

  const [draftValue, setDraftValue] = useState("");
  const [isInvalid, setIsInvalid] = useState(false);
  const editorRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const draftValueRef = useRef("");
  const initialValueRef = useRef("");
  const handledRef = useRef(false);
  const commitOnDismissRef = useRef<() => void>(() => {});

  const element = editingDimensionId
    ? app.scene.getElement(editingDimensionId)
    : null;
  const eng = element ? getEngineeringData(element) : null;
  const scale = app.state.engineeringScale;

  const isLinearDim = Boolean(
    element &&
      !element.isDeleted &&
      isLinearElement(element) &&
      element.points.length >= 2 &&
      eng?.kind === "dimension_linear" &&
      isDrawingScaleCalibrated(scale),
  );
  const isAngularDim = Boolean(
    element &&
      !element.isDeleted &&
      isLinearElement(element) &&
      element.points.length >= 3 &&
      eng?.kind === "dimension_angular",
  );
  const isVisible = Boolean(
    !app.state.viewModeEnabled && (isLinearDim || isAngularDim),
  );

  useLayoutEffect(() => {
    if (
      !editingDimensionId ||
      !element ||
      element.isDeleted ||
      !isLinearElement(element) ||
      (!isLinearDim && !isAngularDim)
    ) {
      return;
    }

    let nextDraft = "";
    if (eng?.kind === "dimension_linear") {
      const geom = computeLinearDimensionGeometry(
        element.points[0],
        element.points[element.points.length - 1],
        eng.offset,
        eng.extGap,
        eng.extOvershoot,
      );
      nextDraft = pxToWorld(geom.lengthPx, scale).toFixed(scale.precision);
    } else if (eng?.kind === "dimension_angular") {
      const geom = computeAngularDimensionGeometry(
        element.points[0],
        element.points[1],
        element.points[2],
        eng.arcRadius,
        eng.useLargerAngle,
      );
      nextDraft = ((Math.abs(geom.angleRad) * 180) / Math.PI).toFixed(
        clamp(scale.precision, 0, 2),
      );
    }
    initialValueRef.current = nextDraft;
    draftValueRef.current = nextDraft;
    handledRef.current = false;
    setDraftValue(nextDraft);
    setIsInvalid(false);

    const input = inputRef.current;
    if (input) {
      input.focus({ preventScroll: true });
      input.select();
    }
  }, [editingDimensionId]); // eslint-disable-line react-hooks/exhaustive-deps

  const attemptCommit = (rawValue: string, focusCanvas: boolean): boolean => {
    if (
      !element ||
      !isLinearElement(element) ||
      (!isLinearDim && !isAngularDim)
    ) {
      return false;
    }
    return isAngularDim
      ? app.engineering.commitAngularDimensionAngle(element.id, rawValue, {
          focusCanvas,
        })
      : app.engineering.commitLinearDimensionLength(element.id, rawValue, {
          focusCanvas,
        });
  };

  commitOnDismissRef.current = () => {
    if (handledRef.current) {
      return;
    }
    handledRef.current = true;
    const currentValue = draftValueRef.current;
    if (currentValue.trim() === initialValueRef.current.trim()) {
      app.engineering.stopEditingDimension();
      return;
    }
    const ok = attemptCommit(currentValue, false);
    if (!ok) {
      app.engineering.stopEditingDimension();
    }
  };

  useEffect(() => {
    if (!isVisible || !editingDimensionId) {
      return;
    }
    const ownerWindow = app.ownerWindow;
    const handlePointerDownOutside = (event: PointerEvent) => {
      const editorEl = editorRef.current;
      const target = event.target as Node | null;
      if (editorEl && target && editorEl.contains(target)) {
        return;
      }
      commitOnDismissRef.current();
    };
    ownerWindow.addEventListener("pointerdown", handlePointerDownOutside, true);
    return () => {
      ownerWindow.removeEventListener(
        "pointerdown",
        handlePointerDownOutside,
        true,
      );
    };
  }, [app.ownerWindow, isVisible, editingDimensionId]);

  if (!isVisible || !element || !isLinearElement(element)) {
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
      ref={editorRef}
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
        aria-label={
          isAngularDim
            ? t("engineering.editDimensionAngleLabel")
            : t("engineering.editDimensionLengthLabel")
        }
        value={draftValue}
        style={{ width: `${Math.max(4, draftValue.length + 1)}ch` }}
        onChange={(e) => {
          draftValueRef.current = e.target.value;
          setDraftValue(e.target.value);
          if (isInvalid) {
            setIsInvalid(false);
          }
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") {
            e.preventDefault();
            handledRef.current = true;
            const ok = attemptCommit(draftValue, true);
            if (!ok) {
              handledRef.current = false;
              setIsInvalid(true);
            }
          } else if (e.key === "Escape") {
            e.preventDefault();
            handledRef.current = true;
            app.engineering.stopEditingDimension();
            app.focusContainer();
          }
        }}
        onBlur={() => {
          commitOnDismissRef.current();
        }}
      />
      <span className="engineering-dim-editor__unit">
        {isAngularDim ? "°" : scale.unit}
      </span>
    </div>
  );
};
