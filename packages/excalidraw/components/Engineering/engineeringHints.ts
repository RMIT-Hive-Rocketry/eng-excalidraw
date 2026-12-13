import { t } from "../../i18n";

export const getEngineeringToolHint = (
  toolType: string,
  getTaggedShortcutKey: (key: string | string[]) => string,
): string | null => {
  switch (toolType) {
    case "electrical_symbol":
      return t("hints.electricalSymbol", {
        shortcut_1: getTaggedShortcutKey("Alt"),
        shortcut_2: getTaggedShortcutKey("CtrlOrCmd"),
      });
    case "pid_symbol":
      return t("hints.pidSymbol", {
        shortcut_1: getTaggedShortcutKey("Alt"),
        shortcut_2: getTaggedShortcutKey("CtrlOrCmd"),
      });
    case "dimension_linear":
      return t("hints.dimensionLinear", {
        shortcut_1: getTaggedShortcutKey("Shift"),
        shortcut_2: getTaggedShortcutKey("CtrlOrCmd"),
      });
    case "dimension_angular":
      return t("hints.dimensionAngular", {
        shortcut_1: getTaggedShortcutKey("Shift"),
        shortcut_2: getTaggedShortcutKey("Escape"),
      });
    case "dimension_radial":
      return t("hints.dimensionRadial", {
        shortcut: getTaggedShortcutKey("Alt"),
      });
    case "leader":
      return t("hints.leader", {
        shortcut: getTaggedShortcutKey("Escape"),
      });
    case "balloon":
      return t("hints.balloon", {
        shortcut: getTaggedShortcutKey("Escape"),
      });
    case "latex":
      return t("hints.latex");
    case "calibrate_scale":
      return t("hints.calibrateScale");
    case "cg_marker":
      return t("hints.cgMarker", {
        shortcut: getTaggedShortcutKey("Alt"),
      });
    case "cp_marker":
      return t("hints.cpMarker", {
        shortcut: getTaggedShortcutKey("Alt"),
      });
    default:
      return null;
  }
};
