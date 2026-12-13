import { THEME } from "@excalidraw/common";
import { computeScaleBarSpec } from "@excalidraw/engineering";

import type { EngineeringLiveOverlay } from "../components/App.engineering";
import type { InteractiveCanvasAppState } from "../types";

const OVERLAY_PILL_FONT_SIZE_PX = 12;
const OVERLAY_PILL_CHAR_WIDTH_PX = 7.5;
const OVERLAY_PILL_PAD_X_PX = 14;
const OVERLAY_PILL_HEIGHT_PX = 22;
const OVERLAY_PILL_CORNER_RADIUS_PX = 5;

const OVERLAY_STROKE_WIDTH_PX = 1.5;
const OVERLAY_DASH_PATTERN_PX = [6, 4] as const;
const OVERLAY_DOT_PATTERN_PX = [2, 3] as const;
const SNAP_MARKER_RADIUS_PX = 5;
const MIDPOINT_DIAMOND_SCALE = 1.25;

const ANGULAR_VERTEX_DOT_RADIUS_PX = 3.5;
const ANGULAR_VERTEX_LABEL_OFFSET_Y_PX = 22;
const ANGULAR_CURSOR_NEAR_VERTEX_PX = 52;
const ANGULAR_CURSOR_LABEL_BELOW_OFFSET_Y_PX = 26;
const ANGULAR_CURSOR_LABEL_ABOVE_OFFSET_Y_PX = 24;

const SCHEMATIC_GHOST_ALPHA = 0.45;
const SCHEMATIC_ACTIVE_ALPHA = 0.85;
const SCHEMATIC_ARROW_HEAD_LENGTH_PX = 6;
const SCHEMATIC_ARROW_HEAD_ANGLE_RAD = Math.PI / 6;
const SCHEMATIC_PORT_RADIUS_PX = 3.5;
const SCHEMATIC_FOCUS_PORT_HALO_RADIUS_PX = 6;
const SCHEMATIC_SNAPPED_PORT_HALO_RADIUS_PX = 7;

const SCALE_BAR_OFFSET_X_PX = 18;
const SCALE_BAR_MIN_Y_PX = 40;
const SCALE_BAR_BOTTOM_MARGIN_PX = 74;
const SCALE_BAR_PAD_X_PX = 8;
const SCALE_BAR_BG_TOP_OFFSET_PX = 22;
const SCALE_BAR_BG_HEIGHT_PX = 32;
const SCALE_BAR_TICK_HEIGHT_PX = 5;
const SCALE_BAR_STROKE_WIDTH_PX = 1.5;
const SCALE_BAR_FONT_SIZE_PX = 11;

const OVERLAY_COLORS = {
  darkStroke: "#b4b0ff",
  lightStroke: "#6965db",
  darkBg: "rgba(24, 24, 27, 0.9)",
  lightBg: "rgba(255, 255, 255, 0.92)",
} as const;

const SCALE_BAR_COLORS = {
  darkFg: "#e4e4e7",
  lightFg: "#1e293b",
  darkBg: "rgba(24, 24, 27, 0.85)",
  lightBg: "rgba(255, 255, 255, 0.88)",
} as const;

const getScaledStrokeDash = (
  strokeStyle: string | undefined,
  zoom: number,
): number[] => {
  if (strokeStyle === "dashed") {
    return [
      OVERLAY_DASH_PATTERN_PX[0] / zoom,
      OVERLAY_DASH_PATTERN_PX[1] / zoom,
    ];
  }
  if (strokeStyle === "dotted") {
    return [OVERLAY_DOT_PATTERN_PX[0] / zoom, OVERLAY_DOT_PATTERN_PX[1] / zoom];
  }
  return [];
};

