import { useSyncExternalStore } from "react";

import {
  ENGINEERING_UNITS,
  getNextBalloonNumber,
  type EngineeringUnit,
} from "@excalidraw/engineering";

import { useUIAppState } from "../../context/ui-appState";
import { t } from "../../i18n";
import {
  useApp,
  useExcalidrawActionManager,
  useExcalidrawSetAppState,
} from "../App.context";
import { magnetIcon } from "../icons";

import {
  EngineeringGridModeControl,
  EngineeringSloppinessControl,
} from "./EngineeringControls";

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
          <EngineeringSloppinessControl
            cadPresetActive={appState.engineeringCadPresetActive}
            actionManager={actionManager}
            fullWidth
            sketchyTestId="engineering-sidebar-sketchy-btn"
            cadTestId="engineering-clean-cad-toggle"
          />
        </div>
        <div className="engineering-sidebar__control-group">
          <span className="engineering-sidebar__control-label">
            {t("engineering.gridLabel")}
          </span>
          <EngineeringGridModeControl
            gridModeEnabled={appState.gridModeEnabled}
            engineeringGridMode={appState.engineeringGridMode}
            actionManager={actionManager}
            fullWidth
            testIdPrefix="engineering-grid"
          />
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
