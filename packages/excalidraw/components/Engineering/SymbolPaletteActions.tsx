import clsx from "clsx";
import { useSyncExternalStore } from "react";

import { t } from "../../i18n";
import { PinIcon } from "../icons";

import { PaletteGridIcon, PaletteListIcon, PidLabelIcon } from "./icons";

import type { AppClassProperties } from "../../types";
import type { EngineeringSymbolPalette } from "../App.engineering";

/**
 * Shared grouped header action bar ([Label | Grid/List | Pin]) used in both
 * symbol dropdown submenus and pinned palette cards.
 */
export const SymbolPaletteActions = ({
  palette,
  app,
  canExpand,
  showPinButton,
  isPinned,
  onTogglePin,
  groupClassName,
  actionButtonClassName,
  pinButtonClassName,
  testIdPrefix,
  pinTestIdSuffix = "pin-btn",
  stopPropagation = false,
}: {
  palette: EngineeringSymbolPalette;
  app: AppClassProperties;
  canExpand: boolean;
  showPinButton: boolean;
  isPinned: boolean;
  onTogglePin: () => void;
  groupClassName: string;
  actionButtonClassName: string;
  pinButtonClassName?: string;
  testIdPrefix: string;
  pinTestIdSuffix?: string;
  stopPropagation?: boolean;
}) => {
  const viewModes = useSyncExternalStore(
    app.engineering.subscribe,
    app.engineering.getPinnedPaletteViewModes,
  );
  const pidLabelsEnabled = useSyncExternalStore(
    app.engineering.subscribe,
    app.engineering.getPidLabelsEnabled,
  );

  const isList = viewModes[palette] === "list";
  const viewLabel = isList
    ? t("engineering.paletteViewGrid")
    : t("engineering.paletteViewList");
  const pidLabelToggleText = pidLabelsEnabled
    ? t("engineering.pidLabelsDisable")
    : t("engineering.pidLabelsEnable");
  const pinLabel = isPinned
    ? t("engineering.unpinPalette")
    : t("engineering.pinPalette");

  const handleActionClick = (
    event: React.MouseEvent<HTMLButtonElement>,
    handler: () => void,
  ) => {
    if (stopPropagation) {
      event.preventDefault();
      event.stopPropagation();
    }
    handler();
  };

  if (palette !== "pid" && !canExpand && !showPinButton) {
    return null;
  }

  return (
    <div className={groupClassName}>
      {palette === "pid" && (
        <button
          type="button"
          className={clsx(actionButtonClassName, {
            "is-active": pidLabelsEnabled,
          })}
          title={pidLabelToggleText}
          aria-label={pidLabelToggleText}
          aria-pressed={pidLabelsEnabled}
          data-testid={`${testIdPrefix}-label-btn`}
          onClick={(e) =>
            handleActionClick(e, app.engineering.togglePidLabelsEnabled)
          }
        >
          {PidLabelIcon}
        </button>
      )}
      {canExpand && (
        <button
          type="button"
          className={clsx(actionButtonClassName, {
            "is-active": isList,
          })}
          title={viewLabel}
          aria-label={viewLabel}
          aria-pressed={isList}
          data-testid={`${testIdPrefix}-view-btn`}
          onClick={(e) =>
            handleActionClick(e, () =>
              app.engineering.togglePinnedPaletteViewMode(palette),
            )
          }
        >
          {isList ? PaletteGridIcon : PaletteListIcon}
        </button>
      )}
      {showPinButton && (
        <button
          type="button"
          className={clsx(pinButtonClassName ?? actionButtonClassName, {
            "is-pinned": isPinned,
          })}
          title={pinLabel}
          aria-label={pinLabel}
          aria-pressed={isPinned}
          data-testid={`${testIdPrefix}-${pinTestIdSuffix}`}
          onClick={(e) => handleActionClick(e, onTogglePin)}
        >
          {PinIcon}
        </button>
      )}
    </div>
  );
};
