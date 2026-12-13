import clsx from "clsx";
import { pointFrom, type LocalPoint } from "@excalidraw/math";
import { round } from "@excalidraw/math";
import { CaptureUpdateAction } from "@excalidraw/history";
import {
  formatBalloonLabel,
  getEngineeringData,
  pxToWorld,
  worldToPx,
  type EngineeringElementData,
} from "@excalidraw/engineering";
import { useEffect, useState } from "react";

import {
  getBoundTextElement,
  isArrowElement,
  isTextElement,
  newElementWith,
  redrawTextBoundingBox,
  type Scene,
} from "@excalidraw/element";

import type {
  ExcalidrawArrowElement,
  ExcalidrawLinearElement,
  NonDeletedExcalidrawElement,
} from "@excalidraw/element/types";

import { t } from "../../i18n";
import { useExcalidrawSetAppState } from "../App.context";
import { isLinearDimensionBoundToObject } from "../App.engineering";
import {
  updateElementByIdImmutably,
  updateElementsImmutably,
} from "../Engineering/immutableUpdate";

import type { AppClassProperties, AppState } from "../../types";

const MIN_EDITABLE_LENGTH_PX = 1e-4;
const MIN_PROPERTY_CHANGE_EPSILON = 1e-5;
const MIN_ARC_RADIUS_INPUT_PX = 10;

interface EngineeringPropsProps {
  element: NonDeletedExcalidrawElement;
  scene: Scene;
  appState: AppState;
  app: AppClassProperties;
}

