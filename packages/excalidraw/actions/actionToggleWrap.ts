import { KEYS, matchKey } from "@excalidraw/common";
import { isFrameLikeElement } from "@excalidraw/element";

import { t } from "../i18n";

import { register } from "./register";

let triggeredByKey = false;

export const actionToggleWrap = register({
  name: "toggleWrap",
  label: "labels.toggleWrap",
  trackEvent: { category: "element" },
  predicate: (elements, appState, _, app) =>
    app.scene.getSelectedElements(appState).length > 0,
  perform: (elements, appState, _, app) => {
    const fromKey = triggeredByKey;
    triggeredByKey = false;

    const prevIds = fromKey ? new Set(elements.map((el) => el.id)) : null;
    const result = app.wrap.toggle(elements, appState);
    if (
      fromKey &&
      result &&
      result.elements &&
      result.appState &&
      prevIds &&
      result.elements.some(
        (el) => !el.isDeleted && isFrameLikeElement(el) && !prevIds.has(el.id),
      )
    ) {
      return {
        ...result,
        appState: {
          ...result.appState,
          toast: {
            message: t("engineering.wrapFrameUseShiftWToast"),
            closable: true,
          },
        },
      };
    }

    return result;
  },
  keyTest: (event, appState, elements, app) => {
    const matched =
      !event[KEYS.CTRL_OR_CMD] &&
      !event.altKey &&
      !event.shiftKey &&
      matchKey(event, KEYS.W) &&
      app.scene.getSelectedElements(appState).length > 0;
    if (matched) {
      triggeredByKey = !appState.viewModeEnabled && app.isInteractionEnabled();
    }
    return matched;
  },
});
