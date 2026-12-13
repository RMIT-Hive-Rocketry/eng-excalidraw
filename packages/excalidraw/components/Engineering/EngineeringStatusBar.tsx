import clsx from "clsx";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";

import { DEFAULT_SIDEBAR, ENGINEERING_SIDEBAR_TAB } from "@excalidraw/common";

import { formatCursorCoords } from "@excalidraw/engineering";

import type { DrawingScaleConfig } from "@excalidraw/engineering";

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

/**
 * Renders the live cursor (X, Y) coordinate readout in the active scale units.
 *
 * Updates the underlying <span>'s textContent imperatively inside a useEffect
 * instead of subscribing via useSyncExternalStore so every pointermove does not
 * schedule a React re-render. Writes are skipped when the formatted string is
 * unchanged, the JSX <span> is kept empty so parent re-renders never overwrite
 * the imperatively managed DOM text, and changes to `scale` explicitly re-sync
 * the readout without requiring cursor movement.
 */
const CursorCoordsReadout = ({ scale }: { scale: DrawingScaleConfig }) => {
  const app = useApp();
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const scaleRef = useRef(scale);
  const lastTextRef = useRef<string | null>(null);
  scaleRef.current = scale;

  const syncText = useCallback(() => {
    const el = spanRef.current;
    if (!el) {
      return;
    }
    const nextText = formatCursorCoords(
      app.engineering.getCursorScenePos(),
      scaleRef.current,
    );
    if (nextText !== lastTextRef.current) {
      lastTextRef.current = nextText;
      el.textContent = nextText;
    }
  }, [app]);

  useEffect(() => {
    syncText();
    return app.engineering.subscribeCursor(syncText);
  }, [app, syncText]);

  useEffect(() => {
    syncText();
  }, [scale, syncText]);

  return (
    <span
      ref={spanRef}
      className="engineering-status-bar__coords"
      data-testid="engineering-status-cursor-coords"
      aria-label={t("engineering.cursorCoordsLabel")}
      title={t("engineering.cursorCoordsLabel")}
    />
  );
};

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
  const gridSnapOverride = useSyncExternalStore(
    app.engineering.subscribe,
    app.engineering.getGridSnapOverride,
    () => null,
  );
  const isGridSnapping =
    gridSnapOverride ??
    Boolean(app.props.gridModeEnabled ?? appState.gridModeEnabled);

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
        className="engineering-status-bar__group"
        data-testid="engineering-status-grid-control"
      >
        <span className="engineering-status-bar__label">
          {t("engineering.gridLabel")}:
        </span>
        <EngineeringGridModeControl
          gridModeEnabled={appState.gridModeEnabled}
          engineeringGridMode={appState.engineeringGridMode}
          actionManager={actionManager}
          testIdPrefix="engineering-status-grid"
          showButtonTitles
        />
        <button
          type="button"
          className={clsx("engineering-status-bar__icon-btn", {
            "is-active": isGridSnapping,
          })}
          aria-pressed={isGridSnapping}
          aria-label={t("engineering.gridSnappingLabel")}
          title={
            isGridSnapping
              ? t("engineering.gridSnappingDisable")
              : t("engineering.gridSnappingEnable")
          }
          onClick={() =>
            app.engineering.setGridSnappingEnabled(!isGridSnapping)
          }
          data-testid="engineering-status-grid-snap-btn"
        >
          {magnetIcon}
        </button>
      </div>
      <span className="engineering-status-bar__divider" />
      <div
        className="engineering-status-bar__sloppiness"
        data-testid="engineering-status-cad-control"
      >
        <span className="engineering-status-bar__label">
          {t("engineering.defaultSloppinessLabel")}:
        </span>
        <EngineeringSloppinessControl
          cadPresetActive={appState.engineeringCadPresetActive}
          actionManager={actionManager}
          sketchyTestId="engineering-status-sketchy-btn"
          cadTestId="engineering-status-cad-btn"
          buttonTitle={t("engineering.toggleCadPreset")}
        />
      </div>
      <span className="engineering-status-bar__divider" />
      <CursorCoordsReadout scale={appState.engineeringScale} />
    </div>
  );
};
