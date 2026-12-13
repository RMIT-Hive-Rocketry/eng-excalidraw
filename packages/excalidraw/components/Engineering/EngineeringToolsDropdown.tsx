import clsx from "clsx";

import { Fragment, useState, useSyncExternalStore } from "react";

import {
  getElectricalSymbols,
  PID_SYMBOLS,
  type ElectricalStandard,
  type ElectricalSymbolId,
  type PidSymbolId,
} from "@excalidraw/engineering";

import { trackEvent } from "../../analytics";
import { useUIAppState } from "../../context/ui-appState";
import { t } from "../../i18n";
import {
  canExpandPinnedPalettes,
  isEngineeringTool,
  type EngineeringSymbolPalette,
  type EngineeringToolType,
} from "../App.engineering";
import DropdownMenu from "../dropdownMenu/DropdownMenu";
import {
  BalloonIcon,
  CalibrateScaleIcon,
  CgMarkerIcon,
  CpMarkerIcon,
  DimensionAngularIcon,
  DimensionLinearIcon,
  DimensionRadialIcon,
  ElectricalAcSourceIcon,
  ElectricalBatteryIcon,
  ElectricalCapacitorIcon,
  ElectricalDiodeIcon,
  ElectricalDiodeIecIcon,
  ElectricalGroundIcon,
  ElectricalInductorIcon,
  ElectricalInductorIecIcon,
  ElectricalLedIcon,
  ElectricalLedIecIcon,
  ElectricalOpAmpIcon,
  ElectricalOpAmpIecIcon,
  ElectricalResistorIcon,
  ElectricalResistorIecIcon,
  ElectricalSwitchIcon,
  ElectricalSymbolIcon,
  EngineeringToolsIcon,
  LatexMathIcon,
  LeaderIcon,
  PaletteGridIcon,
  PaletteListIcon,
  PidBallValveIcon,
  PidBurstDiscIcon,
  PidCapacitiveFillSensorIcon,
  PidCheckValveIcon,
  PidFilterIcon,
  PidFlowMeterIcon,
  PidHeatExchangerIcon,
  PidImuIcon,
  PidLabelIcon,
  PidLoadCellIcon,
  PidManualValveIcon,
  PidNeedleValveIcon,
  PidPressureRegulatorIcon,
  PidPressureSensorIcon,
  PidPumpIcon,
  PidReliefValveIcon,
  PidSolenoidValveIcon,
  PidSymbolIcon,
  PidTankIcon,
  PidTempSensorIcon,
  PidThermocoupleIcon,
  PinIcon,
  WirePipeIcon,
} from "../icons";
import { isToolButtonDisabled } from "../toolButtons";

import type { JSX } from "react";

import type { AppClassProperties, AppState, UIAppState } from "../../types";

export const ENGINEERING_TOOLS_SEEN_STORAGE_KEY =
  "eng-excalidraw-engineering-tools-seen";

export interface EngineeringToolEntry {
  type: EngineeringToolType;
  icon: JSX.Element;
}

export interface EngineeringToolGroup {
  labelKey:
    | "engineering.groupAnnotations"
    | "engineering.groupDimensions"
    | "engineering.groupMath";
  items: readonly EngineeringToolEntry[];
}

export const ENGINEERING_TOOL_GROUPS: readonly EngineeringToolGroup[] = [
  {
    labelKey: "engineering.groupAnnotations",
    items: [
      { type: "wire", icon: WirePipeIcon },
      { type: "leader", icon: LeaderIcon },
      { type: "balloon", icon: BalloonIcon },
    ],
  },
  {
    labelKey: "engineering.groupDimensions",
    items: [
      { type: "dimension_linear", icon: DimensionLinearIcon },
      { type: "dimension_angular", icon: DimensionAngularIcon },
      { type: "dimension_radial", icon: DimensionRadialIcon },
      { type: "calibrate_scale", icon: CalibrateScaleIcon },
    ],
  },
  {
    labelKey: "engineering.groupMath",
    items: [{ type: "latex", icon: LatexMathIcon }],
  },
];

