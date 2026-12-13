import clsx from "clsx";
import { useSyncExternalStore } from "react";

import {
  ENGINEERING_UNITS,
  getNextBalloonNumber,
  type EngineeringGridMode,
  type EngineeringUnit,
} from "@excalidraw/engineering";

import {
  actionSetEngineeringGridMode,
  actionToggleCleanCadPreset,
} from "../../actions";
import { useUIAppState } from "../../context/ui-appState";
import { t } from "../../i18n";
import {
  useApp,
  useExcalidrawActionManager,
  useExcalidrawSetAppState,
} from "../App.context";
import { magnetIcon } from "../icons";

import "./Engineering.scss";

export const EngineeringSidebar = () => {
  const app = useApp();
  const appState = useUIAppState();
  const setAppState = useExcalidrawSetAppState();
  const actionManager = useExcalidrawActionManager();
  const gridSnapOverride = useSyncExternalStore(
    app.engineering.subscribe,
    app.engineering.getGridSnapOverride,
    () => null,
  );
  const isGridSnapping =
    gridSnapOverride ??
    Boolean(app.props.gridModeEnabled ?? appState.gridModeEnabled);

  const gridModes: { value: EngineeringGridMode | "none"; label: string }[] = [
    { value: "none", label: t("engineering.gridBlank") },
    { value: "cartesian", label: t("engineering.gridCartesian") },
    { value: "isometric", label: t("engineering.gridIsometric") },
    { value: "polar", label: t("engineering.gridPolar") },
  ];

  return (
    <div className="engineering-sidebar">
      <div className="engineering-sidebar__section">
        <div className="engineering-sidebar__section-header">
          <span>{t("engineering.draftingMode")}</span>
        </div>
        <div className="engineering-sidebar__control-group">
          <span className="engineering-sidebar__control-label">
            {t("engineering.defaultSloppinessLabel")}
          </span>
          <div
            className="engineering-segmented-control engineering-segmented-control--full"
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
              onClick={() =>
                actionManager.executeAction(
                  actionToggleCleanCadPreset,
                  "ui",
                  false,
                )
              }
              data-testid="engineering-sidebar-sketchy-btn"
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
              onClick={() =>
                actionManager.executeAction(
                  actionToggleCleanCadPreset,
                  "ui",
                  true,
                )
              }
              data-testid="engineering-clean-cad-toggle"
            >
              {t("engineering.cleanCadBadge")}
            </button>
          </div>
        </div>
        <div className="engineering-sidebar__control-group">
          <span className="engineering-sidebar__control-label">
            {t("engineering.gridLabel")}
          </span>
          <div
            className="engineering-segmented-control engineering-segmented-control--full engineering-segmented-control--compact"
            role="radiogroup"
            aria-label={t("engineering.gridLabel")}
          >
            {gridModes.map((mode) => {
              const isActive =
                mode.value === "none"
                  ? !appState.gridModeEnabled
                  : appState.gridModeEnabled &&
                    appState.engineeringGridMode === mode.value;
              return (
                <button
                  key={mode.value}
                  type="button"
                  role="radio"
                  aria-checked={isActive}
                  className={clsx("engineering-segmented-control__btn", {
                    "is-active": isActive,
                  })}
                  onClick={() =>
                    actionManager.executeAction(
                      actionSetEngineeringGridMode,
                      "ui",
                      mode.value,
                    )
                  }
                  data-testid={`engineering-grid-${mode.value}`}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>
          <label className="engineering-sidebar__checkbox-row">
            <input
              type="checkbox"
              checked={isGridSnapping}
              onChange={(e) =>
                app.engineering.setGridSnappingEnabled(e.target.checked)
              }
              data-testid="engineering-grid-snap-checkbox"
            />
            <span
              className="engineering-sidebar__checkbox-icon"
              aria-hidden="true"
            >
              {magnetIcon}
            </span>
            <span>{t("engineering.gridSnappingLabel")}</span>
          </label>
        </div>
      </div>

      <div className="engineering-sidebar__section">
        <div className="engineering-sidebar__section-header">
          <span>{t("engineering.scaleTitle")}</span>
          <button
            type="button"
            className="engineering-sidebar__pill-btn"
            title={t("engineering.calibrateScaleTooltip")}
            onClick={() => app.setActiveTool({ type: "calibrate_scale" })}
            data-testid="engineering-calibrate-scale-btn"
          >
            {t("engineering.calibrateFromCanvas")}
          </button>
        </div>

        <div
          className="engineering-sidebar__info-note"
          role="note"
          data-testid="engineering-scale-info-note"
        >
          <svg
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            aria-hidden="true"
          >
            <circle cx="10" cy="10" r="8" />
            <path d="M10 9v5" strokeLinecap="round" />
            <circle cx="10" cy="6" r="0.8" fill="currentColor" stroke="none" />
          </svg>
          <span>{t("engineering.scaleLinearInfo")}</span>
        </div>

        <div className="engineering-sidebar__scale-grid">
          <label>
            <span>{t("engineering.unitLabel")}</span>
            <select
              value={appState.engineeringScale.unit}
              onChange={(e) =>
                setAppState((prev) => ({
                  engineeringScale: {
                    ...prev.engineeringScale,
                    unit: e.target.value as EngineeringUnit,
                  },
                }))
              }
            >
              {ENGINEERING_UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>{t("engineering.pixelsPerUnit")}</span>
            <input
              type="number"
              min="0.0001"
              step="any"
              value={appState.engineeringScale.pixelsPerUnit}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v) && v > 0) {
                  setAppState((prev) => ({
                    engineeringScale: {
                      ...prev.engineeringScale,
                      pixelsPerUnit: v,
                    },
                  }));
                }
              }}
            />
          </label>
          <label>
            <span>{t("engineering.precision")}</span>
            <select
              value={appState.engineeringScale.precision}
              onChange={(e) =>
                setAppState((prev) => ({
                  engineeringScale: {
                    ...prev.engineeringScale,
                    precision: Number(e.target.value),
                  },
                }))
              }
            >
              {[0, 1, 2, 3, 4].map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="engineering-modal-form__checkbox">
          <input
            type="checkbox"
            checked={appState.engineeringScale.showScaleBar}
            onChange={(e) =>
              setAppState((prev) => ({
                engineeringScale: {
                  ...prev.engineeringScale,
                  showScaleBar: e.target.checked,
                },
              }))
            }
          />
          <span>{t("engineering.showScaleBar")}</span>
        </label>
      </div>

      <div className="engineering-sidebar__section">
        <div className="engineering-sidebar__section-header">
          <span>{t("engineering.balloons")}</span>
        </div>
        <div className="engineering-sidebar__scale-grid">
          <label>
            <span>{t("engineering.balloonPrefixLabel")}</span>
            <input
              type="text"
              value={appState.engineeringBalloonPrefix}
              maxLength={8}
              placeholder="B-"
              onChange={(e) => {
                const nextPrefix = e.target.value;
                setAppState({
                  engineeringBalloonPrefix: nextPrefix,
                  engineeringBalloonCounter: getNextBalloonNumber(
                    app.scene.getNonDeletedElements(),
                    nextPrefix,
                    appState.engineeringBalloonStyle,
                  ),
                });
              }}
            />
          </label>
          <label>
            <span>{t("engineering.balloonNumberLabel")}</span>
            <input
              type="number"
              min={1}
              value={appState.engineeringBalloonCounter}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v) && v >= 1) {
                  setAppState({ engineeringBalloonCounter: Math.floor(v) });
                }
              }}
            />
          </label>
          <label>
            <span>{t("engineering.balloonStyleLabel")}</span>
            <select
              value={appState.engineeringBalloonStyle}
              onChange={(e) => {
                const nextStyle = e.target.value as "numeric" | "alpha";
                setAppState({
                  engineeringBalloonStyle: nextStyle,
                  engineeringBalloonCounter: getNextBalloonNumber(
                    app.scene.getNonDeletedElements(),
                    appState.engineeringBalloonPrefix,
                    nextStyle,
                  ),
                });
              }}
            >
              <option value="numeric">1, 2, 3</option>
              <option value="alpha">A, B, C</option>
            </select>
          </label>
        </div>
      </div>
    </div>
  );
};
