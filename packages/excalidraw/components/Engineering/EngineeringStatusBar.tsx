import clsx from "clsx";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";

import { DEFAULT_SIDEBAR, ENGINEERING_SIDEBAR_TAB } from "@excalidraw/common";

import { formatCursorCoords } from "@excalidraw/engineering";

import type { Theme } from "@excalidraw/element/types";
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

const DEFAULT_COORDS_WIDTH = 168;
const DEFAULT_COORDS_HEIGHT = 24;

/**
 * Renders the live cursor (X, Y) coordinate readout in the active scale units.
 *
 * WORKAROUND (standalone <canvas> instead of a DOM <span>):
 * Blink performance traces (`trace2.json`) showed that even when mutating a
 * single persistent Text node inside a `contain: strict` fixed-size <span>,
 * placing it inside the flex `.engineering-status-bar` caused Blink's relayout
 * boundary check to fail and bubble `InvalidateLayout` to `#document` (~14
 * dirty nodes per animation frame). Drawing onto a dedicated `10.5rem x 1.5rem`
 * <canvas> avoids all DOM layout, style recalculation, and layerization on
 * cursor moves while keeping the readout docked inside the status bar and
 * without triggering full-screen `renderInteractiveScene` redraws.
 *
 * Updates are coalesced to one draw per animation frame via
 * `app.ownerWindow.requestAnimationFrame`, redundant writes with identical
 * formatted text are skipped, `getComputedStyle` runs only on mount and `theme`
 * changes (never on `pointermove`), and `scale` changes cancel any pending
 * frame and redraw synchronously.
 */
const CursorCoordsReadout = ({
  scale,
  theme,
}: {
  scale: DrawingScaleConfig;
  theme: Theme;
}) => {
  const app = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const styleRef = useRef<{ width: number; height: number } | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const scaleRef = useRef(scale);
  const lastTextRef = useRef<string | null>(null);
  scaleRef.current = scale;

  const drawText = useCallback(() => {
    const canvas = canvasRef.current;
    const style = styleRef.current;
    if (!canvas || !style) {
      return;
    }
    const nextText = formatCursorCoords(
      app.engineering.getCursorScenePos(),
      scaleRef.current,
    );
    if (nextText === lastTextRef.current) {
      return;
    }
    const ctx = ctxRef.current ?? canvas.getContext("2d");
    if (!ctx) {
      return;
    }
    ctxRef.current = ctx;
    lastTextRef.current = nextText;
    ctx.clearRect(0, 0, style.width, style.height);
    ctx.fillText(nextText, style.width / 2, style.height / 2 + 0.5);
  }, [app]);

  const syncCanvasStyleAndDraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const win = app.ownerWindow;
    const computed = win.getComputedStyle(canvas);
    const cssWidth = parseFloat(computed.width) || DEFAULT_COORDS_WIDTH;
    const cssHeight = parseFloat(computed.height) || DEFAULT_COORDS_HEIGHT;
    const dpr = Math.max(1, win.devicePixelRatio || 1);
    const pixelWidth = Math.round(cssWidth * dpr);
    const pixelHeight = Math.round(cssHeight * dpr);

    if (canvas.width !== pixelWidth) {
      canvas.width = pixelWidth;
    }
    if (canvas.height !== pixelHeight) {
      canvas.height = pixelHeight;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }
    ctxRef.current = ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = `${computed.fontWeight || "500"} ${
      computed.fontSize || "11.52px"
    } ${computed.fontFamily || "sans-serif"}`;
    ctx.fillStyle = computed.color || "#6b7280";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    styleRef.current = { width: cssWidth, height: cssHeight };
    lastTextRef.current = null;
    drawText();
  }, [app, drawText]);

  const flushPendingDraw = useCallback(() => {
    rafIdRef.current = null;
    drawText();
  }, [drawText]);

  const scheduleDraw = useCallback(() => {
    if (rafIdRef.current !== null) {
      return;
    }
    rafIdRef.current = app.ownerWindow.requestAnimationFrame(flushPendingDraw);
  }, [app, flushPendingDraw]);

  useEffect(() => {
    if (rafIdRef.current !== null) {
      app.ownerWindow.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    syncCanvasStyleAndDraw();
  }, [app, theme, syncCanvasStyleAndDraw]);

  useEffect(() => {
    const unsubscribe = app.engineering.subscribeCursor(scheduleDraw);
    return () => {
      unsubscribe();
      if (rafIdRef.current !== null) {
        app.ownerWindow.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [app, scheduleDraw]);

  useEffect(() => {
    if (rafIdRef.current !== null) {
      app.ownerWindow.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    drawText();
  }, [app, scale, drawText]);

  return (
    <canvas
      ref={canvasRef}
      className="engineering-status-bar__coords"
      data-testid="engineering-status-cursor-coords"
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
      <CursorCoordsReadout
        scale={appState.engineeringScale}
        theme={appState.theme}
      />
    </div>
  );
};
