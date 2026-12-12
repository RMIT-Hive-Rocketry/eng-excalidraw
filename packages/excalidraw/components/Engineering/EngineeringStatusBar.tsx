import clsx from "clsx";

import { DEFAULT_SIDEBAR, ENGINEERING_SIDEBAR_TAB } from "@excalidraw/common";
import { getLayerMap } from "@excalidraw/engineering";

import { actionToggleCleanCadPreset } from "../../actions";
import { useUIAppState } from "../../context/ui-appState";
import { t } from "../../i18n";
import {
  useExcalidrawActionManager,
  useExcalidrawSetAppState,
} from "../App.context";

import "./Engineering.scss";

export const EngineeringStatusBar = () => {
  const appState = useUIAppState();
  const setAppState = useExcalidrawSetAppState();
  const actionManager = useExcalidrawActionManager();

  const layerMap = getLayerMap(appState.engineeringLayers);
  const activeLayer =
    layerMap.get(appState.activeEngineeringLayerId) ??
    appState.engineeringLayers[0];

  return (
    <div
      className="engineering-status-bar"
      data-testid="engineering-status-bar"
    >
      {activeLayer && (
        <button
          type="button"
          className="engineering-status-bar__chip"
          title={t("engineering.openEngineeringPanel")}
          onClick={() =>
            setAppState({
              openSidebar: {
                name: DEFAULT_SIDEBAR.name,
                tab: ENGINEERING_SIDEBAR_TAB,
              },
            })
          }
          data-testid="engineering-status-layer-btn"
        >
          <span
            className="engineering-status-bar__dot"
            style={{ backgroundColor: activeLayer.color }}
          />
          <span>{activeLayer.name}</span>
        </button>
      )}
      <span className="engineering-status-bar__divider" />
      <button
        type="button"
        className="engineering-status-bar__chip"
        title={t("engineering.scaleTitle")}
        onClick={() =>
          setAppState({
            openSidebar: {
              name: DEFAULT_SIDEBAR.name,
              tab: ENGINEERING_SIDEBAR_TAB,
            },
          })
        }
        data-testid="engineering-status-scale-btn"
      >
        {appState.engineeringScale.pixelsPerUnit === 1
          ? `1:1 ${appState.engineeringScale.unit}`
          : `${appState.engineeringScale.pixelsPerUnit.toFixed(1)} px/${
              appState.engineeringScale.unit
            }`}
      </button>
      <span className="engineering-status-bar__divider" />
      <button
        type="button"
        className={clsx("engineering-status-bar__chip", {
          "is-active": appState.engineeringCadPresetActive,
        })}
        title={t("engineering.toggleCadPreset")}
        onClick={() => actionManager.executeAction(actionToggleCleanCadPreset)}
        data-testid="engineering-status-cad-btn"
      >
        {appState.engineeringCadPresetActive
          ? t("engineering.cleanCadBadge")
          : t("engineering.sketchyBadge")}
      </button>
    </div>
  );
};