const drawOverlayPill = (
  context: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  centerY: number,
  zoom: number,
  bgColor: string,
  strokeColor: string,
) => {
  context.save();
  context.setLineDash([]);
  context.font = `${OVERLAY_PILL_FONT_SIZE_PX / zoom}px monospace`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  const measured =
    typeof context.measureText === "function"
      ? context.measureText(text).width
      : 0;
  const pillW =
    Math.max(measured, (text.length * OVERLAY_PILL_CHAR_WIDTH_PX) / zoom) +
    OVERLAY_PILL_PAD_X_PX / zoom;
  const pillH = OVERLAY_PILL_HEIGHT_PX / zoom;
  const left = centerX - pillW / 2;
  const top = centerY - pillH / 2;
  const r = Math.min(
    OVERLAY_PILL_CORNER_RADIUS_PX / zoom,
    pillW / 2,
    pillH / 2,
  );

  context.beginPath();
  context.moveTo(left + r, top);
  context.lineTo(left + pillW - r, top);
  context.quadraticCurveTo(left + pillW, top, left + pillW, top + r);
  context.lineTo(left + pillW, top + pillH - r);
  context.quadraticCurveTo(
    left + pillW,
    top + pillH,
    left + pillW - r,
    top + pillH,
  );
  context.lineTo(left + r, top + pillH);
  context.quadraticCurveTo(left, top + pillH, left, top + pillH - r);
  context.lineTo(left, top + r);
  context.quadraticCurveTo(left, top, left + r, top);
  context.closePath();

  context.fillStyle = bgColor;
  context.fill();
  context.lineWidth = 1 / zoom;
  context.strokeStyle = strokeColor;
  context.stroke();
  context.fillStyle = strokeColor;
  context.fillText(text, centerX, centerY);
  context.restore();
};

