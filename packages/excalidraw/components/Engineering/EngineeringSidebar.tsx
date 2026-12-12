import clsx from "clsx";
import { useState } from "react";

import {
  DEFAULT_LAYER_ID,
  ENGINEERING_STAMP_PRESETS,
  ENGINEERING_UNITS,
  type EngineeringGridMode,
  type EngineeringLayer,
  type EngineeringUnit,
} from "@excalidraw/engineering";

import {
  actionAssignEngineeringLayer,
  actionDeleteEngineeringLayer,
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
import {
  eyeClosedIcon,
  eyeIcon,
  LockedIcon,
  TrashIcon,
  UnlockedIcon,
} from "../icons";

import "./Engineering.scss";

const LAYER_COLORS = [
  "#2563eb",
  "#dc2626",
  "#0891b2",
  "#d97706",
  "#16a34a",
  "#7c3aed",
];

export const EngineeringSidebar = () => {
  const app = useApp();
  const appState = useUIAppState();
  const setAppState = useExcalidrawSetAppState();
  const actionManager = useExcalidrawActionManager();
  const [newLayerName, setNewLayerName] = useState("");

  const layers = appState.engineeringLayers;
  const activeLayerId = appState.activeEngineeringLayerId;
  const selectedIds = Object.keys(appState.selectedElementIds);

  const updateLayer = (layerId: string, patch: Partial<EngineeringLayer>) => {
    setAppState((prev) => ({
      engineeringLayers: prev.engineeringLayers.map((layer) =>
        layer.id === layerId ? { ...layer, ...patch } : layer,
      ),
    }));
  };

  const handleAddLayer = () => {
    const trimmed = newLayerName.trim();
    if (!trimmed) {
      return;
    }
    const id = `layer-${Date.now().toString(36)}`;
    const color = LAYER_COLORS[layers.length % LAYER_COLORS.length];
    const nextLayer: EngineeringLayer = {
      id,
      name: trimmed.slice(0, 64),
      color,
      visible: true,
      locked: false,
      opacity: 1,
      dimmed: false,
    };
    setAppState((prev) => ({
      engineeringLayers: [...prev.engineeringLayers, nextLayer],
      activeEngineeringLayerId: id,
    }));
    setNewLayerName("");
  };

  const handleDeleteLayer = (layerId: string) => {
    actionManager.executeAction(actionDeleteEngineeringLayer, "ui", layerId);
  };

  const handleAssignSelectionToActiveLayer = () => {
    if (selectedIds.length === 0) {
      return;
    }
    actionManager.executeAction(
      actionAssignEngineeringLayer,
      "ui",
      activeLayerId,
    );
  };

  const gridModes: { value: EngineeringGridMode; label: string }[] = [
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
        <div className="engineering-sidebar__btn-row">
          <button
            type="button"
            className={clsx("engineering-sidebar__pill-btn", {
              "is-active": appState.engineeringCadPresetActive,
            })}
            onClick={() =>
              actionManager.executeAction(actionToggleCleanCadPreset)
            }
            data-testid="engineering-clean-cad-toggle"
          >
            {appState.engineeringCadPresetActive
              ? t("engineering.cleanCadActive")
              : t("engineering.cleanCadEnable")}
          </button>
        </div>
        <div className="engineering-sidebar__btn-row">
          {gridModes.map((mode) => (
            <button
              key={mode.value}
              type="button"
              className={clsx("engineering-sidebar__pill-btn", {
                "is-active":
                  appState.gridModeEnabled &&
                  appState.engineeringGridMode === mode.value,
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
          ))}
        </div>
      </div>

      <div className="engineering-sidebar__section">
        <div className="engineering-sidebar__section-header">
          <span>{t("engineering.layers")}</span>
          <button
            type="button"
            className="engineering-sidebar__pill-btn"
            disabled={selectedIds.length === 0}
            onClick={handleAssignSelectionToActiveLayer}
            data-testid="engineering-assign-layer-btn"
          >
            {t("engineering.assignSelection")}
          </button>
        </div>

        <div className="engineering-sidebar__layer-list">
          {layers.map((layer) => {
            const isActive = layer.id === activeLayerId;
            return (
              <div
                key={layer.id}
                className={clsx("engineering-sidebar__layer-row", {
                  "is-active": isActive,
                })}
                data-testid={`engineering-layer-${layer.id}`}
              >
                <div className="engineering-sidebar__layer-main">
                  <button
                    type="button"
                    className="engineering-sidebar__layer-select"
                    onClick={() =>
                      setAppState({ activeEngineeringLayerId: layer.id })
                    }
                    title={layer.name}
                  >
                    <span
                      className="engineering-sidebar__layer-dot"
                      style={{ backgroundColor: layer.color }}
                    />
                    <span className="engineering-sidebar__layer-name">
                      {layer.name}
                    </span>
                  </button>

                  <button
                    type="button"
                    className={clsx("engineering-sidebar__icon-btn", {
                      "is-on": !layer.visible,
                    })}
                    title={
                      layer.visible
                        ? t("engineering.hideLayer")
                        : t("engineering.showLayer")
                    }
                    aria-label={`${layer.visible ? "Hide" : "Show"} ${
                      layer.name
                    }`}
                    onClick={() =>
                      updateLayer(layer.id, { visible: !layer.visible })
                    }
                  >
                    {layer.visible ? eyeIcon : eyeClosedIcon}
                  </button>

                  <button
                    type="button"
                    className={clsx("engineering-sidebar__icon-btn", {
                      "is-on": layer.locked,
                    })}
                    title={
                      layer.locked
                        ? t("engineering.unlockLayer")
                        : t("engineering.lockLayer")
                    }
                    aria-label={`${layer.locked ? "Unlock" : "Lock"} ${
                      layer.name
                    }`}
                    onClick={() =>
                      updateLayer(layer.id, { locked: !layer.locked })
                    }
                  >
                    {layer.locked ? LockedIcon : UnlockedIcon}
                  </button>

                  <button
                    type="button"
                    className={clsx(
                      "engineering-sidebar__icon-btn",
                      "engineering-sidebar__dim-badge",
                      { "is-on": layer.dimmed },
                    )}
                    title={t("engineering.dimLayer")}
                    aria-label={`Dim ${layer.name}`}
                    onClick={() =>
                      updateLayer(layer.id, { dimmed: !layer.dimmed })
                    }
                  >
                    DIM
                  </button>

                  {layer.id !== DEFAULT_LAYER_ID && (
                    <button
                      type="button"
                      className="engineering-sidebar__icon-btn"
                      title={t("engineering.deleteLayer")}
                      aria-label={`Delete ${layer.name}`}
                      onClick={() => handleDeleteLayer(layer.id)}
                    >
                      {TrashIcon}
                    </button>
                  )}
                </div>

                <div className="engineering-sidebar__layer-controls">
                  <span>{Math.round(layer.opacity * 100)}%</span>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    step={5}
                    value={Math.round(layer.opacity * 100)}
                    aria-label={`${layer.name} opacity`}
                    onChange={(e) =>
                      updateLayer(layer.id, {
                        opacity: Number(e.target.value) / 100,
                      })
                    }
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="engineering-sidebar__add-row">
          <input
            type="text"
            value={newLayerName}
            placeholder={t("engineering.newLayerPlaceholder")}
            onChange={(e) => setNewLayerName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                handleAddLayer();
              }
            }}
          />
          <button
            type="button"
            className="engineering-sidebar__pill-btn"
            onClick={handleAddLayer}
          >
            {t("engineering.addLayer")}
          </button>
        </div>
      </div>

      <div className="engineering-sidebar__section">
        <div className="engineering-sidebar__section-header">
          <span>{t("engineering.scaleTitle")}</span>
          <button
            type="button"
            className="engineering-sidebar__pill-btn"
            onClick={() => app.setActiveTool({ type: "calibrate_scale" })}
            data-testid="engineering-calibrate-scale-btn"
          >
            {t("engineering.calibrateFromCanvas")}
          </button>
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
          <span>{t("engineering.balloonsAndStamps")}</span>
        </div>
        <div className="engineering-sidebar__scale-grid">
          <label>
            <span>{t("engineering.balloonPrefixLabel")}</span>
            <input
              type="text"
              value={appState.engineeringBalloonPrefix}
              maxLength={8}
              placeholder="B-"
              onChange={(e) =>
                setAppState({ engineeringBalloonPrefix: e.target.value })
              }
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
              onChange={(e) =>
                setAppState({
                  engineeringBalloonStyle: e.target.value as
                    | "numeric"
                    | "alpha",
                })
              }
            >
              <option value="numeric">1, 2, 3</option>
              <option value="alpha">A, B, C</option>
            </select>
          </label>
        </div>

        <div className="engineering-sidebar__btn-row">
          {ENGINEERING_STAMP_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={clsx("engineering-sidebar__pill-btn", {
                "is-active": appState.engineeringStampPreset === preset.id,
              })}
              onClick={() => {
                setAppState({ engineeringStampPreset: preset.id });
                app.setActiveTool({ type: "stamp" });
              }}
              style={{
                borderColor: preset.strokeColor,
                color:
                  appState.engineeringStampPreset === preset.id
                    ? "#fff"
                    : preset.strokeColor,
                backgroundColor:
                  appState.engineeringStampPreset === preset.id
                    ? preset.strokeColor
                    : undefined,
              }}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
