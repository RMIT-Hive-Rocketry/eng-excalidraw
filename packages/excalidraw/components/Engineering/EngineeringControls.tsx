import clsx from "clsx";

import type { EngineeringGridMode } from "@excalidraw/engineering";

import {
  actionSetEngineeringGridMode,
  actionToggleCleanCadPreset,
} from "../../actions";
import { t } from "../../i18n";

import "./Engineering.scss";

import type { ActionManager } from "../../actions/manager";

export const EngineeringSloppinessControl = ({
  cadPresetActive,
  actionManager,
  fullWidth = false,
  sketchyTestId,
  cadTestId,
  buttonTitle,
}: {
  cadPresetActive: boolean;
  actionManager: ActionManager;
  fullWidth?: boolean;
  sketchyTestId: string;
  cadTestId: string;
  buttonTitle?: string;
}) => (
  <div
    className={clsx("engineering-segmented-control", {
      "engineering-segmented-control--full": fullWidth,
    })}
    role="radiogroup"
    aria-label={t("engineering.defaultSloppinessLabel")}
  >
    <button
      type="button"
      role="radio"
      aria-checked={!cadPresetActive}
      className={clsx("engineering-segmented-control__btn", {
        "is-active": !cadPresetActive,
      })}
      title={buttonTitle}
      onClick={() =>
        actionManager.executeAction(actionToggleCleanCadPreset, "ui", false)
      }
      data-testid={sketchyTestId}
    >
      {t("engineering.sketchyBadge")}
    </button>
    <button
      type="button"
      role="radio"
      aria-checked={cadPresetActive}
      className={clsx("engineering-segmented-control__btn", {
        "is-active": cadPresetActive,
      })}
      title={buttonTitle}
      onClick={() =>
        actionManager.executeAction(actionToggleCleanCadPreset, "ui", true)
      }
      data-testid={cadTestId}
    >
      {t("engineering.cleanCadBadge")}
    </button>
  </div>
);

export const EngineeringGridModeControl = ({
  gridModeEnabled,
  engineeringGridMode,
  actionManager,
  fullWidth = false,
  testIdPrefix,
  showButtonTitles = false,
}: {
  gridModeEnabled: boolean;
  engineeringGridMode: EngineeringGridMode;
  actionManager: ActionManager;
  fullWidth?: boolean;
  testIdPrefix: string;
  showButtonTitles?: boolean;
}) => {
  const gridModes: { value: EngineeringGridMode | "none"; label: string }[] = [
    { value: "none", label: t("engineering.gridBlank") },
    { value: "cartesian", label: t("engineering.gridCartesian") },
    { value: "isometric", label: t("engineering.gridIsometric") },
    { value: "polar", label: t("engineering.gridPolar") },
  ];

  return (
    <div
      className={clsx(
        "engineering-segmented-control",
        "engineering-segmented-control--compact",
        { "engineering-segmented-control--full": fullWidth },
      )}
      role="radiogroup"
      aria-label={t("engineering.gridLabel")}
    >
      {gridModes.map((mode) => {
        const isActive =
          mode.value === "none"
            ? !gridModeEnabled
            : gridModeEnabled && engineeringGridMode === mode.value;
        return (
          <button
            key={mode.value}
            type="button"
            role="radio"
            aria-checked={isActive}
            className={clsx("engineering-segmented-control__btn", {
              "is-active": isActive,
            })}
            title={showButtonTitles ? mode.label : undefined}
            onClick={() =>
              actionManager.executeAction(
                actionSetEngineeringGridMode,
                "ui",
                mode.value,
              )
            }
            data-testid={`${testIdPrefix}-${mode.value}`}
          >
            {mode.label}
          </button>
        );
      })}
    </div>
  );
};