const ENGINEERING_ICON_MAP: Record<EngineeringToolType, JSX.Element> = {
  wire: WirePipeIcon,
  leader: LeaderIcon,
  balloon: BalloonIcon,
  dimension_linear: DimensionLinearIcon,
  dimension_angular: DimensionAngularIcon,
  dimension_radial: DimensionRadialIcon,
  calibrate_scale: CalibrateScaleIcon,
  latex: LatexMathIcon,
  electrical_symbol: ElectricalSymbolIcon,
  pid_symbol: PidSymbolIcon,
  cg_marker: CgMarkerIcon,
  cp_marker: CpMarkerIcon,
};

export const ELECTRICAL_SYMBOL_ICONS: Record<ElectricalSymbolId, JSX.Element> =
  {
    resistor: ElectricalResistorIcon,
    capacitor: ElectricalCapacitorIcon,
    inductor: ElectricalInductorIcon,
    diode: ElectricalDiodeIcon,
    led: ElectricalLedIcon,
    ground: ElectricalGroundIcon,
    battery: ElectricalBatteryIcon,
    ac_source: ElectricalAcSourceIcon,
    switch: ElectricalSwitchIcon,
    opamp: ElectricalOpAmpIcon,
  };

export const ELECTRICAL_SYMBOL_ICONS_IEC: Record<
  ElectricalSymbolId,
  JSX.Element
> = {
  ...ELECTRICAL_SYMBOL_ICONS,
  resistor: ElectricalResistorIecIcon,
  inductor: ElectricalInductorIecIcon,
  diode: ElectricalDiodeIecIcon,
  led: ElectricalLedIecIcon,
  opamp: ElectricalOpAmpIecIcon,
};

export const getElectricalSymbolIcons = (
  standard: ElectricalStandard = "ansi",
): Record<ElectricalSymbolId, JSX.Element> =>
  standard === "iec" ? ELECTRICAL_SYMBOL_ICONS_IEC : ELECTRICAL_SYMBOL_ICONS;

export const PID_SYMBOL_ICONS: Record<PidSymbolId, JSX.Element> = {
  manual_valve: PidManualValveIcon,
  needle_valve: PidNeedleValveIcon,
  ball_valve: PidBallValveIcon,
  solenoid_valve: PidSolenoidValveIcon,
  check_valve: PidCheckValveIcon,
  pressure_regulator: PidPressureRegulatorIcon,
  relief_valve: PidReliefValveIcon,
  burst_disc: PidBurstDiscIcon,
  filter: PidFilterIcon,
  pump: PidPumpIcon,
  tank: PidTankIcon,
  pressure_sensor: PidPressureSensorIcon,
  temp_sensor: PidTempSensorIcon,
  flow_meter: PidFlowMeterIcon,
  thermocouple: PidThermocoupleIcon,
  load_cell: PidLoadCellIcon,
  capacitive_fill_sensor: PidCapacitiveFillSensorIcon,
  imu: PidImuIcon,
  heat_exchanger: PidHeatExchangerIcon,
};

export const getEngineeringToolIcon = (
  type: UIAppState["activeTool"]["type"],
  selectedElectricalSymbol?: ElectricalSymbolId | null,
  selectedPidSymbol?: PidSymbolId | null,
  electricalStandard: ElectricalStandard = "ansi",
): JSX.Element | null => {
  if (type === "electrical_symbol") {
    return selectedElectricalSymbol
      ? getElectricalSymbolIcons(electricalStandard)[selectedElectricalSymbol]
      : ElectricalSymbolIcon;
  }
  if (type === "pid_symbol") {
    return selectedPidSymbol
      ? PID_SYMBOL_ICONS[selectedPidSymbol]
      : PidSymbolIcon;
  }
  return isEngineeringTool(type) ? ENGINEERING_ICON_MAP[type] : null;
};

const readHasSeenEngineeringTools = (app: AppClassProperties): boolean => {
  try {
    return (
      app.ownerWindow?.localStorage?.getItem(
        ENGINEERING_TOOLS_SEEN_STORAGE_KEY,
      ) === "true"
    );
  } catch {
    return false;
  }
};

const markSeenEngineeringTools = (app: AppClassProperties): void => {
  try {
    app.ownerWindow?.localStorage?.setItem(
      ENGINEERING_TOOLS_SEEN_STORAGE_KEY,
      "true",
    );
  } catch {
    // Ignore storage quota / privacy restrictions
  }
};

