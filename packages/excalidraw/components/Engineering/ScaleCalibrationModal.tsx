import { useState } from "react";

import {
  ENGINEERING_UNITS,
  type EngineeringUnit,
} from "@excalidraw/engineering";

import { t } from "../../i18n";
import { useUIAppState } from "../../context/ui-appState";
import { useExcalidrawSetAppState } from "../App.context";
import { Dialog } from "../Dialog";

import "./Engineering.scss";

export const ScaleCalibrationModal = ({
  measuredPx,
  onClose,
}: {
  measuredPx: number;
  onClose: () => void;
}) => {
  const appState = useUIAppState();
  const setAppState = useExcalidrawSetAppState();

  const [knownLength, setKnownLength] = useState("100");
  const [unit, setUnit] = useState<EngineeringUnit>(
    appState.engineeringScale.unit === "px"
      ? "mm"
      : appState.engineeringScale.unit,
  );
  const [showScaleBar, setShowScaleBar] = useState(true);

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(knownLength);
    if (!Number.isFinite(numeric) || numeric <= 0 || measuredPx <= 0) {
      return;
    }
    const pixelsPerUnit = measuredPx / numeric;
    setAppState((prev) => ({
      engineeringScale: {
        ...prev.engineeringScale,
        pixelsPerUnit,
        unit,
        showScaleBar,
      },
      openDialog: null,
    }));
    onClose();
  };

  return (
    <Dialog
      size="small"
      onCloseRequest={onClose}
      title={t("engineering.calibrateScaleTitle")}
    >
      <form onSubmit={handleApply} className="engineering-modal-form">
        <p className="engineering-modal-form__hint">
          {t("engineering.measuredSpan")}:{" "}
          <strong>{measuredPx.toFixed(1)} px</strong>
        </p>
        <div className="engineering-sidebar__info-note" role="note">
          <span>{t("engineering.scaleLinearInfo")}</span>
        </div>
        <div className="engineering-modal-form__row">
          <label htmlFor="eng-cal-length">{t("engineering.knownLength")}</label>
          <input
            id="eng-cal-length"
            type="number"
            step="any"
            min="0.0001"
            value={knownLength}
            onChange={(e) => setKnownLength(e.target.value)}
            autoFocus
          />
          <select
            aria-label={t("engineering.unitLabel")}
            value={unit}
            onChange={(e) => setUnit(e.target.value as EngineeringUnit)}
          >
            {ENGINEERING_UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>
        <label className="engineering-modal-form__checkbox">
          <input
            type="checkbox"
            checked={showScaleBar}
            onChange={(e) => setShowScaleBar(e.target.checked)}
          />
          <span>{t("engineering.showScaleBar")}</span>
        </label>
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
          >
            {t("engineering.applyCalibration")}
          </button>
        </div>
      </form>
    </Dialog>
  );
};
