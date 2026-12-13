import { CaptureUpdateAction } from "@excalidraw/history";
import {
  applyDarkModeFilter,
  MIME_TYPES,
  randomId,
  removeDarkModeFilter,
  THEME,
} from "@excalidraw/common";
import { newImageElement } from "@excalidraw/element";
import {
  DEFAULT_LATEX_COLOR,
  DEFAULT_LATEX_FONT_SIZE_PX,
  getEngineeringData,
  LATEX_ENGINEERING_TEMPLATES,
  MAX_LATEX_FONT_SIZE_PX,
  MIN_LATEX_FONT_SIZE_PX,
  renderLatexToSvg,
} from "@excalidraw/engineering";
import { useEffect, useState } from "react";

import type { ExcalidrawImageElement, FileId } from "@excalidraw/element/types";

import { t } from "../../i18n";
import { useUIAppState } from "../../context/ui-appState";
import { useApp, useExcalidrawSetAppState } from "../App.context";
import { Dialog } from "../Dialog";

import { updateElementByIdImmutably } from "./immutableUpdate";

import "./Engineering.scss";

import type { DataURL } from "../../types";

const LATEX_PREVIEW_DEBOUNCE_MS = 120;

export const LatexDialog = ({
  elementId,
  x,
  y,
  onClose,
}: {
  elementId?: string;
  x?: number;
  y?: number;
  onClose: () => void;
}) => {
  const app = useApp();
  const appState = useUIAppState();
  const setAppState = useExcalidrawSetAppState();

  const existingElement = elementId
    ? app.scene.getNonDeletedElementsMap().get(elementId)
    : undefined;
  const existingEng = getEngineeringData(existingElement);
  const existingLatex = existingEng?.kind === "latex" ? existingEng : undefined;

  const [latex, setLatex] = useState(
    existingLatex?.latex ?? LATEX_ENGINEERING_TEMPLATES[0].latex,
  );
  const [fontSize, setFontSize] = useState(
    existingLatex?.fontSize ?? DEFAULT_LATEX_FONT_SIZE_PX,
  );
  const [color, setColor] = useState(
    existingLatex?.color ??
      (appState.currentItemStrokeColor === "transparent"
        ? DEFAULT_LATEX_COLOR
        : appState.currentItemStrokeColor),
  );
  const [displayMode, setDisplayMode] = useState(
    existingLatex?.displayMode ?? true,
  );

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isDarkTheme = appState.theme === THEME.DARK;
  const pickerColor = applyDarkModeFilter(color, isDarkTheme);

  useEffect(() => {
    let cancelled = false;
    const timer = app.ownerWindow.setTimeout(async () => {
      try {
        const res = await renderLatexToSvg({
          latex,
          color,
          fontSize,
          displayMode,
        });
        if (!cancelled) {
          setPreviewUrl(res.dataURL);
          setErrorMsg(null);
        }
      } catch (err: any) {
        if (!cancelled) {
          setPreviewUrl(null);
          setErrorMsg(err?.message || "Invalid LaTeX expression");
        }
      }
    }, LATEX_PREVIEW_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      app.ownerWindow.clearTimeout(timer);
    };
  }, [latex, color, fontSize, displayMode, app.ownerWindow]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) {
      return;
    }
    setSubmitting(true);
    try {
      const rendered = await renderLatexToSvg({
        latex,
        color,
        fontSize,
        displayMode,
      });
      const fileId = randomId() as FileId;
      const engData = {
        kind: "latex" as const,
        latex: latex.trim(),
        color,
        fontSize,
        displayMode,
      };

      if (existingElement && existingElement.type === "image") {
        app.addFiles([
          {
            id: fileId,
            dataURL: rendered.dataURL as DataURL,
            mimeType: MIME_TYPES.svg,
            created: Date.now(),
          },
        ]);
        updateElementByIdImmutably<ExcalidrawImageElement>(
          app,
          existingElement.id,
          {
            fileId,
            width: rendered.width,
            height: rendered.height,
            status: "saved",
            customData: {
              ...existingElement.customData,
              engineering: engData,
            },
          },
          CaptureUpdateAction.IMMEDIATELY,
        );
      } else {
        const centerX =
          -app.state.scrollX + app.state.width / (2 * app.state.zoom.value);
        const centerY =
          -app.state.scrollY + app.state.height / (2 * app.state.zoom.value);
        const targetX = x !== undefined ? x : centerX - rendered.width / 2;
        const targetY = y !== undefined ? y : centerY - rendered.height / 2;

        const imgEl = newImageElement({
          type: "image",
          x: targetX,
          y: targetY,
          width: rendered.width,
          height: rendered.height,
          fileId,
          status: "saved",
          scale: [1, 1],
          strokeColor: "transparent",
          backgroundColor: "transparent",
          fillStyle: "solid",
          strokeWidth: 1,
          strokeStyle: "solid",
          roughness: 0,
          opacity: appState.currentItemOpacity,
          roundness: null,
          locked: false,
          customData: {
            engineering: engData,
          },
        });
        app.insertNewElement(imgEl);
        app.addFiles([
          {
            id: fileId,
            dataURL: rendered.dataURL as DataURL,
            mimeType: MIME_TYPES.svg,
            created: Date.now(),
          },
        ]);
        setAppState({
          selectedElementIds: { [imgEl.id]: true },
          openDialog: null,
        });
        app.syncActionResult({
          captureUpdate: CaptureUpdateAction.IMMEDIATELY,
        });
      }

      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to render LaTeX equation");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      size="small"
      onCloseRequest={onClose}
      title={t("engineering.latexDialogTitle")}
    >
      <form onSubmit={handleSubmit} className="engineering-modal-form">
        <div className="engineering-latex-templates">
          {LATEX_ENGINEERING_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              className="engineering-sidebar__pill-btn"
              onClick={() => setLatex(tpl.latex)}
            >
              {tpl.label}
            </button>
          ))}
        </div>

        <textarea
          className="engineering-latex-textarea"
          data-testid="latex-input"
          rows={3}
          value={latex}
          onChange={(e) => setLatex(e.target.value)}
          placeholder={String.raw`\sigma = \frac{F}{A}`}
          autoFocus
        />

        <div className="engineering-modal-form__row">
          <label htmlFor="eng-latex-size">
            {t("engineering.latexFontSize")}
          </label>
          <input
            id="eng-latex-size"
            type="number"
            min={MIN_LATEX_FONT_SIZE_PX}
            max={MAX_LATEX_FONT_SIZE_PX}
            value={fontSize}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v)) {
                setFontSize(v);
              }
            }}
          />
          <label htmlFor="eng-latex-color">{t("engineering.latexColor")}</label>
          <input
            id="eng-latex-color"
            type="color"
            value={pickerColor}
            onChange={(e) =>
              setColor(
                isDarkTheme
                  ? removeDarkModeFilter(e.target.value)
                  : e.target.value,
              )
            }
            style={{ flex: "0 0 42px", padding: "2px", height: "32px" }}
          />
          <label className="engineering-modal-form__checkbox">
            <input
              type="checkbox"
              checked={displayMode}
              onChange={(e) => setDisplayMode(e.target.checked)}
            />
            <span>Display</span>
          </label>
        </div>

        <div className="engineering-latex-preview" data-testid="latex-preview">
          {errorMsg ? (
            <span className="engineering-latex-error">{errorMsg}</span>
          ) : previewUrl ? (
            <img src={previewUrl} alt="LaTeX equation preview" />
          ) : null}
        </div>

        <div className="engineering-modal-form__actions">
          <button
            type="button"
            className="engineering-sidebar__pill-btn"
            onClick={onClose}
          >
            {t("buttons.cancel")}
          </button>
          <button
            type="submit"
            className="engineering-sidebar__pill-btn is-active"
            disabled={Boolean(errorMsg) || submitting}
            data-testid="latex-submit-btn"
          >
            {existingLatex
              ? t("engineering.latexUpdate")
              : t("engineering.latexInsert")}
          </button>
        </div>
      </form>
    </Dialog>
  );
};
