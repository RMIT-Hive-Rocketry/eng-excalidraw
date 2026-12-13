import clsx from "clsx";
import { useState, useSyncExternalStore } from "react";

import { ELECTRICAL_SYMBOLS, PID_SYMBOLS } from "@excalidraw/engineering";

import { trackEvent } from "../../analytics";
import { t } from "../../i18n";
import { Island } from "../Island";
import { ElectricalSymbolIcon, PidSymbolIcon, PinIcon } from "../icons";
import { isToolButtonDisabled } from "../toolButtons";

import {
  ELECTRICAL_SYMBOL_ICONS,
  PID_SYMBOL_ICONS,
} from "./EngineeringToolsDropdown";

import "./Engineering.scss";

import type { JSX } from "react";

import type { AppClassProperties, UIAppState } from "../../types";
import type { EngineeringSymbolPalette } from "../App.engineering";

const PinnedPaletteCard = <TId extends string>({
  palette,
  title,
  headerIcon,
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
}: {
  app: AppClassProperties;
  activeTool: UIAppState["activeTool"];
}) => {
  const pinnedPalettes = useSyncExternalStore(
    app.engineering.subscribe,
    app.engineering.getPinnedSymbolPalettes,
  );
  const selectedElectricalSymbol = useSyncExternalStore(
    app.engineering.subscribe,
    app.engineering.getSelectedElectricalSymbol,
  );
  const selectedPidSymbol = useSyncExternalStore(
    app.engineering.subscribe,
    app.engineering.getSelectedPidSymbol,
  );

  if (pinnedPalettes.length === 0) {
    return null;
  }

  return (
    <div
      className="engineering-pinned-palettes"
      data-testid="engineering-pinned-palettes"
    >
      {pinnedPalettes.map((palette) =>
        palette === "electrical" ? (
          <PinnedPaletteCard
            key={palette}
            palette="electrical"
            title={t("engineering.electricalSymbols")}
            headerIcon={ElectricalSymbolIcon}
            symbols={ELECTRICAL_SYMBOLS}
            icons={ELECTRICAL_SYMBOL_ICONS}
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