export const ElectricalStandardToggle = ({
  standard,
  onChange,
  testIdPrefix = "electrical-standard",
}: {
  standard: ElectricalStandard;
  onChange: (standard: ElectricalStandard) => void;
  testIdPrefix?: string;
}) => (
  <div
    className="engineering-standard-toggle"
    role="radiogroup"
    aria-label={t("engineering.electricalStandardLabel")}
    onPointerDown={(e) => e.stopPropagation()}
    onMouseDown={(e) => e.stopPropagation()}
    onClick={(e) => e.stopPropagation()}
  >
    {(["ansi", "iec"] as const).map((opt) => {
      const active = standard === opt;
      const label =
        opt === "ansi"
          ? t("engineering.standardAnsi")
          : t("engineering.standardIec");
      return (
        <button
          key={opt}
          type="button"
          role="radio"
          aria-checked={active}
          className={clsx("engineering-standard-toggle__btn", {
            "is-active": active,
          })}
          data-testid={`${testIdPrefix}-${opt}`}
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onChange(opt);
          }}
        >
          {label}
        </button>
      );
    })}
  </div>
);

const SymbolSubmenu = <TId extends string>({
  palette,
  title,
  triggerIcon,
  symbols,
  icons,
  isPinned,
  showPinButton,
  headerActions,
  headerExtra,
  activeToolType,
  selectedSymbolId,
  disabled,
  onSelectSymbol,
  onTogglePin,
}: {
  palette: EngineeringSymbolPalette;
  title: string;
  triggerIcon: JSX.Element;
  symbols: readonly { id: TId; label: string }[];
  icons: Record<TId, JSX.Element>;
  isPinned: boolean;
  showPinButton: boolean;
  headerActions?: JSX.Element;
  headerExtra?: JSX.Element;
  activeToolType: boolean;
  selectedSymbolId: TId | null;
  disabled: boolean;
  onSelectSymbol: (id: TId) => void;
  onTogglePin: () => void;
}) => {
  const pinLabel = isPinned
    ? t("engineering.unpinPalette")
    : t("engineering.pinPalette");
  const testPrefix = palette === "electrical" ? "electrical" : "pid";

  return (
    <DropdownMenu.Sub>
      <DropdownMenu.Sub.Trigger
        icon={triggerIcon}
        data-testid={`toolbar-${testPrefix}-symbols-trigger`}
      >
        {title}
      </DropdownMenu.Sub.Trigger>
      <DropdownMenu.Sub.Content className="App-toolbar__engineering-sub-dropdown">
        {(showPinButton || headerActions || headerExtra) && (
          <div className="App-toolbar__engineering-sub-header">
            {(showPinButton || headerActions) && (
              <div className="App-toolbar__engineering-sub-header-row">
                <span className="App-toolbar__engineering-sub-title">
                  {title}
                </span>
                <div className="App-toolbar__engineering-sub-actions">
                  {headerActions}
                  {showPinButton && (
                    <button
                      type="button"
                      className={clsx("App-toolbar__engineering-pin-btn", {
                        "is-pinned": isPinned,
                      })}
                      title={pinLabel}
                      aria-label={pinLabel}
                      aria-pressed={isPinned}
                      data-testid={`toolbar-${testPrefix}-pin-btn`}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onTogglePin();
                      }}
                    >
                      {PinIcon}
                    </button>
                  )}
                </div>
              </div>
            )}
            {headerExtra}
          </div>
        )}
        {symbols.map((sym) => (
          <DropdownMenu.Item
            key={sym.id}
            icon={icons[sym.id]}
            data-testid={`toolbar-${testPrefix}-${sym.id}`}
            selected={activeToolType && selectedSymbolId === sym.id}
            disabled={disabled}
            onSelect={() => onSelectSymbol(sym.id)}
          >
            {sym.label}
          </DropdownMenu.Item>
        ))}
      </DropdownMenu.Sub.Content>
    </DropdownMenu.Sub>
  );
};

