import clsx from "clsx";
import { useState } from "react";
import { CaptureUpdateAction } from "@excalidraw/history";
import {
  getBoundTextElement,
  isTextElement,
  redrawTextBoundingBox,
  refreshTextDimensions,
} from "@excalidraw/element";
import { ENGINEERING_SYMBOL_CATEGORIES } from "@excalidraw/engineering";

import { t } from "../../i18n";

import "./Engineering.scss";

import type { AppClassProperties } from "../../types";

export const SymbolPicker = ({ app }: { app: AppClassProperties }) => {
  const [activeCatId, setActiveCatId] = useState(
    ENGINEERING_SYMBOL_CATEGORIES[0].id,
  );

  const category =
    ENGINEERING_SYMBOL_CATEGORIES.find((c) => c.id === activeCatId) ??
    ENGINEERING_SYMBOL_CATEGORIES[0];

  const insertSymbol = (symbol: string) => {
    // `.excalidraw-wysiwyg` is mounted directly on the container while editing text.
    // Checking it first lets us splice cleanly at the active caret without closing the editor.
    const textarea = app.ownerDocument.querySelector<HTMLTextAreaElement>(
      ".excalidraw-wysiwyg",
    );
    if (textarea) {
      const start = textarea.selectionStart ?? textarea.value.length;
      const end = textarea.selectionEnd ?? start;
      const nextVal =
        textarea.value.slice(0, start) + symbol + textarea.value.slice(end);
      textarea.value = nextVal;
      const nextCaret = start + symbol.length;
      textarea.setSelectionRange(nextCaret, nextCaret);
      textarea.focus({ preventScroll: true });
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
      return;
    }

    const elementsMap = app.scene.getNonDeletedElementsMap();
    const selected = app.scene.getSelectedElements(app.state);
    const first = selected[0];
    if (!first) {
      return;
    }

    const textEl = isTextElement(first)
      ? first
      : getBoundTextElement(first, elementsMap);
    if (!textEl) {
      return;
    }

    const nextText = `${textEl.originalText}${symbol}`;
    if (textEl.containerId) {
      app.scene.mutateElement(textEl, {
        text: nextText,
        originalText: nextText,
      });
      const container = elementsMap.get(textEl.containerId);
      if (container) {
        redrawTextBoundingBox(
          textEl,
          container,
          app.scene,
          app.renderEnvironment,
        );
      }
    } else {
      const nextDims = refreshTextDimensions(
        textEl,
        null,
        elementsMap,
        nextText,
        undefined,
        app.renderEnvironment,
      );
      app.scene.mutateElement(textEl, {
        originalText: nextText,
        text: nextDims?.text ?? nextText,
        ...(nextDims
          ? {
              width: nextDims.width,
              height: nextDims.height,
              x: nextDims.x,
              y: nextDims.y,
            }
          : {}),
      });
    }
    app.syncActionResult({
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
  };

  return (
    <fieldset
      className="engineering-symbol-picker"
      data-testid="engineering-symbol-picker"
    >
      <legend>{t("engineering.symbolPickerTitle")}</legend>
      <div className="engineering-symbol-picker__tabs">
        {ENGINEERING_SYMBOL_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            className={clsx("engineering-symbol-picker__tab", {
              "is-active": cat.id === category.id,
            })}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setActiveCatId(cat.id)}
          >
            {cat.label}
          </button>
        ))}
      </div>
      <div className="engineering-symbol-picker__grid">
        {category.symbols.map((item) => (
          <button
            key={`${category.id}-${item.label}`}
            type="button"
            className="engineering-symbol-picker__btn"
            title={`${item.label} (${item.symbol})`}
            aria-label={`Insert ${item.label}`}
            data-testid={`eng-symbol-${item.label}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => insertSymbol(item.symbol)}
          >
            {item.symbol}
          </button>
        ))}
      </div>
    </fieldset>
  );
};