const EngineeringProps = ({
  element,
  scene,
  appState,
  app,
}: EngineeringPropsProps) => {
  const setAppState = useExcalidrawSetAppState();
  const eng = getEngineeringData(element);
  const scale = appState.engineeringScale;

  const isLinear = element.type === "line" || element.type === "arrow";
  const isBoundLinearDim = isLinearDimensionBoundToObject(
    element,
    scene.getNonDeletedElementsMap(),
  );
  const points = isLinear ? element.points : null;
  const p0 = points?.[0];
  const pLast = points && points.length >= 2 ? points[points.length - 1] : null;
  const dx = p0 && pLast ? pLast[0] - p0[0] : 0;
  const dy = p0 && pLast ? pLast[1] - p0[1] : 0;
  const lengthPx = Math.hypot(dx, dy);
  const displayLength = round(pxToWorld(lengthPx, scale), scale.precision);
  const bearingDeg = round(
    ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360,
    1,
  );

  const [lengthInput, setLengthInput] = useState(String(displayLength));
  const [bearingInput, setBearingInput] = useState(String(bearingDeg));
  const [toleranceInput, setToleranceInput] = useState(
    eng && "tolerance" in eng ? eng.tolerance ?? "" : "",
  );
  const [overrideInput, setOverrideInput] = useState(
    eng && "overrideText" in eng ? eng.overrideText ?? "" : "",
  );
  const [offsetInput, setOffsetInput] = useState(
    eng?.kind === "dimension_linear" ? String(round(eng.offset, 1)) : "",
  );
  const [arcRadiusInput, setArcRadiusInput] = useState(
    eng?.kind === "dimension_angular" ? String(round(eng.arcRadius, 1)) : "",
  );
  const [balloonNumInput, setBalloonNumInput] = useState(
    eng?.kind === "balloon" ? String(eng.number) : "",
  );
  const [balloonPrefixInput, setBalloonPrefixInput] = useState(
    eng?.kind === "balloon" ? eng.prefix : "",
  );

  useEffect(() => {
    setLengthInput(String(displayLength));
    setBearingInput(String(bearingDeg));
  }, [displayLength, bearingDeg]);

  useEffect(() => {
    setToleranceInput(eng && "tolerance" in eng ? eng.tolerance ?? "" : "");
    setOverrideInput(
      eng && "overrideText" in eng ? eng.overrideText ?? "" : "",
    );
    setOffsetInput(
      eng?.kind === "dimension_linear" ? String(round(eng.offset, 1)) : "",
    );
    setArcRadiusInput(
      eng?.kind === "dimension_angular" ? String(round(eng.arcRadius, 1)) : "",
    );
    setBalloonNumInput(eng?.kind === "balloon" ? String(eng.number) : "");
    setBalloonPrefixInput(eng?.kind === "balloon" ? eng.prefix : "");
  }, [element.id, eng]);

  const updateEngineeringData = (nextEng: EngineeringElementData) => {
    updateElementByIdImmutably(
      app,
      element.id,
      {
        customData: {
          ...element.customData,
          engineering: nextEng,
        },
      },
      CaptureUpdateAction.IMMEDIATELY,
      scene,
    );
  };

  const commitBalloonEdit = (
    nextEng: Extract<EngineeringElementData, { kind: "balloon" }>,
    nextLabel: string,
  ) => {
    const boundText = getBoundTextElement(
      element,
      scene.getNonDeletedElementsMap(),
    );
    updateElementsImmutably(
      app,
      (el) => {
        if (el.id === element.id) {
          return newElementWith(el, {
            customData: {
              ...el.customData,
              engineering: nextEng,
            },
          });
        }
        if (boundText && el.id === boundText.id && isTextElement(el)) {
          return newElementWith(el, {
            text: nextLabel,
            originalText: nextLabel,
          });
        }
        return el;
      },
      CaptureUpdateAction.IMMEDIATELY,
      scene,
    );
    if (boundText) {
      const elementsMap = scene.getNonDeletedElementsMap();
      const latestText = elementsMap.get(boundText.id);
      const latestContainer = elementsMap.get(element.id);
      if (latestText && isTextElement(latestText) && latestContainer) {
        redrawTextBoundingBox(
          latestText,
          latestContainer,
          scene,
          app.renderEnvironment,
        );
      }
    }
  };

  const warnBoundDimensionLengthUnsupported = () => {
    setAppState({
      toast: {
        message: t("engineering.boundDimensionLengthEditUnsupportedToast"),
        closable: true,
      },
    });
  };

  const commitLength = () => {
    if (isBoundLinearDim) {
      setLengthInput(String(displayLength));
      warnBoundDimensionLengthUnsupported();
      return;
    }
    if (!isLinear || !points || !p0 || lengthPx <= MIN_EDITABLE_LENGTH_PX) {
      return;
    }
    const parsed = Number(lengthInput.trim());
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setLengthInput(String(displayLength));
      return;
    }
    const targetPx = worldToPx(parsed, scale);
    const factor = targetPx / lengthPx;
    if (
      !Number.isFinite(factor) ||
      Math.abs(factor - 1) < MIN_PROPERTY_CHANGE_EPSILON
    ) {
      return;
    }
    const nextPoints = points.map((pt, idx) =>
      idx === 0
        ? pt
        : pointFrom<LocalPoint>(
            p0[0] + (pt[0] - p0[0]) * factor,
            p0[1] + (pt[1] - p0[1]) * factor,
          ),
    );
    updateElementByIdImmutably<ExcalidrawLinearElement>(
      app,
      element.id,
      { points: nextPoints },
      CaptureUpdateAction.IMMEDIATELY,
      scene,
    );
  };

  const commitBearing = () => {
    if (
      !isLinear ||
      !points ||
      !p0 ||
      !pLast ||
      lengthPx <= MIN_EDITABLE_LENGTH_PX
    ) {
      return;
    }
    const parsedDeg = Number(bearingInput.trim());
    if (!Number.isFinite(parsedDeg)) {
      setBearingInput(String(bearingDeg));
      return;
    }
    const currentRad = Math.atan2(dy, dx);
    const targetRad = (parsedDeg * Math.PI) / 180;
    const delta = targetRad - currentRad;
    if (Math.abs(delta) < MIN_PROPERTY_CHANGE_EPSILON) {
      return;
    }
    const cos = Math.cos(delta);
    const sin = Math.sin(delta);
    const nextPoints = points.map((pt, idx) => {
      if (idx === 0) {
        return pt;
      }
      const rx = pt[0] - p0[0];
      const ry = pt[1] - p0[1];
      return pointFrom<LocalPoint>(
        p0[0] + rx * cos - ry * sin,
        p0[1] + rx * sin + ry * cos,
      );
    });
    updateElementByIdImmutably<ExcalidrawLinearElement>(
      app,
      element.id,
      { points: nextPoints },
      CaptureUpdateAction.IMMEDIATELY,
      scene,
    );
  };

  if (!isLinear && !eng) {
    return null;
  }

  return (
    <div className="exc-stats__engineering">
      {isLinear && pLast && (
        <>
          <div className="exc-stats__eng-row">
            <label className="exc-stats__eng-label">
              {t("engineering.lengthLabel")} ({scale.unit})
            </label>
            <input
              className="exc-stats__eng-input"
              aria-label={t("engineering.lengthLabel")}
              value={lengthInput}
              readOnly={isBoundLinearDim}
              onClick={() => {
                if (isBoundLinearDim) {
                  warnBoundDimensionLengthUnsupported();
                }
              }}
              onChange={(e) => {
                if (!isBoundLinearDim) {
                  setLengthInput(e.target.value);
                }
              }}
              onBlur={isBoundLinearDim ? undefined : commitLength}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  commitLength();
                  app.focusContainer();
                }
              }}
            />
          </div>
          <div className="exc-stats__eng-row">
            <label className="exc-stats__eng-label">
              {t("engineering.bearingLabel")} (°)
            </label>
            <input
              className="exc-stats__eng-input"
              aria-label={t("engineering.bearingLabel")}
              value={bearingInput}
              onChange={(e) => setBearingInput(e.target.value)}
              onBlur={commitBearing}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  commitBearing();
                  app.focusContainer();
                }
              }}
            />
          </div>
        </>
      )}

      {eng &&
        (eng.kind === "dimension_linear" ||
          eng.kind === "dimension_angular" ||
          eng.kind === "dimension_radial") && (
          <>
            <div className="exc-stats__eng-row">
              <label className="exc-stats__eng-label">
                {t("engineering.toleranceLabel")}
              </label>
              <input
                className="exc-stats__eng-input"
                aria-label={t("engineering.toleranceLabel")}
                placeholder="±0.05"
                value={toleranceInput}
                onChange={(e) => setToleranceInput(e.target.value)}
                onBlur={() =>
                  updateEngineeringData({
                    ...eng,
                    tolerance: toleranceInput,
                  })
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    updateEngineeringData({
                      ...eng,
                      tolerance: toleranceInput,
                    });
                    app.focusContainer();
                  }
                }}
              />
            </div>

            <div className="exc-stats__eng-row">
              <label className="exc-stats__eng-label">
                {t("engineering.labelOverride")}
              </label>
              <input
                className="exc-stats__eng-input"
                aria-label={t("engineering.labelOverride")}
                placeholder="Auto"
                value={overrideInput}
                onChange={(e) => setOverrideInput(e.target.value)}
                onBlur={() =>
                  updateEngineeringData({
                    ...eng,
                    overrideText: overrideInput,
                  })
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    updateEngineeringData({
                      ...eng,
                      overrideText: overrideInput,
                    });
                    app.focusContainer();
                  }
                }}
              />
            </div>

            {eng.kind === "dimension_linear" && (
              <div className="exc-stats__eng-row">
                <label className="exc-stats__eng-label">
                  {t("engineering.dimOffsetLabel")}
                </label>
                <input
                  className="exc-stats__eng-input"
                  aria-label={t("engineering.dimOffsetLabel")}
                  value={offsetInput}
                  onChange={(e) => setOffsetInput(e.target.value)}
                  onBlur={() => {
                    const v = Number(offsetInput.trim());
                    if (Number.isFinite(v)) {
                      updateEngineeringData({ ...eng, offset: v });
                    } else {
                      setOffsetInput(String(round(eng.offset, 1)));
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      const v = Number(offsetInput.trim());
                      if (Number.isFinite(v)) {
                        updateEngineeringData({ ...eng, offset: v });
                      }
                      app.focusContainer();
                    }
                  }}
                />
              </div>
            )}

            {eng.kind === "dimension_angular" && (
              <>
                <div className="exc-stats__eng-row">
                  <label className="exc-stats__eng-label">
                    {t("engineering.arcRadiusLabel")}
                  </label>
                  <input
                    className="exc-stats__eng-input"
                    aria-label={t("engineering.arcRadiusLabel")}
                    value={arcRadiusInput}
                    onChange={(e) => setArcRadiusInput(e.target.value)}
                    onBlur={() => {
                      const v = Number(arcRadiusInput.trim());
                      if (Number.isFinite(v) && v >= MIN_ARC_RADIUS_INPUT_PX) {
                        updateEngineeringData({ ...eng, arcRadius: v });
                      } else {
                        setArcRadiusInput(String(round(eng.arcRadius, 1)));
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        const v = Number(arcRadiusInput.trim());
                        if (
                          Number.isFinite(v) &&
                          v >= MIN_ARC_RADIUS_INPUT_PX
                        ) {
                          updateEngineeringData({ ...eng, arcRadius: v });
                        }
                        app.focusContainer();
                      }
                    }}
                  />
                </div>
                <div className="exc-stats__eng-row">
                  <span className="exc-stats__eng-label">
                    {t("engineering.angleSpanLabel")}
                  </span>
                  <div
                    className="exc-stats__eng-segmented"
                    role="radiogroup"
                    aria-label={t("engineering.angleSpanLabel")}
                  >
                    <button
                      type="button"
                      role="radio"
                      aria-checked={!eng.useLargerAngle}
                      className={clsx("exc-stats__eng-segmented-btn", {
                        "is-active": !eng.useLargerAngle,
                      })}
                      onClick={() =>
                        updateEngineeringData({
                          ...eng,
                          useLargerAngle: false,
                        })
                      }
                      data-testid="stats-angular-smaller-btn"
                    >
                      {t("engineering.angleSmaller")}
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={Boolean(eng.useLargerAngle)}
                      className={clsx("exc-stats__eng-segmented-btn", {
                        "is-active": Boolean(eng.useLargerAngle),
                      })}
                      onClick={() =>
                        updateEngineeringData({
                          ...eng,
                          useLargerAngle: true,
                        })
                      }
                      data-testid="stats-angular-larger-btn"
                    >
                      {t("engineering.angleLarger")}
                    </button>
                  </div>
                </div>
              </>
            )}

            {eng.kind === "dimension_radial" && (
              <div className="exc-stats__eng-row">
                <label className="exc-stats__eng-label">
                  {t("engineering.radialModeLabel")}
                </label>
                <button
                  type="button"
                  className="exc-stats__eng-toggle"
                  onClick={() => {
                    const nextMode =
                      eng.mode === "radius" ? "diameter" : "radius";
                    if (isArrowElement(element)) {
                      updateElementByIdImmutably<ExcalidrawArrowElement>(
                        app,
                        element.id,
                        {
                          startArrowhead:
                            nextMode === "diameter" ? "arrow" : null,
                          customData: {
                            ...element.customData,
                            engineering: { ...eng, mode: nextMode },
                          },
                        },
                        CaptureUpdateAction.IMMEDIATELY,
                        scene,
                      );
                    } else {
                      updateEngineeringData({ ...eng, mode: nextMode });
                    }
                  }}
                >
                  {eng.mode === "diameter" ? "Ø Diameter" : "R Radius"}
                </button>
              </div>
            )}
          </>
        )}

      {eng?.kind === "balloon" && (
        <>
          <div className="exc-stats__eng-row">
            <label className="exc-stats__eng-label">
              {t("engineering.balloonNumberLabel")}
            </label>
            <input
              className="exc-stats__eng-input"
              aria-label={t("engineering.balloonNumberLabel")}
              value={balloonNumInput}
              onChange={(e) => setBalloonNumInput(e.target.value)}
              onBlur={() => {
                const v = Number(balloonNumInput.trim());
                if (Number.isFinite(v) && v >= 1) {
                  const nextNum = Math.floor(v);
                  const nextLabel = formatBalloonLabel(
                    nextNum,
                    eng.prefix,
                    eng.style,
                  );
                  commitBalloonEdit({ ...eng, number: nextNum }, nextLabel);
                } else {
                  setBalloonNumInput(String(eng.number));
                }
              }}
            />
          </div>
          <div className="exc-stats__eng-row">
            <label className="exc-stats__eng-label">
              {t("engineering.balloonPrefixLabel")}
            </label>
            <input
              className="exc-stats__eng-input"
              aria-label={t("engineering.balloonPrefixLabel")}
              value={balloonPrefixInput}
              onChange={(e) => setBalloonPrefixInput(e.target.value)}
              onBlur={() => {
                const nextPrefix = balloonPrefixInput;
                const nextLabel = formatBalloonLabel(
                  eng.number,
                  nextPrefix,
                  eng.style,
                );
                commitBalloonEdit({ ...eng, prefix: nextPrefix }, nextLabel);
              }}
            />
          </div>
        </>
      )}
    </div>
  );
};

export default EngineeringProps;
