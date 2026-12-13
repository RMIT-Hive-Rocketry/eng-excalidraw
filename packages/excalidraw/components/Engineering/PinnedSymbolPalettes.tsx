import clsx from "clsx";
import { useLayoutEffect, useState, useSyncExternalStore } from "react";

import { getElectricalSymbols, PID_SYMBOLS } from "@excalidraw/engineering";

import { trackEvent } from "../../analytics";
import { t } from "../../i18n";
import { Island } from "../Island";
import {
  ElectricalSymbolIcon,
  PidLabelIcon,
  PidSymbolIcon,
  PinIcon,
} from "../icons";
import { isToolButtonDisabled } from "../toolButtons";

import {
  ElectricalStandardToggle,
  getElectricalSymbolIcons,
  PID_SYMBOL_ICONS,
} from "./EngineeringToolsDropdown";

import "./Engineering.scss";

import type { JSX, RefObject } from "react";

import type { AppClassProperties, UIAppState } from "../../types";
import type { EngineeringSymbolPalette } from "../App.engineering";

export type PinnedPalettesPlacement = "top" | "side";

export const PINNED_PALETTE_WIDTH_PX = 160;
export const PINNED_PALETTE_GAP_PX = 8;
export const PINNED_PALETTE_TOOLBAR_GAP_PX = 8;
export const PINNED_PALETTE_EDGE_CLEARANCE_PX = 12;

export interface LayoutRectLike {
  left: number;
  right: number;
  width: number;
}

export const shouldDockPinnedPalettesToSide = ({
  columnsRect,
  toolbarRect,
  topRightItemRects,
  paletteCount,
  isRTL = false,
}: {
  columnsRect: LayoutRectLike;
  toolbarRect: LayoutRectLike;
  topRightItemRects: readonly LayoutRectLike[];
  paletteCount: number;
  isRTL?: boolean;
}): boolean => {
  if (paletteCount <= 0 || columnsRect.width <= 0 || toolbarRect.width <= 0) {
    return false;
  }

  const neededWidth =
    paletteCount * PINNED_PALETTE_WIDTH_PX +
    Math.max(0, paletteCount - 1) * PINNED_PALETTE_GAP_PX +
    PINNED_PALETTE_TOOLBAR_GAP_PX +
    PINNED_PALETTE_EDGE_CLEARANCE_PX;

  const visibleItems = topRightItemRects.filter((rect) => rect.width > 0);
  const availableSpace = isRTL
    ? toolbarRect.left -
      (visibleItems.length > 0
        ? Math.max(columnsRect.left, ...visibleItems.map((rect) => rect.right))
        : columnsRect.left)
    : (visibleItems.length > 0
        ? Math.min(columnsRect.right, ...visibleItems.map((rect) => rect.left))
        : columnsRect.right) - toolbarRect.right;

  return availableSpace < neededWidth;
};

