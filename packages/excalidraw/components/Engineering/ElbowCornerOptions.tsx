import clsx from "clsx";
import { useSyncExternalStore } from "react";
import { ARROW_TYPE } from "@excalidraw/common";
import { CaptureUpdateAction } from "@excalidraw/history";
import { isElbowArrow, newElementWith } from "@excalidraw/element";
import {
  getEngineeringData,
  isSharpElbowElement,
} from "@excalidraw/engineering";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { t } from "../../i18n";

import { updateElementsImmutably } from "./immutableUpdate";

import "./Engineering.scss";

import type { AppClassProperties, UIAppState } from "../../types";

const updateElementSharpElbow = (
  el: ExcalidrawElement,
  nextSharp: boolean,
): ExcalidrawElement => {
  const eng = getEngineeringData(el);
  if (eng?.kind === "wire") {
    return newElementWith(el, {
      customData: {
        ...el.customData,
        engineering: nextSharp
          ? { kind: "wire" as const, sharpElbow: true }
          : { kind: "wire" as const },
      },
    });
  }

  if (eng && eng.kind !== "elbow_style") {
    return el;
  }

  if (nextSharp) {
    return newElementWith(el, {
      customData: {
        ...el.customData,
        engineering: {
          kind: "elbow_style" as const,
          sharpElbow: true,
        },
      },
    });
  }

  if (!el.customData || !("engineering" in el.customData)) {
    return el;
  }

  const nextCustomData = { ...el.customData };
  delete nextCustomData.engineering;
  return newElementWith(el, {
    customData:
      Object.keys(nextCustomData).length > 0 ? nextCustomData : undefined,
  });
};

/**
 * Left-panel segmented control to toggle Rounded vs Sharp (90°) corners
 * on elbow arrows and wires/pipes.
 */
export const ElbowCornerOptions = ({
  app,
  appState,
  targetElements,
}: {
  app: AppClassProperties;
  appState: UIAppState;
  targetElements: readonly ExcalidrawElement[];
}) => {
  const wireSharp = useSyncExternalStore(
    app.engineering.subscribe,
    app.engineering.isWireElbowSharpCorners,
    () => true,
  );
  const arrowSharp = useSyncExternalStore(
    app.engineering.subscribe,
    app.engineering.isArrowElbowSharpCorners,
    () => false,
  );

  const selectedElbows = targetElements.filter((el) => isElbowArrow(el));
  const hasSelection = selectedElbows.length > 0;
  const isToolActive =
    (appState.activeTool.type === "arrow" ||
      appState.activeTool.type === "wire") &&
    appState.currentItemArrowType === ARROW_TYPE.elbow;

  if (!hasSelection && !isToolActive) {
    return null;
  }

  const allSharp =
    hasSelection && selectedElbows.every((el) => isSharpElbowElement(el));
  const allRounded =
    hasSelection && selectedElbows.every((el) => !isSharpElbowElement(el));
  const toolSharp =
    appState.activeTool.type === "wire" ? wireSharp : arrowSharp;

  const isRoundedActive = hasSelection ? allRounded : !toolSharp;
  const isSharpActive = hasSelection ? allSharp : toolSharp;

  const applySharpCorners = (nextSharp: boolean) => {
    if (hasSelection) {
      const selectedIds = new Set(selectedElbows.map((el) => el.id));
      updateElementsImmutably(
        app,
        (el) =>
          selectedIds.has(el.id) ? updateElementSharpElbow(el, nextSharp) : el,
        CaptureUpdateAction.IMMEDIATELY,
      );
    }
    if (isToolActive) {
      app.engineering.setElbowSharpCorners(nextSharp, appState.activeTool.type);
    }
  };

  return (
    <fieldset className="engineering-elbow-corner-options">
      <legend>{t("engineering.elbowCornersLabel")}</legend>
      <div
        className="engineering-segmented-control engineering-segmented-control--full"
        role="radiogroup"
        aria-label={t("engineering.elbowCornersLabel")}
        data-testid="elbow-corners-mode-group"
      >
        <button
          type="button"
          role="radio"
          aria-checked={isRoundedActive}
          className={clsx("engineering-segmented-control__btn", {
            "is-active": isRoundedActive,
          })}
          onClick={() => applySharpCorners(false)}
          data-testid="elbow-corners-rounded-btn"
        >
          {t("engineering.elbowCornersRounded")}
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={isSharpActive}
          className={clsx("engineering-segmented-control__btn", {
            "is-active": isSharpActive,
          })}
          onClick={() => applySharpCorners(true)}
          data-testid="elbow-corners-sharp-btn"
        >
          {t("engineering.elbowCornersSharp")}
        </button>
      </div>
    </fieldset>
  );
};
