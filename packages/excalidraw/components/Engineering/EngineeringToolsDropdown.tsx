import clsx from "clsx";

import { Fragment, useState } from "react";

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
  EngineeringToolsIcon,
  LatexMathIcon,
  LeaderIcon,
  RevisionCloudIcon,
  StampIcon,
} from "../icons";
import { isToolButtonDisabled } from "../toolButtons";

import type { JSX } from "react";

import type { AppClassProperties, AppState, UIAppState } from "../../types";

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
      { type: "revision_cloud", icon: RevisionCloudIcon },
      { type: "stamp", icon: StampIcon },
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
  revision_cloud: RevisionCloudIcon,
  stamp: StampIcon,
  dimension_linear: DimensionLinearIcon,
  dimension_angular: DimensionAngularIcon,
  dimension_radial: DimensionRadialIcon,
  calibrate_scale: CalibrateScaleIcon,
  latex: LatexMathIcon,
};

export const getEngineeringToolIcon = (
  type: UIAppState["activeTool"]["type"],
): JSX.Element | null =>
  isEngineeringTool(type) ? ENGINEERING_ICON_MAP[type] : null;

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
            }}
            icon={item.icon}
            data-testid={`toolbar-${item.type}`}
            selected={activeTool.type === item.type}
            disabled={isToolButtonDisabled(app, item.type)}
          >
            {t(`toolBar.${item.type}`)}
          </DropdownMenu.Item>
        ))}
      </Fragment>
    ))}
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
  const activeIcon = getEngineeringToolIcon(activeTool.type);

  return (
    <DropdownMenu open={isOpen}>
      <DropdownMenu.Trigger
        className={clsx("App-toolbar__engineering-tools-trigger", {
          "App-toolbar__engineering-tools-trigger--selected":
            Boolean(activeIcon),
        })}
        onToggle={() => {
          setIsOpen(!isOpen);
          setAppState({ openMenu: null, openPopup: null });
        }}
        title={t("toolBar.engineeringTools")}
        data-testid="toolbar-engineering-trigger"
      >
        {activeIcon ?? EngineeringToolsIcon}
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