export const usePinnedPalettesPlacement = (
  columnsRef: RefObject<HTMLElement | null>,
  paletteCount: number,
  enabled: boolean,
  layoutKey: unknown,
): PinnedPalettesPlacement => {
  const [placement, setPlacement] = useState<PinnedPalettesPlacement>("top");

  useLayoutEffect(() => {
    const columns = columnsRef.current;
    if (!enabled || paletteCount <= 0 || !columns) {
      setPlacement((prev) => (prev === "top" ? prev : "top"));
      return;
    }

    const toolbar = columns.querySelector<HTMLElement>(
      ".exc-region-top-center .App-toolbar-container",
    );
    if (!toolbar) {
      setPlacement((prev) => (prev === "top" ? prev : "top"));
      return;
    }

    const topRightContent = columns.querySelector<HTMLElement>(
      ".exc-region-top-right-content",
    );
    const doc = columns.ownerDocument;
    const win = doc.defaultView;

    const measure = () => {
      const topRightItemRects = topRightContent
        ? Array.from(topRightContent.children).map((child) =>
            child.getBoundingClientRect(),
          )
        : [];
      const next: PinnedPalettesPlacement = shouldDockPinnedPalettesToSide({
        columnsRect: columns.getBoundingClientRect(),
        toolbarRect: toolbar.getBoundingClientRect(),
        topRightItemRects,
        paletteCount,
        isRTL: doc.documentElement.dir === "rtl",
      })
        ? "side"
        : "top";

      setPlacement((prev) => (prev === next ? prev : next));
    };

    measure();

    const ResizeObserver = win?.ResizeObserver;
    const observer = ResizeObserver ? new ResizeObserver(measure) : null;
    if (observer) {
      observer.observe(columns);
      observer.observe(toolbar);
      if (topRightContent) {
        observer.observe(topRightContent);
      }
    }

    win?.addEventListener("resize", measure);

    return () => {
      observer?.disconnect();
      win?.removeEventListener("resize", measure);
    };
  }, [columnsRef, paletteCount, enabled, layoutKey]);

  return placement;
};

const PinnedPaletteCard = <TId extends string>({
  palette,
  title,
  headerIcon,
  headerActions,
  headerExtra,
  symbols,
  icons,
  activeTool,
  selectedSymbolId,
  disabled,
  toolIsActive,
  onSelectSymbol,
  onUnpin,
}: {
  palette: EngineeringSymbolPalette;
  title: string;
  headerIcon: JSX.Element;
  headerActions?: JSX.Element;
  headerExtra?: JSX.Element;
  symbols: readonly { id: TId; label: string }[];
  icons: Record<TId, JSX.Element>;
  activeTool: UIAppState["activeTool"];
  selectedSymbolId: TId | null;
  disabled: boolean;
  toolIsActive: boolean;
  onSelectSymbol: (id: TId) => void;
  onUnpin: () => void;
}) => {
  const [hoveredLabel, setHoveredLabel] = useState<string | null>(null);
  const activeLabel =
    toolIsActive && selectedSymbolId
      ? symbols.find((s) => s.id === selectedSymbolId)?.label ?? null
      : null;

  return (
    <Island className="engineering-pinned-palette" padding={2}>
      <div
        className="engineering-pinned-palette__inner"
        data-testid={`pinned-palette-${palette}`}
      >
        <div className="engineering-pinned-palette__header">
          <span className="engineering-pinned-palette__title">
            <span className="engineering-pinned-palette__title-icon">
              {headerIcon}
            </span>
            <span>{title}</span>
          </span>
          <div className="engineering-pinned-palette__actions">
            {headerActions}
            <button
              type="button"
              className="engineering-pinned-palette__unpin is-pinned"
              title={t("engineering.unpinPalette")}
              aria-label={t("engineering.unpinPalette")}
              data-testid={`pinned-palette-${palette}-unpin`}
              onClick={onUnpin}
            >
              {PinIcon}
            </button>
          </div>
        </div>
        {headerExtra}
        <div className="engineering-pinned-palette__grid">
          {symbols.map((sym) => {
            const isSelected = toolIsActive && selectedSymbolId === sym.id;
            return (
              <button
                key={sym.id}
                type="button"
                className={clsx("engineering-pinned-palette__item", {
                  "is-selected": isSelected,
                })}
                title={sym.label}
                aria-label={sym.label}
                aria-pressed={isSelected}
                data-testid={`pinned-${palette}-${sym.id}`}
                disabled={disabled}
                onMouseEnter={() => setHoveredLabel(sym.label)}
                onMouseLeave={() => setHoveredLabel(null)}
                onClick={() => onSelectSymbol(sym.id)}
              >
                {icons[sym.id]}
              </button>
            );
          })}
        </div>
        <div
          className="engineering-pinned-palette__caption"
          title={activeLabel ?? undefined}
        >
          {hoveredLabel ?? activeLabel ?? t("engineering.selectSymbolHint")}
        </div>
      </div>
    </Island>
  );
};

