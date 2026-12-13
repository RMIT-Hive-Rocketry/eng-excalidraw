import clsx from "clsx";
import { useSyncExternalStore } from "react";
import { CaptureUpdateAction } from "@excalidraw/history";
import { newElementWith } from "@excalidraw/element";
import { getEngineeringData } from "@excalidraw/engineering";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { t } from "../../i18n";

import "./Engineering.scss";

import type { AppClassProperties, UIAppState } from "../../types";

export const AngularDimensionOptions = ({
  app,
  appState,
  targetElements,
}: {
  app: AppClassProperties;
  appState: UIAppState;
  targetElements: readonly ExcalidrawElement[];
}) => {
  const toolUseLargerAngle = useSyncExternalStore(
    app.engineering.subscribe,
    app.engineering.isAngularUseLargerAngle,
    () => false,
  );

  const selectedAngular = targetElements.flatMap((el) => {
    const eng = getEngineeringData(el);
    return eng?.kind === "dimension_angular" ? [{ element: el, eng }] : [];
  });
  const isToolActive = appState.activeTool.type === "dimension_angular";
  const hasSelection = selectedAngular.length > 0;

  if (!isToolActive && !hasSelection) {
    return null;
  }

  const allLarger =
    hasSelection &&
    selectedAngular.every(({ eng }) => Boolean(eng.useLargerAngle));
  const allSmaller =
    hasSelection && selectedAngular.every(({ eng }) => !eng.useLargerAngle);
  const isSmallerActive = hasSelection ? allSmaller : !toolUseLargerAngle;
  const isLargerActive = hasSelection ? allLarger : toolUseLargerAngle;

  const applyUseLargerAngle = (nextUseLarger: boolean) => {
    if (hasSelection) {
      const updatesById = new Map(
        selectedAngular.map(({ element, eng }) => [element.id, eng]),
      );
      const nextElements = app.scene.getElementsIncludingDeleted().map((el) => {
        const eng = updatesById.get(el.id);
        return eng
          ? newElementWith(el, {
              customData: {
                ...el.customData,
                engineering: {
                  ...eng,
                  useLargerAngle: nextUseLarger,
                },
              },
            })
          : el;
      });
      app.syncActionResult({
        elements: nextElements,
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
    }
    if (isToolActive) {
      app.engineering.setAngularUseLargerAngle(nextUseLarger);
    }
  };

  return (
    <fieldset className="engineering-angular-options">
      <legend>{t("engineering.angleSpanLabel")}</legend>
      <div
        className="engineering-segmented-control engineering-segmented-control--full"
        role="radiogroup"
        aria-label={t("engineering.angleSpanLabel")}
        data-testid="angular-angle-mode-group"
      >
        <button
          type="button"
          role="radio"
          aria-checked={isSmallerActive}
          className={clsx("engineering-segmented-control__btn", {
            "is-active": isSmallerActive,
          })}
          onClick={() => applyUseLargerAngle(false)}
          data-testid="angular-angle-smaller-btn"
        >
          {t("engineering.angleSmaller")}
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={isLargerActive}
          className={clsx("engineering-segmented-control__btn", {
            "is-active": isLargerActive,
          })}
          onClick={() => applyUseLargerAngle(true)}
          data-testid="angular-angle-larger-btn"
        >
          {t("engineering.angleLarger")}
        </button>
      </div>
    </fieldset>
  );
};