export const renderEngineeringInteractiveOverlay = (
  context: CanvasRenderingContext2D,
  engOverlay: EngineeringLiveOverlay,
  appState: Pick<
    InteractiveCanvasAppState,
    "theme" | "zoom" | "scrollX" | "scrollY"
  >,
  selectionColor?: string,
) => {
  context.save();
  const strokeColor =
    selectionColor ||
    (appState.theme === THEME.DARK
      ? OVERLAY_COLORS.darkStroke
      : OVERLAY_COLORS.lightStroke);
  const bgColor =
    appState.theme === THEME.DARK
      ? OVERLAY_COLORS.darkBg
      : OVERLAY_COLORS.lightBg;
  context.strokeStyle = strokeColor;
  context.lineWidth = OVERLAY_STROKE_WIDTH_PX / appState.zoom.value;
  context.setLineDash([
    OVERLAY_DASH_PATTERN_PX[0] / appState.zoom.value,
    OVERLAY_DASH_PATTERN_PX[1] / appState.zoom.value,
  ]);

  if (engOverlay.kind === "line") {
    context.beginPath();
    context.moveTo(
      engOverlay.start[0] + appState.scrollX,
      engOverlay.start[1] + appState.scrollY,
    );
    context.lineTo(
      engOverlay.end[0] + appState.scrollX,
      engOverlay.end[1] + appState.scrollY,
    );
    if (engOverlay.ext1) {
      context.moveTo(
        engOverlay.ext1[0][0] + appState.scrollX,
        engOverlay.ext1[0][1] + appState.scrollY,
      );
      context.lineTo(
        engOverlay.ext1[1][0] + appState.scrollX,
        engOverlay.ext1[1][1] + appState.scrollY,
      );
    }
    if (engOverlay.ext2) {
      context.moveTo(
        engOverlay.ext2[0][0] + appState.scrollX,
        engOverlay.ext2[0][1] + appState.scrollY,
      );
      context.lineTo(
        engOverlay.ext2[1][0] + appState.scrollX,
        engOverlay.ext2[1][1] + appState.scrollY,
      );
    }
    context.stroke();

    const snapRadius = SNAP_MARKER_RADIUS_PX / appState.zoom.value;
    if (engOverlay.snappedStart) {
      context.setLineDash([]);
      context.beginPath();
      context.arc(
        engOverlay.snappedStart[0] + appState.scrollX,
        engOverlay.snappedStart[1] + appState.scrollY,
        snapRadius,
        0,
        Math.PI * 2,
      );
      context.stroke();
    }
    if (engOverlay.snappedEnd) {
      context.setLineDash([]);
      context.beginPath();
      context.arc(
        engOverlay.snappedEnd[0] + appState.scrollX,
        engOverlay.snappedEnd[1] + appState.scrollY,
        snapRadius,
        0,
        Math.PI * 2,
      );
      context.stroke();
    }

    const midX =
      (engOverlay.start[0] + engOverlay.end[0]) / 2 + appState.scrollX;
    const midY =
      (engOverlay.start[1] + engOverlay.end[1]) / 2 + appState.scrollY;
    drawOverlayPill(
      context,
      engOverlay.label,
      midX,
      midY,
      appState.zoom.value,
      bgColor,
      strokeColor,
    );
  } else if (engOverlay.kind === "snap_point") {
    const sx = engOverlay.point[0] + appState.scrollX;
    const sy = engOverlay.point[1] + appState.scrollY;
    const r = SNAP_MARKER_RADIUS_PX / appState.zoom.value;
    context.setLineDash([]);
    context.fillStyle = bgColor;
    if (engOverlay.snapKind === "corner") {
      context.fillRect(sx - r, sy - r, r * 2, r * 2);
      context.strokeRect(sx - r, sy - r, r * 2, r * 2);
    } else if (engOverlay.snapKind === "midpoint") {
      context.beginPath();
      context.moveTo(sx, sy - r * MIDPOINT_DIAMOND_SCALE);
      context.lineTo(sx + r * MIDPOINT_DIAMOND_SCALE, sy);
      context.lineTo(sx, sy + r * MIDPOINT_DIAMOND_SCALE);
      context.lineTo(sx - r * MIDPOINT_DIAMOND_SCALE, sy);
      context.closePath();
      context.fill();
      context.stroke();
    } else {
      context.beginPath();
      context.arc(sx, sy, r, 0, Math.PI * 2);
      context.fill();
      context.stroke();
    }
  } else if (engOverlay.kind === "angular") {
    const zoom = appState.zoom.value;
    if (engOverlay.vertex && engOverlay.rayA) {
      context.beginPath();
      context.moveTo(
        engOverlay.vertex[0] + appState.scrollX,
        engOverlay.vertex[1] + appState.scrollY,
      );
      context.lineTo(
        engOverlay.rayA[0] + appState.scrollX,
        engOverlay.rayA[1] + appState.scrollY,
      );
      if (engOverlay.rayB) {
        context.moveTo(
          engOverlay.vertex[0] + appState.scrollX,
          engOverlay.vertex[1] + appState.scrollY,
        );
        context.lineTo(
          engOverlay.rayB[0] + appState.scrollX,
          engOverlay.rayB[1] + appState.scrollY,
        );
      }
      context.stroke();
    }

    const vertexX = engOverlay.vertex
      ? engOverlay.vertex[0] + appState.scrollX
      : null;
    const vertexY = engOverlay.vertex
      ? engOverlay.vertex[1] + appState.scrollY
      : null;

    if (vertexX !== null && vertexY !== null) {
      context.save();
      context.setLineDash([]);
      context.fillStyle = strokeColor;
      context.beginPath();
      context.arc(
        vertexX,
        vertexY,
        ANGULAR_VERTEX_DOT_RADIUS_PX / zoom,
        0,
        Math.PI * 2,
      );
      context.fill();
      context.restore();
    }

    if (engOverlay.label && vertexX !== null && vertexY !== null) {
      drawOverlayPill(
        context,
        engOverlay.label,
        vertexX,
        vertexY - ANGULAR_VERTEX_LABEL_OFFSET_Y_PX / zoom,
        zoom,
        bgColor,
        strokeColor,
      );
    }

    const cursorX = engOverlay.cursor[0] + appState.scrollX;
    const cursorY = engOverlay.cursor[1] + appState.scrollY;
    const nearVertexLabel =
      Boolean(engOverlay.label) &&
      vertexX !== null &&
      vertexY !== null &&
      Math.hypot(cursorX - vertexX, cursorY - vertexY) * zoom <
        ANGULAR_CURSOR_NEAR_VERTEX_PX;
    const cursorPillY = nearVertexLabel
      ? cursorY + ANGULAR_CURSOR_LABEL_BELOW_OFFSET_Y_PX / zoom
      : cursorY - ANGULAR_CURSOR_LABEL_ABOVE_OFFSET_Y_PX / zoom;
    drawOverlayPill(
      context,
      engOverlay.stepLabel,
      cursorX,
      cursorPillY,
      zoom,
      bgColor,
      strokeColor,
    );
  } else if (engOverlay.kind === "leader" && engOverlay.points.length >= 2) {
    context.beginPath();
    context.moveTo(
      engOverlay.points[0][0] + appState.scrollX,
      engOverlay.points[0][1] + appState.scrollY,
    );
    for (let i = 1; i < engOverlay.points.length; i++) {
      context.lineTo(
        engOverlay.points[i][0] + appState.scrollX,
        engOverlay.points[i][1] + appState.scrollY,
      );
    }
    context.stroke();
  } else if (engOverlay.kind === "rect") {
    context.strokeRect(
      engOverlay.x + appState.scrollX,
      engOverlay.y + appState.scrollY,
      engOverlay.width,
      engOverlay.height,
    );
  } else if (engOverlay.kind === "schematic_preview") {
    const zoom = appState.zoom.value;
    context.save();
    context.translate(appState.scrollX, appState.scrollY);
    context.globalAlpha = engOverlay.isGhost
      ? SCHEMATIC_GHOST_ALPHA
      : SCHEMATIC_ACTIVE_ALPHA;
    context.fillStyle = strokeColor;
    context.strokeStyle = strokeColor;
    context.lineWidth = Math.max(
      OVERLAY_STROKE_WIDTH_PX / zoom,
      OVERLAY_STROKE_WIDTH_PX,
    );

    for (const prim of engOverlay.primitives) {
      context.save();
      if (prim.kind === "line") {
        context.setLineDash(getScaledStrokeDash(prim.strokeStyle, zoom));
        if (prim.points.length >= 2) {
          context.beginPath();
          context.moveTo(prim.points[0][0], prim.points[0][1]);
          for (let i = 1; i < prim.points.length; i++) {
            context.lineTo(prim.points[i][0], prim.points[i][1]);
          }
          if (prim.polygon) {
            context.closePath();
            if (prim.filled) {
              context.fill();
            }
          }
          context.stroke();
        }
      } else if (prim.kind === "rectangle") {
        context.setLineDash(getScaledStrokeDash(prim.strokeStyle, zoom));
        context.translate(prim.cx, prim.cy);
        context.rotate(prim.angle);
        if (prim.filled) {
          context.fillRect(
            -prim.width / 2,
            -prim.height / 2,
            prim.width,
            prim.height,
          );
        } else {
          context.strokeRect(
            -prim.width / 2,
            -prim.height / 2,
            prim.width,
            prim.height,
          );
        }
      } else if (prim.kind === "ellipse") {
        context.setLineDash(getScaledStrokeDash(prim.strokeStyle, zoom));
        context.translate(prim.cx, prim.cy);
        context.rotate(prim.angle);
        context.beginPath();
        context.ellipse(
          0,
          0,
          prim.width / 2,
          prim.height / 2,
          0,
          0,
          Math.PI * 2,
        );
        if (prim.filled) {
          context.fill();
        } else {
          context.stroke();
        }
      } else if (prim.kind === "arrow") {
        context.setLineDash([]);
        if (prim.points.length >= 2) {
          const p0 = prim.points[0];
          const pN = prim.points[prim.points.length - 1];
          const pPrev = prim.points[prim.points.length - 2];
          context.beginPath();
          context.moveTo(p0[0], p0[1]);
          for (let i = 1; i < prim.points.length; i++) {
            context.lineTo(prim.points[i][0], prim.points[i][1]);
          }
          const ang = Math.atan2(pN[1] - pPrev[1], pN[0] - pPrev[0]);
          const headLen = SCHEMATIC_ARROW_HEAD_LENGTH_PX;
          context.moveTo(pN[0], pN[1]);
          context.lineTo(
            pN[0] - headLen * Math.cos(ang - SCHEMATIC_ARROW_HEAD_ANGLE_RAD),
            pN[1] - headLen * Math.sin(ang - SCHEMATIC_ARROW_HEAD_ANGLE_RAD),
          );
          context.moveTo(pN[0], pN[1]);
          context.lineTo(
            pN[0] - headLen * Math.cos(ang + SCHEMATIC_ARROW_HEAD_ANGLE_RAD),
            pN[1] - headLen * Math.sin(ang + SCHEMATIC_ARROW_HEAD_ANGLE_RAD),
          );
          context.stroke();
        }
      } else if (prim.kind === "text") {
        context.setLineDash([]);
        context.font = `${prim.fontSize}px monospace`;
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText(prim.text, prim.cx, prim.cy);
      }
      context.restore();
    }

    context.setLineDash([]);
    const portRadius = SCHEMATIC_PORT_RADIUS_PX / zoom;
    const haloRadius = SCHEMATIC_SNAPPED_PORT_HALO_RADIUS_PX / zoom;
    for (const [px, py] of engOverlay.ports) {
      context.beginPath();
      context.arc(px, py, portRadius, 0, Math.PI * 2);
      context.fill();
    }
    if (
      engOverlay.isGhost &&
      !engOverlay.snappedStart &&
      engOverlay.ports.length > 0
    ) {
      context.beginPath();
      context.arc(
        engOverlay.ports[0][0],
        engOverlay.ports[0][1],
        SCHEMATIC_FOCUS_PORT_HALO_RADIUS_PX / zoom,
        0,
        Math.PI * 2,
      );
      context.stroke();
    }
    if (engOverlay.snappedStart) {
      context.beginPath();
      context.arc(
        engOverlay.snappedStart[0],
        engOverlay.snappedStart[1],
        haloRadius,
        0,
        Math.PI * 2,
      );
      context.stroke();
    }
    if (engOverlay.snappedEnd) {
      context.beginPath();
      context.arc(
        engOverlay.snappedEnd[0],
        engOverlay.snappedEnd[1],
        haloRadius,
        0,
        Math.PI * 2,
      );
      context.stroke();
    }
    context.restore();
  }
  context.restore();
};

