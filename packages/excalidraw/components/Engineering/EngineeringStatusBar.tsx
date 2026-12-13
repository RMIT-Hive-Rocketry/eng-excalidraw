import clsx from "clsx";

import { useSyncExternalStore } from "react";

import { DEFAULT_SIDEBAR, ENGINEERING_SIDEBAR_TAB } from "@excalidraw/common";

import { actionToggleCleanCadPreset } from "../../actions";
import { useUIAppState } from "../../context/ui-appState";
import { t } from "../../i18n";
import {
  useApp,
  useExcalidrawActionManager,
  useExcalidrawSetAppState,
} from "../App.context";

import "./Engineering.scss";

export const EngineeringStatusBar = () => {
  const app = useApp();
  const appState = useUIAppState();
  const setAppState = useExcalidrawSetAppState();
  const actionManager = useExcalidrawActionManager();
  const isScaleFlashing = useSyncExternalStore(
    app.engineering.subscribe,
    app.engineering.isScaleBoxFlashing,
  );
  const scaleFlashToken = useSyncExternalStore(
    app.engineering.subscribe,
    app.engineering.getScaleFlashToken,
  );

  const scaleLabel =
    appState.engineeringScale.pixelsPerUnit === 1 &&
    appState.engineeringScale.unit === "px"
      ? "Scale: 1:1 px"
      : `Scale: ${appState.engineeringScale.pixelsPerUnit.toFixed(1)}px/${
          appState.engineeringScale.unit
        }`;

  return (
    <div
      className="engineering-status-bar"
      data-testid="engineering-status-bar"
    >
      <button
        type="button"
        className={clsx("engineering-status-bar__chip", {
          "is-flashing": isScaleFlashing,
        })}
        title={t("engineering.calibrateScaleTooltip")}
        onClick={() => {
          app.engineering.clearScaleBoxFlash();
          setAppState({
            openSidebar: {
              name: DEFAULT_SIDEBAR.name,
              tab: ENGINEERING_SIDEBAR_TAB,
            },
          });
        }}
        data-flash-token={scaleFlashToken}
        data-testid="engineering-status-scale-btn"
      >
        {scaleLabel}
      </button>
      <span className="engineering-status-bar__divider" />
      <div
        className="engineering-status-bar__sloppiness"
        data-testid="engineering-status-cad-control"
      >
        <span className="engineering-status-bar__label">
          {t("engineering.defaultSloppinessLabel")}:
        </span>
        <div
          className="engineering-segmented-control"
          role="radiogroup"
          aria-label={t("engineering.defaultSloppinessLabel")}
        >
          <button
            type="button"
            role="radio"
            aria-checked={!appState.engineeringCadPresetActive}
            className={clsx("engineering-segmented-control__btn", {
              "is-active": !appState.engineeringCadPresetActive,
            })}
            title={t("engineering.toggleCadPreset")}
            onClick={() =>
              actionManager.executeAction(
                actionToggleCleanCadPreset,
                "ui",
                false,
              )
            }
            data-testid="engineering-status-sketchy-btn"
          >
            {t("engineering.sketchyBadge")}
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={appState.engineeringCadPresetActive}
            className={clsx("engineering-segmented-control__btn", {
              "is-active": appState.engineeringCadPresetActive,
            })}
            title={t("engineering.toggleCadPreset")}
            onClick={() =>
              actionManager.executeAction(
                actionToggleCleanCadPreset,
                "ui",
                true,
              )
            }
            data-testid="engineering-status-cad-btn"
          >
            {t("engineering.cleanCadBadge")}
          </button>
        </div>
      </div>
    </div>
  );
};