export const EngineeringToolMenuItems = ({
  app,
  activeTool,
  onCloseMenu,
  showPinButtons = true,
}: {
  app: AppClassProperties;
  activeTool: UIAppState["activeTool"];
  onCloseMenu?: () => void;
  showPinButtons?: boolean;
}) => {
  const uiAppState = useUIAppState();
  const canExpand = canExpandPinnedPalettes(uiAppState.width);
  const pinnedPalettes = useSyncExternalStore(
    app.engineering.subscribe,
    app.engineering.getPinnedSymbolPalettes,
  );
  const pinnedPaletteViewModes = useSyncExternalStore(
    app.engineering.subscribe,
    app.engineering.getPinnedPaletteViewModes,
  );
  const electricalStandard = useSyncExternalStore(
    app.engineering.subscribe,
    app.engineering.getElectricalStandard,
  );
  const pidLabelsEnabled = useSyncExternalStore(
    app.engineering.subscribe,
    app.engineering.getPidLabelsEnabled,
  );
  const pidLabelToggleText = pidLabelsEnabled
    ? t("engineering.pidLabelsDisable")
    : t("engineering.pidLabelsEnable");

  const renderViewModeButton = (palette: EngineeringSymbolPalette) => {
    if (!showPinButtons || !canExpand) {
      return null;
    }
    const isList = pinnedPaletteViewModes[palette] === "list";
    const viewLabel = isList
      ? t("engineering.paletteViewGrid")
      : t("engineering.paletteViewList");
    const testPrefix = palette === "electrical" ? "electrical" : "pid";
    return (
      <button
        type="button"
        className={clsx("App-toolbar__engineering-pin-btn", {
          "is-active": isList,
        })}
        title={viewLabel}
        aria-label={viewLabel}
        aria-pressed={isList}
        data-testid={`toolbar-${testPrefix}-view-btn`}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          app.engineering.togglePinnedPaletteViewMode(palette);
        }}
      >
        {isList ? PaletteGridIcon : PaletteListIcon}
      </button>
    );
  };

  return (
    <>
      {ENGINEERING_TOOL_GROUPS.map((group, idx) => (
        <Fragment key={group.labelKey}>
          {idx > 0 && <DropdownMenu.Separator />}
          <div style={{ margin: "4px 8px", fontSize: 12, fontWeight: 600 }}>
            {t(group.labelKey)}
          </div>
          {group.items.map((item) => (
            <DropdownMenu.Item
              key={item.type}
              onSelect={() => {
                trackEvent("toolbar", item.type, "ui");
                app.setActiveTool({ type: item.type });
                app.focusContainer();
              }}
              icon={item.icon}
              title={
                item.type === "calibrate_scale"
                  ? t("engineering.calibrateScaleTooltip")
                  : undefined
              }
              data-testid={`toolbar-${item.type}`}
              selected={activeTool.type === item.type}
              disabled={isToolButtonDisabled(app, item.type)}
            >
              {t(`toolBar.${item.type}`)}
            </DropdownMenu.Item>
          ))}
        </Fragment>
      ))}
      <DropdownMenu.Separator />
      <SymbolSubmenu
        palette="electrical"
        title={t("engineering.electricalSymbols")}
        triggerIcon={ElectricalSymbolIcon}
        symbols={getElectricalSymbols(electricalStandard)}
        icons={getElectricalSymbolIcons(electricalStandard)}
        isPinned={pinnedPalettes.includes("electrical")}
        showPinButton={showPinButtons}
        headerActions={renderViewModeButton("electrical") ?? undefined}
        headerExtra={
          <ElectricalStandardToggle
            standard={electricalStandard}
            onChange={app.engineering.setElectricalStandard}
            testIdPrefix="toolbar-electrical-standard"
          />
        }
        activeToolType={activeTool.type === "electrical_symbol"}
        selectedSymbolId={app.engineering.getSelectedElectricalSymbol()}
        disabled={isToolButtonDisabled(app, "electrical_symbol")}
        onSelectSymbol={(id) => {
          trackEvent("toolbar", `electrical_${id}`, "ui");
          app.engineering.selectElectricalSymbol(id);
          app.focusContainer();
        }}
        onTogglePin={() => {
          app.engineering.togglePinnedSymbolPalette("electrical");
          onCloseMenu?.();
        }}
      />
      <SymbolSubmenu
        palette="pid"
        title={t("engineering.pidSymbols")}
        triggerIcon={PidSymbolIcon}
        symbols={PID_SYMBOLS}
        icons={PID_SYMBOL_ICONS}
        isPinned={pinnedPalettes.includes("pid")}
        showPinButton={showPinButtons}
        headerActions={
          <>
            <button
              type="button"
              className={clsx("App-toolbar__engineering-pin-btn", {
                "is-active": pidLabelsEnabled,
              })}
              title={pidLabelToggleText}
              aria-label={pidLabelToggleText}
              aria-pressed={pidLabelsEnabled}
              data-testid="toolbar-pid-label-btn"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                app.engineering.togglePidLabelsEnabled();
              }}
            >
              {PidLabelIcon}
            </button>
            {renderViewModeButton("pid")}
          </>
        }
        activeToolType={activeTool.type === "pid_symbol"}
        selectedSymbolId={app.engineering.getSelectedPidSymbol()}
        disabled={isToolButtonDisabled(app, "pid_symbol")}
        onSelectSymbol={(id) => {
          trackEvent("toolbar", `pid_${id}`, "ui");
          app.engineering.selectPidSymbol(id);
          app.focusContainer();
        }}
        onTogglePin={() => {
          app.engineering.togglePinnedSymbolPalette("pid");
          onCloseMenu?.();
        }}
      />
      <DropdownMenu.Separator />
      {(["cg_marker", "cp_marker"] as const).map((markerType) => (
        <DropdownMenu.Item
          key={markerType}
          onSelect={() => {
            trackEvent("toolbar", markerType, "ui");
            app.setActiveTool({ type: markerType });
            app.focusContainer();
          }}
          icon={ENGINEERING_ICON_MAP[markerType]}
          data-testid={`toolbar-${markerType}`}
          selected={activeTool.type === markerType}
          disabled={isToolButtonDisabled(app, markerType)}
        >
          {t(`toolBar.${markerType}`)}
        </DropdownMenu.Item>
      ))}
    </>
  );
};