export const PinnedSymbolPalettes = ({
  app,
  activeTool,
  placement = "top",
}: {
  app: AppClassProperties;
  activeTool: UIAppState["activeTool"];
  placement?: PinnedPalettesPlacement;
}) => {
  const pinnedPalettes = useSyncExternalStore(
    app.engineering.subscribe,
    app.engineering.getPinnedSymbolPalettes,
  );
  const selectedElectricalSymbol = useSyncExternalStore(
    app.engineering.subscribe,
    app.engineering.getSelectedElectricalSymbol,
  );
  const electricalStandard = useSyncExternalStore(
    app.engineering.subscribe,
    app.engineering.getElectricalStandard,
  );
  const selectedPidSymbol = useSyncExternalStore(
    app.engineering.subscribe,
    app.engineering.getSelectedPidSymbol,
  );
  const pidLabelsEnabled = useSyncExternalStore(
    app.engineering.subscribe,
    app.engineering.getPidLabelsEnabled,
  );
  const pidLabelToggleText = pidLabelsEnabled
    ? t("engineering.pidLabelsDisable")
    : t("engineering.pidLabelsEnable");

  if (pinnedPalettes.length === 0) {
    return null;
  }

  return (
    <div
      className={clsx(
        "engineering-pinned-palettes",
        `engineering-pinned-palettes--${placement}`,
      )}
      data-testid="engineering-pinned-palettes"
      data-placement={placement}
    >
      {pinnedPalettes.map((palette) =>
        palette === "electrical" ? (
          <PinnedPaletteCard
            key={palette}
            palette="electrical"
            title={t("engineering.electricalSymbols")}
            headerIcon={ElectricalSymbolIcon}
            headerExtra={
              <ElectricalStandardToggle
                standard={electricalStandard}
                onChange={app.engineering.setElectricalStandard}
                testIdPrefix="pinned-electrical-standard"
              />
            }
            symbols={getElectricalSymbols(electricalStandard)}
            icons={getElectricalSymbolIcons(electricalStandard)}
            activeTool={activeTool}
            selectedSymbolId={selectedElectricalSymbol}
            disabled={isToolButtonDisabled(app, "electrical_symbol")}
            toolIsActive={activeTool.type === "electrical_symbol"}
            onSelectSymbol={(id) => {
              trackEvent("toolbar", `electrical_${id}`, "ui");
              app.engineering.selectElectricalSymbol(id);
              app.focusContainer();
            }}
            onUnpin={() => app.engineering.unpinSymbolPalette("electrical")}
          />
        ) : (
          <PinnedPaletteCard
            key={palette}
            palette="pid"
            title={t("engineering.pidSymbols")}
            headerIcon={PidSymbolIcon}
            headerActions={
              <button
                type="button"
                className={clsx("engineering-pinned-palette__action-btn", {
                  "is-active": pidLabelsEnabled,
                })}
                title={pidLabelToggleText}
                aria-label={pidLabelToggleText}
                aria-pressed={pidLabelsEnabled}
                data-testid="pinned-palette-pid-label-btn"
                onClick={app.engineering.togglePidLabelsEnabled}
              >
                {PidLabelIcon}
              </button>
            }
            symbols={PID_SYMBOLS}
            icons={PID_SYMBOL_ICONS}
            activeTool={activeTool}
            selectedSymbolId={selectedPidSymbol}
            disabled={isToolButtonDisabled(app, "pid_symbol")}
            toolIsActive={activeTool.type === "pid_symbol"}
            onSelectSymbol={(id) => {
              trackEvent("toolbar", `pid_${id}`, "ui");
              app.engineering.selectPidSymbol(id);
              app.focusContainer();
            }}
            onUnpin={() => app.engineering.unpinSymbolPalette("pid")}
          />
        ),
      )}
    </div>
  );
};
