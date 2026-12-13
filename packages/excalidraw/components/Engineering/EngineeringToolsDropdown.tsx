import clsx from "clsx";

import { Fragment, useState } from "react";

import {
  ELECTRICAL_SYMBOLS,
  PID_SYMBOLS,
  type ElectricalSymbolId,
  type PidSymbolId,
} from "@excalidraw/engineering";

import { trackEvent } from "../../analytics";
import { t } from "../../i18n";
import {
  isEngineeringTool,
  type EngineeringToolType,
} from "../App.engineering";
import DropdownMenu from "../dropdownMenu/DropdownMenu";
import {
  BalloonIcon,
  CalibrateScaleIcon,
  DimensionAngularIcon,
  DimensionLinearIcon,
  DimensionRadialIcon,
  ElectricalAcSourceIcon,
  ElectricalBatteryIcon,
  ElectricalCapacitorIcon,
  ElectricalDiodeIcon,
  ElectricalGroundIcon,
  ElectricalInductorIcon,
  ElectricalLedIcon,
  ElectricalOpAmpIcon,
  ElectricalResistorIcon,
  ElectricalSwitchIcon,
  ElectricalSymbolIcon,
  EngineeringToolsIcon,
  LatexMathIcon,
  LeaderIcon,
  PidBallValveIcon,
  PidBurstDiscIcon,
  PidCheckValveIcon,
  PidFilterIcon,
  PidFlowMeterIcon,
  PidHeatExchangerIcon,
  PidManualValveIcon,
  PidPressureRegulatorIcon,
  PidPressureSensorIcon,
  PidPumpIcon,
  PidReliefValveIcon,
  PidSolenoidValveIcon,
  PidSymbolIcon,
  PidTankIcon,
  PidTempSensorIcon,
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
  leader: LeaderIcon,
  balloon: BalloonIcon,
  dimension_linear: DimensionLinearIcon,
  dimension_angular: DimensionAngularIcon,
  dimension_radial: DimensionRadialIcon,
  calibrate_scale: CalibrateScaleIcon,
  latex: LatexMathIcon,
  electrical_symbol: ElectricalSymbolIcon,
  pid_symbol: PidSymbolIcon,
};

const ELECTRICAL_SYMBOL_ICONS: Record<ElectricalSymbolId, JSX.Element> = {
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

const PID_SYMBOL_ICONS: Record<PidSymbolId, JSX.Element> = {
  manual_valve: PidManualValveIcon,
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
  heat_exchanger: PidHeatExchangerIcon,
};

export const getEngineeringToolIcon = (
  type: UIAppState["activeTool"]["type"],
  selectedElectricalSymbol?: ElectricalSymbolId | null,
  selectedPidSymbol?: PidSymbolId | null,
): JSX.Element | null => {
  if (type === "electrical_symbol") {
    return selectedElectricalSymbol
      ? ELECTRICAL_SYMBOL_ICONS[selectedElectricalSymbol]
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

export const EngineeringToolMenuItems = ({
  app,
  activeTool,
}: {
  app: AppClassProperties;
  activeTool: UIAppState["activeTool"];
}) => (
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
    <DropdownMenu.Sub>
      <DropdownMenu.Sub.Trigger
        icon={ElectricalSymbolIcon}
        data-testid="toolbar-electrical-symbols-trigger"
      >
        {t("engineering.electricalSymbols")}
      </DropdownMenu.Sub.Trigger>
      <DropdownMenu.Sub.Content className="App-toolbar__engineering-sub-dropdown">
        {ELECTRICAL_SYMBOLS.map((sym) => (
          <DropdownMenu.Item
            key={sym.id}
            icon={ELECTRICAL_SYMBOL_ICONS[sym.id]}
            data-testid={`toolbar-electrical-${sym.id}`}
            selected={
              activeTool.type === "electrical_symbol" &&
              app.engineering.getSelectedElectricalSymbol() === sym.id
            }
            disabled={isToolButtonDisabled(app, "electrical_symbol")}
            onSelect={() => {
              trackEvent("toolbar", `electrical_${sym.id}`, "ui");
              app.engineering.selectElectricalSymbol(sym.id);
              app.focusContainer();
            }}
          >
            {sym.label}
          </DropdownMenu.Item>
        ))}
      </DropdownMenu.Sub.Content>
    </DropdownMenu.Sub>
    <DropdownMenu.Sub>
      <DropdownMenu.Sub.Trigger
        icon={PidSymbolIcon}
        data-testid="toolbar-pid-symbols-trigger"
      >
        {t("engineering.pidSymbols")}
      </DropdownMenu.Sub.Trigger>
      <DropdownMenu.Sub.Content className="App-toolbar__engineering-sub-dropdown">
        {PID_SYMBOLS.map((sym) => (
          <DropdownMenu.Item
            key={sym.id}
            icon={PID_SYMBOL_ICONS[sym.id]}
            data-testid={`toolbar-pid-${sym.id}`}
            selected={
              activeTool.type === "pid_symbol" &&
              app.engineering.getSelectedPidSymbol() === sym.id
            }
            disabled={isToolButtonDisabled(app, "pid_symbol")}
            onSelect={() => {
              trackEvent("toolbar", `pid_${sym.id}`, "ui");
              app.engineering.selectPidSymbol(sym.id);
              app.focusContainer();
            }}
          >
            {sym.label}
          </DropdownMenu.Item>
        ))}
      </DropdownMenu.Sub.Content>
    </DropdownMenu.Sub>
  </>
);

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
  const activeIcon = getEngineeringToolIcon(
    activeTool.type,
    app.engineering.getSelectedElectricalSymbol(),
    app.engineering.getSelectedPidSymbol(),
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
        <EngineeringToolMenuItems app={app} activeTool={activeTool} />
      </DropdownMenu.Content>
    </DropdownMenu>
  );
};