export const EngineeringToolsDropdown = ({
  app,
  activeTool,
  setAppState,
}: {
  app: AppClassProperties;
  activeTool: UIAppState["activeTool"];
  setAppState: React.Component<any, AppState>["setState"];
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [hasSeen, setHasSeen] = useState(() =>
    readHasSeenEngineeringTools(app),
  );
  const electricalStandard = useSyncExternalStore(
    app.engineering.subscribe,
    app.engineering.getElectricalStandard,
  );
  const activeIcon = getEngineeringToolIcon(
    activeTool.type,
    app.engineering.getSelectedElectricalSymbol(),
    app.engineering.getSelectedPidSymbol(),
    electricalStandard,
  );

  return (
    <DropdownMenu open={isOpen}>
      <DropdownMenu.Trigger
        className={clsx("App-toolbar__engineering-tools-trigger", {
          "App-toolbar__engineering-tools-trigger--selected":
            Boolean(activeIcon),
        })}
        onToggle={() => {
          if (!hasSeen) {
            setHasSeen(true);
            markSeenEngineeringTools(app);
          }
          setIsOpen(!isOpen);
          setAppState({ openMenu: null, openPopup: null });
        }}
        title={t("toolBar.engineeringTools")}
        data-testid="toolbar-engineering-trigger"
      >
        {activeIcon ?? EngineeringToolsIcon}
        {!hasSeen && (
          <span
            className="App-toolbar__engineering-tools-unread-dot"
            data-testid="toolbar-engineering-unread-dot"
            aria-hidden="true"
          />
        )}
      </DropdownMenu.Trigger>
      <DropdownMenu.Content
        onClickOutside={() => setIsOpen(false)}
        onSelect={() => setIsOpen(false)}
        className="App-toolbar__engineering-tools-dropdown"
      >
        <EngineeringToolMenuItems
          app={app}
          activeTool={activeTool}
          onCloseMenu={() => setIsOpen(false)}
        />
      </DropdownMenu.Content>
    </DropdownMenu>
  );
};