export const renderEngineeringScaleBar = (
  context: CanvasRenderingContext2D,
  appState: Pick<
    InteractiveCanvasAppState,
    "engineeringScale" | "theme" | "zoom"
  >,
  normalizedHeight: number,
) => {
  if (!appState.engineeringScale?.showScaleBar) {
    return;
  }
  const spec = computeScaleBarSpec(
    appState.zoom.value,
    appState.engineeringScale,
  );
  const barX = SCALE_BAR_OFFSET_X_PX;
  const barY = Math.max(
    SCALE_BAR_MIN_Y_PX,
    normalizedHeight - SCALE_BAR_BOTTOM_MARGIN_PX,
  );
  const fgColor =
    appState.theme === THEME.DARK
      ? SCALE_BAR_COLORS.darkFg
      : SCALE_BAR_COLORS.lightFg;
  const bgColor =
    appState.theme === THEME.DARK
      ? SCALE_BAR_COLORS.darkBg
      : SCALE_BAR_COLORS.lightBg;

  context.save();
  context.fillStyle = bgColor;
  context.fillRect(
    barX - SCALE_BAR_PAD_X_PX,
    barY - SCALE_BAR_BG_TOP_OFFSET_PX,
    spec.barScreenPx + SCALE_BAR_PAD_X_PX * 2,
    SCALE_BAR_BG_HEIGHT_PX,
  );
  context.strokeStyle = fgColor;
  context.lineWidth = SCALE_BAR_STROKE_WIDTH_PX;
  context.beginPath();
  context.moveTo(barX, barY - SCALE_BAR_TICK_HEIGHT_PX);
  context.lineTo(barX, barY);
  context.lineTo(barX + spec.barScreenPx, barY);
  context.lineTo(barX + spec.barScreenPx, barY - SCALE_BAR_TICK_HEIGHT_PX);
  context.stroke();
  context.fillStyle = fgColor;
  context.font = `600 ${SCALE_BAR_FONT_SIZE_PX}px monospace`;
  context.textAlign = "left";
  context.textBaseline = "bottom";
  context.fillText(spec.label, barX, barY - SCALE_BAR_TICK_HEIGHT_PX);
  context.restore();
};
