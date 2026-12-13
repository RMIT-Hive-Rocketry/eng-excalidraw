import { useEffect, useRef, useSyncExternalStore } from "react";
import { CaptureUpdateAction } from "@excalidraw/history";
import { getEngineeringData } from "@excalidraw/engineering";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { t } from "../../i18n";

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
  const inputRef = useRef<HTMLInputElement>(null);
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

  const allChecked =
    hasSelection &&
    selectedAngular.every(({ eng }) => Boolean(eng.useLargerAngle));
  const someChecked =
    hasSelection &&
    selectedAngular.some(({ eng }) => Boolean(eng.useLargerAngle));
  const isMixed = hasSelection && someChecked && !allChecked;
  const checked = hasSelection ? allChecked : toolUseLargerAngle;

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.indeterminate = isMixed;
    }
  }, [isMixed]);

  if (!isToolActive && !hasSelection) {
    return null;
  }

  return (
    <fieldset className="engineering-angular-options">
      <legend>{t("toolBar.dimension_angular")}</legend>
      <label className="engineering-angular-options__checkbox">
        <input
          ref={inputRef}
          type="checkbox"
          data-testid="angular-use-larger-angle-checkbox"
          checked={checked}
          onChange={(e) => {
            const nextChecked = e.target.checked;
            if (hasSelection) {
              for (const { element, eng } of selectedAngular) {
                app.scene.mutateElement(element, {
                  customData: {
                    ...element.customData,
                    engineering: {
                      ...eng,
                      useLargerAngle: nextChecked,
                    },
                  },
                });
              }
              app.syncActionResult({
                captureUpdate: CaptureUpdateAction.IMMEDIATELY,
              });
            }
            if (isToolActive) {
              app.engineering.setAngularUseLargerAngle(nextChecked);
            }
          }}
        />
        <span>{t("engineering.useLargerAngleLabel")}</span>
      </label>
    </fieldset>
  );
};
