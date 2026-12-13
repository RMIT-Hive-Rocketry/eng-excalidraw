import type { ElementOrToolType } from "./types";
export const hasBackground = (type: ElementOrToolType) =>
  type === "rectangle" ||
  type === "stickynote" ||
  type === "iframe" ||
  type === "embeddable" ||
  type === "ellipse" ||
  type === "diamond" ||
  type === "line" ||
  type === "freedraw" ||
  type === "autoshape" ||
  type === "balloon" ||
  // tool-only type; makes the `G` background shortcut work for bucket fill
  type === "bucketfill";

export const hasFillStyle = (type: ElementOrToolType) =>
  hasBackground(type) && type !== "stickynote";

export const hasStrokeColor = (type: ElementOrToolType) =>
  type === "rectangle" ||
  type === "stickynote" ||
  type === "ellipse" ||
  type === "diamond" ||
  type === "freedraw" ||
  type === "arrow" ||
  type === "line" ||
  type === "text" ||
  type === "embeddable" ||
  type === "autoshape" ||
  type === "dimension_linear" ||
  type === "dimension_angular" ||
  type === "dimension_radial" ||
  type === "leader" ||
  type === "balloon" ||
  type === "electrical_symbol" ||
  type === "pid_symbol" ||
  type === "cg_marker" ||
  type === "cp_marker" ||
  type === "wire";

export const hasStrokeWidth = (type: ElementOrToolType) =>
  type === "rectangle" ||
  type === "iframe" ||
  type === "embeddable" ||
  type === "ellipse" ||
  type === "diamond" ||
  type === "freedraw" ||
  type === "arrow" ||
  type === "line" ||
  type === "autoshape" ||
  type === "dimension_linear" ||
  type === "dimension_angular" ||
  type === "dimension_radial" ||
  type === "leader" ||
  type === "balloon" ||
  type === "electrical_symbol" ||
  type === "pid_symbol" ||
  type === "cg_marker" ||
  type === "cp_marker" ||
  type === "wire";

export const hasStrokeStyle = (type: ElementOrToolType) =>
  type === "rectangle" ||
  type === "iframe" ||
  type === "embeddable" ||
  type === "ellipse" ||
  type === "diamond" ||
  type === "arrow" ||
  type === "line" ||
  type === "autoshape" ||
  type === "dimension_linear" ||
  type === "dimension_angular" ||
  type === "dimension_radial" ||
  type === "leader" ||
  type === "balloon" ||
  type === "electrical_symbol" ||
  type === "pid_symbol" ||
  type === "cg_marker" ||
  type === "cp_marker" ||
  type === "wire";

export const hasRoughness = (type: ElementOrToolType) =>
  hasStrokeStyle(type) || type === "stickynote";

export const hasFreedrawMode = (type: ElementOrToolType) => type === "freedraw";

export const canChangeRoundness = (type: ElementOrToolType) =>
  type === "rectangle" ||
  type === "iframe" ||
  type === "embeddable" ||
  type === "line" ||
  type === "diamond" ||
  type === "stickynote" ||
  type === "image";

export const toolIsArrow = (type: ElementOrToolType) =>
  type === "arrow" || type === "wire";

export const canHaveArrowheads = (type: ElementOrToolType) =>
  type === "arrow" || type === "wire";
