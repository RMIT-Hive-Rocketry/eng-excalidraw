import {
  getGridPoint,
  getLineHeight,
  getSizeFromPoints,
  KEYS,
  matchKey,
  randomId,
  TEXT_ALIGN,
  VERTICAL_ALIGN,
  FONT_FAMILY,
} from "@excalidraw/common";
import {
  bindBindingElementToFixedPoint,
  computeLinearDimensionOffsetForSnaps,
  findDimensionSnapTarget,
  getBoundTextElement,
  getLineHeightInPx,
  getLockedLinearCursorAlignSize,
  isBindableElement,
  LinearElementEditor,
  newArrowElement,
  newElement,
  newLinearElement,
  newTextElement,
  redrawTextBoundingBox,
  type DimensionSnapKind,
  type DimensionSnapTarget,
} from "@excalidraw/element";
import {
  DEFAULT_ANGULAR_ARC_RADIUS_PX,
  DEFAULT_DIMENSION_EXT_GAP_PX,
  DEFAULT_DIMENSION_EXT_OVERSHOOT_PX,
  DEFAULT_LINEAR_DIMENSION_OFFSET_PX,
  DEFAULT_ORTHOGONAL_SNAP_TOLERANCE_DEG,
  SCHEMATIC_DRAG_THRESHOLD,
  applyPidLabelToLayout,
  computeAnchoredSchematicLayout,
  computeAngularDimensionGeometry,
  computeDraggedSchematicLayout,
  computeLeaderPoints,
  computeLinearDimensionGeometry,
  formatAngleValue,
  formatBalloonLabel,
  formatLinearValue,
  formatRadialValue,
  getAerospaceMarkerById,
  getElectricalSymbolById,
  getEngineeringData,
  getNextBalloonNumber,
  getPidSymbolById,
  parseBalloonLabel,
  parseBalloonTextParts,
  snapDragEndToOrthogonal,
  snapPointToAngleIncrement,
  type AerospaceMarkerId,
  type ElectricalStandard,
  type ElectricalSymbolId,
  type PidSymbolId,
  type ResolvedSchematicPrimitive,
  type SchematicSymbolDefinition,
} from "@excalidraw/engineering";
import { pointDistance, pointFrom, type LocalPoint } from "@excalidraw/math";

import type {
  ExcalidrawElement,
  NonDeletedExcalidrawElement,
  ToolType,
} from "@excalidraw/element/types";

import { trackEvent } from "../analytics";
import { t } from "../i18n";

import {
  EngineeringDimensionEditor,
  isLinearDimensionBoundToObject,
} from "./Engineering/engineeringDimensionEditing";
import {
  canExpandPinnedPalettes,
  DEFAULT_PINNED_SYMBOL_PALETTES,
  ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY,
  ENGINEERING_PINNED_PALETTES_STORAGE_KEY,
  ENGINEERING_PINNED_PALETTE_VIEW_MODES_STORAGE_KEY,
  ENGINEERING_SYMBOL_REPEAT_HINT_SEEN_STORAGE_KEY,
  ENGINEERING_SYMBOL_REPEAT_HINT_WINDOW_MS,
  ENGINEERING_SYMBOL_ROTATE_HINT_SEEN_STORAGE_KEY,
  EngineeringPreferencesStore,
  PINNED_PALETTE_EXPANDED_MIN_VIEWPORT_WIDTH_PX,
  type ArrowPrefsSnapshot,
  type EngineeringSymbolPalette,
  type PinnedPaletteViewMode,
} from "./Engineering/engineeringPreferences";
import {
  EngineeringSceneCaches,
  POINTER_CHANGE_EPSILON_PX,
} from "./Engineering/engineeringSceneCaches";
import { EngineeringSchematicInserter } from "./Engineering/engineeringSchematicInserter";

import type React from "react";

import type App from "./App";
import type { PointerDownState } from "../types";

export {
  canExpandPinnedPalettes,
  DEFAULT_PINNED_SYMBOL_PALETTES,
  ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY,
  ENGINEERING_PINNED_PALETTES_STORAGE_KEY,
  ENGINEERING_PINNED_PALETTE_VIEW_MODES_STORAGE_KEY,
  ENGINEERING_SYMBOL_REPEAT_HINT_SEEN_STORAGE_KEY,
  ENGINEERING_SYMBOL_REPEAT_HINT_WINDOW_MS,
  ENGINEERING_SYMBOL_ROTATE_HINT_SEEN_STORAGE_KEY,
  isLinearDimensionBoundToObject,
  PINNED_PALETTE_EXPANDED_MIN_VIEWPORT_WIDTH_PX,
  type EngineeringSymbolPalette,
  type PinnedPaletteViewMode,
};

export type EngineeringToolType =
  | "wire"
  | "calibrate_scale"
  | "dimension_linear"
  | "dimension_angular"
  | "dimension_radial"
  | "leader"
  | "balloon"
  | "latex"
  | "electrical_symbol"
  | "pid_symbol"
  | "cg_marker"
  | "cp_marker";

const ENGINEERING_TOOL_SET = new Set<string>([
  "wire",
  "calibrate_scale",
  "dimension_linear",
  "dimension_angular",
  "dimension_radial",
  "leader",
  "balloon",
  "latex",
  "electrical_symbol",
  "pid_symbol",
  "cg_marker",
  "cp_marker",
]);

export const isEngineeringTool = (
  type: ToolType | "custom",
): type is EngineeringToolType => ENGINEERING_TOOL_SET.has(type);

export const MIN_TOOL_DRAG_DISTANCE_PX = 4;

const TOOL_LEADER_LANDING_LENGTH_PX = 72;
const LEADER_TEXT_OFFSET_X_PX = 6;
const LEADER_TEXT_OFFSET_Y_PX = 4;
const BALLOON_MIN_DIAMETER_PX = 38;
const BALLOON_CHAR_WIDTH_PX = 10;
const BALLOON_HORIZONTAL_PAD_PX = 18;
const BALLOON_CIRCLE_INSCRIPTION_RATIO = 0.7;
const BALLOON_FONT_SIZE_PX = 14;

export const ANGULAR_STEP_1_LABEL = "1/3: Click vertex";
export const ANGULAR_STEP_2_LABEL = "2/3: Click 1st ray";
export const ANGULAR_STEP_3_LABEL = "3/3: Click 2nd ray (Shift: 10°)";

export type EngineeringLiveOverlay =
  | {
      kind: "line";
      start: [number, number];
      end: [number, number];
      label: string;
      offset?: number;
      ext1?: [[number, number], [number, number]];
      ext2?: [[number, number], [number, number]];
      snappedStart?: [number, number] | null;
      snappedEnd?: [number, number] | null;
    }
  | {
      kind: "snap_point";
      point: [number, number];
      snapKind: DimensionSnapKind;
    }
  | {
      kind: "angular";
      step: 1 | 2 | 3;
      stepLabel: string;
      cursor: [number, number];
      vertex?: [number, number];
      rayA?: [number, number];
      rayB?: [number, number];
      label?: string;
    }
  | {
      kind: "leader";
      points: readonly [number, number][];
      label: string;
    }
  | {
      kind: "rect";
      x: number;
      y: number;
      width: number;
      height: number;
      label: string;
    }
  | {
      kind: "schematic_preview";
      primitives: readonly ResolvedSchematicPrimitive[];
      ports: readonly [number, number][];
      snappedStart?: [number, number] | null;
      snappedEnd?: [number, number] | null;
      isGhost?: boolean;
    };

export class AppEngineering {
  private readonly prefs: EngineeringPreferencesStore;
  private readonly caches: EngineeringSceneCaches;
  private readonly dimensionEditor: EngineeringDimensionEditor;
  private readonly schematicInserter: EngineeringSchematicInserter;

  private dragState: {
    tool:
      | "calibrate_scale"
      | "dimension_linear"
      | "dimension_radial"
      | "balloon"
      | "latex"
      | "electrical_symbol"
      | "pid_symbol"
      | "cg_marker"
      | "cp_marker";
    start: [number, number];
    rawStart: [number, number];
    current: [number, number];
    altKey: boolean;
    ctrlOrCmd?: boolean;
    snappedStart?: [number, number] | null;
    snappedEnd?: [number, number] | null;
    startSnap?: DimensionSnapTarget | null;
    endSnap?: DimensionSnapTarget | null;
  } | null = null;

  private hoverSnap: DimensionSnapTarget | null = null;
  private angularHoverPoint: [number, number] | null = null;
  private symbolHoverPoint: [number, number] | null = null;
  private symbolHoverSnappedPort: [number, number] | null = null;

  private angularState: {
    vertex: [number, number];
    rayA: [number, number] | null;
    hover: [number, number];
  } | null = null;

  private leaderState: {
    target: [number, number];
    elbow: [number, number] | null;
    hover: [number, number];
  } | null = null;

  private listeners = new Set<() => void>();
  private pendingElectricalSymbolId: ElectricalSymbolId | null = null;
  private pendingPidSymbolId: PidSymbolId | null = null;
  private symbolPlacementRotationSteps: 0 | 1 | 2 | 3 = 0;
  private keepToolActiveOnPointerUp = false;
  private lastBalloonFingerprint = "";
  private lastBalloonElementsRef:
    | readonly NonDeletedExcalidrawElement[]
    | null = null;
  private pendingSyncedBalloonCounter: number | null = null;

  constructor(private app: App) {
    this.prefs = new EngineeringPreferencesStore(app, this.notify);
    this.caches = new EngineeringSceneCaches(app);
    this.dimensionEditor = new EngineeringDimensionEditor(app, {
      notify: this.notify,
      triggerScaleBoxFlash: this.triggerScaleBoxFlash,
    });
    this.schematicInserter = new EngineeringSchematicInserter(app, {
      notify: this.notify,
      getElectricalStandard: this.getElectricalStandard,
      getPidLabelsEnabled: this.getPidLabelsEnabled,
      getNextPidDesignator: this.getNextPidDesignator,
      getSymbolPlacementRotation: this.getSymbolPlacementRotation,
      getWireArrowPrefs: () => this.prefs.getWireArrowPrefs(),
      isWireElbowSharpCorners: () => this.prefs.isWireElbowSharpCorners(),
    });
  }

  public isScaleBoxFlashing = (): boolean => this.prefs.isScaleBoxFlashing();

  public getScaleFlashToken = (): number => this.prefs.getScaleFlashToken();

  public clearScaleBoxFlash = (): void => this.prefs.clearScaleBoxFlash();

  public triggerScaleBoxFlash = (): void => this.prefs.triggerScaleBoxFlash();

  public notifyLinearDimensionToolSelected = (): void =>
    this.prefs.notifyLinearDimensionToolSelected();

  public getSymbolPlacementRotation = (): number =>
    (this.symbolPlacementRotationSteps * Math.PI) / 2;

  public rotateGhostSymbol = (): void => {
    this.symbolPlacementRotationSteps = ((this.symbolPlacementRotationSteps +
      1) %
      4) as 0 | 1 | 2 | 3;
    this.app.scene.triggerUpdate();
    this.notify();
  };

  public notifyToolSelected = (
    prevToolType: ToolType | "custom",
    nextToolType: ToolType | "custom",
  ): void => {
    this.prefs.handleToolSelected(
      prevToolType,
      nextToolType,
      this.isSymbolPlacementTool,
    );
    if (!this.isSymbolPlacementTool(nextToolType)) {
      this.symbolPlacementRotationSteps = 0;
      return;
    }
    if (!this.isSymbolPlacementTool(prevToolType)) {
      this.symbolPlacementRotationSteps = 0;
    }
  };

  public getArrowPrefPatchForToolSwitch = (
    prevToolType: string,
    nextToolType: string,
    currentState: ArrowPrefsSnapshot,
  ): ArrowPrefsSnapshot | null =>
    this.prefs.getArrowPrefPatchForToolSwitch(
      prevToolType,
      nextToolType,
      currentState,
    );

  public resolveArrowPrefPatch = (
    prevState: ArrowPrefsSnapshot,
    patch: ArrowPrefsSnapshot | null,
  ): ArrowPrefsSnapshot => this.prefs.resolveArrowPrefPatch(prevState, patch);

  public getPinnedSymbolPalettes = (): readonly EngineeringSymbolPalette[] =>
    this.prefs.getPinnedSymbolPalettes();

  public isSymbolPalettePinned = (palette: EngineeringSymbolPalette): boolean =>
    this.prefs.isSymbolPalettePinned(palette);

  public togglePinnedSymbolPalette = (
    palette: EngineeringSymbolPalette,
  ): void => this.prefs.togglePinnedSymbolPalette(palette);

  public unpinSymbolPalette = (palette: EngineeringSymbolPalette): void =>
    this.prefs.unpinSymbolPalette(palette);

  public getPinnedPaletteViewModes = (): Readonly<
    Record<EngineeringSymbolPalette, PinnedPaletteViewMode>
  > => this.prefs.getPinnedPaletteViewModes();

  public setPinnedPaletteViewMode = (
    palette: EngineeringSymbolPalette,
    mode: PinnedPaletteViewMode,
  ): void => this.prefs.setPinnedPaletteViewMode(palette, mode);

  public togglePinnedPaletteViewMode = (
    palette: EngineeringSymbolPalette,
  ): void => this.prefs.togglePinnedPaletteViewMode(palette);

  public getElectricalStandard = (): ElectricalStandard =>
    this.prefs.getElectricalStandard();

  public setElectricalStandard = (standard: ElectricalStandard): void =>
    this.prefs.setElectricalStandard(standard);

  public getSelectedElectricalSymbol = (): ElectricalSymbolId | null =>
    this.pendingElectricalSymbolId;

  public selectElectricalSymbol = (symbolId: ElectricalSymbolId): void => {
    if (this.pendingElectricalSymbolId !== symbolId) {
      this.symbolPlacementRotationSteps = 0;
    }
    this.pendingElectricalSymbolId = symbolId;
    this.app.setActiveTool({ type: "electrical_symbol" });
    this.notify();
  };

  public getSelectedPidSymbol = (): PidSymbolId | null =>
    this.pendingPidSymbolId;

  public selectPidSymbol = (symbolId: PidSymbolId): void => {
    if (this.pendingPidSymbolId !== symbolId) {
      this.symbolPlacementRotationSteps = 0;
    }
    this.pendingPidSymbolId = symbolId;
    this.app.setActiveTool({ type: "pid_symbol" });
    this.notify();
  };

  public getPidLabelsEnabled = (): boolean => this.prefs.getPidLabelsEnabled();

  public setPidLabelsEnabled = (enabled: boolean): void =>
    this.prefs.setPidLabelsEnabled(enabled);

  public isAngularUseLargerAngle = (): boolean =>
    this.prefs.isAngularUseLargerAngle();

  public setAngularUseLargerAngle = (enabled: boolean): void =>
    this.prefs.setAngularUseLargerAngle(enabled);

  public isWireElbowSharpCorners = (): boolean =>
    this.prefs.isWireElbowSharpCorners();

  public isArrowElbowSharpCorners = (): boolean =>
    this.prefs.isArrowElbowSharpCorners();

  public setElbowSharpCorners = (sharp: boolean, toolType?: string): void =>
    this.prefs.setElbowSharpCorners(sharp, toolType);

  public togglePidLabelsEnabled = (): void =>
    this.prefs.togglePidLabelsEnabled();

  public getGridSnapOverride = (): boolean | null =>
    this.prefs.getGridSnapOverride();

  public isGridSnappingEnabled = (): boolean =>
    this.prefs.isGridSnappingEnabled();

  public setGridSnappingEnabled = (enabled: boolean): void =>
    this.prefs.setGridSnappingEnabled(enabled);

  public handleToolShortcut = (
    event: React.KeyboardEvent | KeyboardEvent,
  ): boolean => {
    if (
      event.shiftKey &&
      matchKey(event, KEYS.R) &&
      !this.dragState &&
      this.isSymbolPlacementTool(this.app.state.activeTool.type)
    ) {
      this.rotateGhostSymbol();
      return true;
    }

    if (!matchKey(event, KEYS.W)) {
      return false;
    }
    // Plain W activates Wire/Pipe only when nothing is selected so
    // actionToggleWrap (W) stays intact for selected elements;
    // Shift+W activates Wire/Pipe anytime.
    const hasSelection =
      this.app.scene.getSelectedElements(this.app.state).length > 0;
    if (!event.shiftKey && hasSelection) {
      return false;
    }
    trackEvent(
      "toolbar",
      "wire",
      `keyboard (${
        this.app.editorInterface.formFactor === "phone" ? "mobile" : "desktop"
      })`,
    );
    this.app.setActiveTool({ type: "wire" }, { toggle: true });
    return true;
  };

  public getEditingDimensionId = (): string | null =>
    this.dimensionEditor.getEditingDimensionId();

  public startEditingDimension = (elementId: string): void =>
    this.dimensionEditor.startEditingDimension(elementId);

  public stopEditingDimension = (): void =>
    this.dimensionEditor.stopEditingDimension();

  public warnBoundDimensionLengthUnsupported = (): void =>
    this.dimensionEditor.warnBoundDimensionLengthUnsupported();

  public handleDimensionDoubleClick = (element: ExcalidrawElement): boolean =>
    this.dimensionEditor.handleDimensionDoubleClick(element);

  public handleSymbolBodyDoubleClick = (
    sceneX: number,
    sceneY: number,
    hitElement: ExcalidrawElement | null,
  ): boolean =>
    this.dimensionEditor.handleSymbolBodyDoubleClick(
      sceneX,
      sceneY,
      hitElement,
    );

  public commitLinearDimensionLength = (
    elementId: string,
    rawInput: string,
    options?: { focusCanvas?: boolean },
  ): boolean =>
    this.dimensionEditor.commitLinearDimensionLength(
      elementId,
      rawInput,
      options,
    );

  public commitAngularDimensionAngle = (
    elementId: string,
    rawInput: string,
    options?: { focusCanvas?: boolean },
  ): boolean =>
    this.dimensionEditor.commitAngularDimensionAngle(
      elementId,
      rawInput,
      options,
    );

  public subscribe = (cb: () => void): (() => void) => {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  };

  private notify = () => {
    this.listeners.forEach((cb) => cb());
  };

  public subscribeCursor = (cb: () => void): (() => void) =>
    this.caches.subscribeCursor(cb);

  public getCursorScenePos = (): readonly [number, number] | null =>
    this.caches.getCursorScenePos();

  public setCursorScenePos = (x: number, y: number): void =>
    this.caches.setCursorScenePos(x, y);

  public clearCursorScenePos = (): void => this.caches.clearCursorScenePos();

  public hasPendingGesture = (): boolean =>
    Boolean(this.dragState || this.angularState || this.leaderState);

  public consumeKeepToolActiveAfterPointerUp = (): boolean => {
    const keep = this.keepToolActiveOnPointerUp;
    this.keepToolActiveOnPointerUp = false;
    return keep;
  };

  private isSymbolPlacementTool = (tool: ToolType | "custom"): boolean =>
    tool === "electrical_symbol" ||
    tool === "pid_symbol" ||
    tool === "cg_marker" ||
    tool === "cp_marker";

  private resolveActiveSchematicSymbol = (
    tool: ToolType | "custom",
  ): SchematicSymbolDefinition | undefined => {
    if (tool === "electrical_symbol") {
      return this.pendingElectricalSymbolId
        ? getElectricalSymbolById(
            this.pendingElectricalSymbolId,
            this.getElectricalStandard(),
          )
        : undefined;
    }
    if (tool === "pid_symbol") {
      return this.pendingPidSymbolId
        ? getPidSymbolById(this.pendingPidSymbolId)
        : undefined;
    }
    if (tool === "cg_marker" || tool === "cp_marker") {
      return getAerospaceMarkerById(tool);
    }
    return undefined;
  };

  public clearHoverPreview = (): void => {
    const hadHover = Boolean(
      this.hoverSnap ||
        this.angularHoverPoint ||
        this.symbolHoverPoint ||
        this.symbolHoverSnappedPort,
    );
    this.hoverSnap = null;
    this.angularHoverPoint = null;
    this.symbolHoverPoint = null;
    this.symbolHoverSnappedPort = null;
    this.clearCursorScenePos();
    if (hadHover) {
      this.notify();
    }
  };

  public cancelGesture = () => {
    const wasActive = Boolean(
      this.hasPendingGesture() ||
        this.hoverSnap ||
        this.angularHoverPoint ||
        this.symbolHoverPoint ||
        this.symbolHoverSnappedPort,
    );
    this.dragState = null;
    this.angularState = null;
    this.leaderState = null;
    this.hoverSnap = null;
    this.angularHoverPoint = null;
    this.symbolHoverPoint = null;
    this.symbolHoverSnappedPort = null;
    this.keepToolActiveOnPointerUp = false;
    if (wasActive) {
      this.notify();
    }
  };

  public handleHoverMove = (
    sceneX: number,
    sceneY: number,
    event: { [key: string]: any },
  ): void => {
    const activeToolType = this.app.state.activeTool.type;
    if (
      activeToolType === "dimension_angular" &&
      !this.app.state.newElement &&
      !this.app.state.multiElement
    ) {
      const pt = this.snapScenePoint(
        sceneX,
        sceneY,
        Boolean(event[KEYS.CTRL_OR_CMD]),
      );
      const prevPt = this.angularHoverPoint;
      const pointChanged =
        !prevPt ||
        Math.abs(prevPt[0] - pt[0]) > POINTER_CHANGE_EPSILON_PX ||
        Math.abs(prevPt[1] - pt[1]) > POINTER_CHANGE_EPSILON_PX;
      const hadOtherHover =
        this.hoverSnap !== null ||
        this.symbolHoverPoint !== null ||
        this.symbolHoverSnappedPort !== null;
      this.hoverSnap = null;
      this.symbolHoverPoint = null;
      this.symbolHoverSnappedPort = null;
      if (pointChanged) {
        this.angularHoverPoint = pt;
      }
      if (pointChanged || hadOtherHover) {
        this.notify();
      }
      return;
    }

    if (
      this.isSymbolPlacementTool(activeToolType) &&
      !this.dragState &&
      !this.app.state.newElement &&
      !this.app.state.multiElement
    ) {
      const ctrlOrCmd = Boolean(event[KEYS.CTRL_OR_CMD]);
      const pt = this.snapScenePoint(sceneX, sceneY, ctrlOrCmd);
      const isSchematicTool =
        activeToolType === "electrical_symbol" ||
        activeToolType === "pid_symbol";
      const snappedPort =
        isSchematicTool && !ctrlOrCmd
          ? this.findNearestSymbolPort(sceneX, sceneY)
          : null;
      const effectivePt = snappedPort ?? pt;
      const prevPt = this.symbolHoverPoint;
      const pointChanged =
        !prevPt ||
        Math.abs(prevPt[0] - effectivePt[0]) > POINTER_CHANGE_EPSILON_PX ||
        Math.abs(prevPt[1] - effectivePt[1]) > POINTER_CHANGE_EPSILON_PX;
      const prevSnap = this.symbolHoverSnappedPort;
      const snapChanged =
        Boolean(prevSnap) !== Boolean(snappedPort) ||
        Boolean(
          prevSnap &&
            snappedPort &&
            (Math.abs(prevSnap[0] - snappedPort[0]) >
              POINTER_CHANGE_EPSILON_PX ||
              Math.abs(prevSnap[1] - snappedPort[1]) >
                POINTER_CHANGE_EPSILON_PX),
        );
      const hadOtherHover =
        this.hoverSnap !== null || this.angularHoverPoint !== null;
      this.hoverSnap = null;
      this.angularHoverPoint = null;
      if (pointChanged) {
        this.symbolHoverPoint = effectivePt;
      }
      if (snapChanged) {
        this.symbolHoverSnappedPort = snappedPort;
      }
      if (pointChanged || snapChanged || hadOtherHover) {
        this.notify();
      }
      return;
    }

    let hoverCleared = false;
    if (this.angularHoverPoint !== null) {
      this.angularHoverPoint = null;
      hoverCleared = true;
    }
    if (
      this.symbolHoverPoint !== null ||
      this.symbolHoverSnappedPort !== null
    ) {
      this.symbolHoverPoint = null;
      this.symbolHoverSnappedPort = null;
      hoverCleared = true;
    }

    const isSnapTool =
      activeToolType === "dimension_linear" || activeToolType === "wire";
    if (
      !isSnapTool ||
      Boolean(event[KEYS.CTRL_OR_CMD]) ||
      Boolean(this.app.state.newElement || this.app.state.multiElement)
    ) {
      if (this.hoverSnap !== null || hoverCleared) {
        this.hoverSnap = null;
        this.notify();
      }
      return;
    }

    const nextSnap = findDimensionSnapTarget(
      sceneX,
      sceneY,
      this.app.scene.getNonDeletedElements(),
      this.app.scene.getNonDeletedElementsMap(),
      this.app.state.zoom.value,
      undefined,
      { includeWireSegments: activeToolType === "wire" },
    );

    const prev = this.hoverSnap;
    const changed =
      (prev === null) !== (nextSnap === null) ||
      (prev !== null &&
        nextSnap !== null &&
        (prev.kind !== nextSnap.kind ||
          prev.element?.id !== nextSnap.element?.id ||
          Math.abs(prev.point[0] - nextSnap.point[0]) >
            POINTER_CHANGE_EPSILON_PX ||
          Math.abs(prev.point[1] - nextSnap.point[1]) >
            POINTER_CHANGE_EPSILON_PX));

    if (changed || hoverCleared) {
      this.hoverSnap = nextSnap;
      this.notify();
    }
  };

  private snapScenePoint = (
    x: number,
    y: number,
    ctrlOrCmd: boolean,
  ): [number, number] => {
    const [gx, gy] = getGridPoint(
      x,
      y,
      ctrlOrCmd ? null : this.app.getEffectiveGridSize(),
    );
    return [gx, gy];
  };

  public findNearestSymbolPort = (
    x: number,
    y: number,
  ): [number, number] | null => this.caches.findNearestSymbolPort(x, y);

  public getNextPidDesignator = (symbolId: PidSymbolId): string =>
    this.caches.getNextPidDesignator(symbolId);

  public handlePointerDown = (
    event: React.PointerEvent<HTMLElement>,
    pointerDownState: PointerDownState,
  ): boolean => {
    const tool = this.app.state.activeTool.type;
    if (!isEngineeringTool(tool) || tool === "wire") {
      if (
        this.hoverSnap !== null ||
        this.angularHoverPoint !== null ||
        this.symbolHoverPoint !== null ||
        this.symbolHoverSnappedPort !== null
      ) {
        this.hoverSnap = null;
        this.angularHoverPoint = null;
        this.symbolHoverPoint = null;
        this.symbolHoverSnappedPort = null;
        this.notify();
      }
      return false;
    }
    this.hoverSnap = null;
    this.angularHoverPoint = null;
    this.symbolHoverPoint = null;
    this.symbolHoverSnappedPort = null;

    const pt = this.snapScenePoint(
      pointerDownState.origin.x,
      pointerDownState.origin.y,
      event[KEYS.CTRL_OR_CMD],
    );

    if (tool === "dimension_angular") {
      if (!this.angularState) {
        this.angularState = {
          vertex: pt,
          rayA: null,
          hover: pt,
        };
      } else if (!this.angularState.rayA) {
        const rayAPt = event.shiftKey
          ? snapPointToAngleIncrement(this.angularState.vertex, pt, null)
          : pt;
        if (
          pointDistance(
            pointFrom(...this.angularState.vertex),
            pointFrom(...rayAPt),
          ) >= MIN_TOOL_DRAG_DISTANCE_PX
        ) {
          this.angularState = {
            ...this.angularState,
            rayA: rayAPt,
            hover: rayAPt,
          };
        }
      } else {
        const { vertex, rayA } = this.angularState;
        const rayBPt = event.shiftKey
          ? snapPointToAngleIncrement(vertex, pt, rayA)
          : pt;
        if (
          pointDistance(pointFrom(...vertex), pointFrom(...rayBPt)) >=
          MIN_TOOL_DRAG_DISTANCE_PX
        ) {
          const baseX = rayA[0];
          const baseY = rayA[1];
          const points: LocalPoint[] = [
            pointFrom<LocalPoint>(0, 0),
            pointFrom<LocalPoint>(vertex[0] - baseX, vertex[1] - baseY),
            pointFrom<LocalPoint>(rayBPt[0] - baseX, rayBPt[1] - baseY),
          ];
          const element = newLinearElement({
            type: "line",
            x: baseX,
            y: baseY,
            points,
            ...getSizeFromPoints(points),
            strokeColor: this.app.state.currentItemStrokeColor,
            backgroundColor: "transparent",
            fillStyle: this.app.state.currentItemFillStyle,
            strokeWidth: this.app.getCurrentItemStrokeWidth("line"),
            strokeStyle: this.app.state.currentItemStrokeStyle,
            roughness: this.app.state.currentItemRoughness,
            opacity: this.app.state.currentItemOpacity,
            roundness: null,
            locked: false,
            customData: {
              engineering: {
                kind: "dimension_angular",
                arcRadius: DEFAULT_ANGULAR_ARC_RADIUS_PX,
                ...(this.isAngularUseLargerAngle()
                  ? { useLargerAngle: true }
                  : {}),
              },
            },
          });
          this.app.insertNewElement(element);
          this.app.setState({
            selectedElementIds: { [element.id]: true },
            selectedLinearElement: new LinearElementEditor(
              element,
              this.app.scene.getNonDeletedElementsMap(),
            ),
          });
          this.app.store.scheduleCapture();
          this.angularState = null;
        }
      }
      this.notify();
      return true;
    }

    if (tool === "leader") {
      if (!this.leaderState) {
        this.leaderState = {
          target: pt,
          elbow: null,
          hover: pt,
        };
      } else {
        this.leaderState = {
          ...this.leaderState,
          elbow: pt,
          hover: pt,
        };
      }
      this.notify();
      return true;
    }

    const isSchematicTool =
      tool === "electrical_symbol" || tool === "pid_symbol";
    const dimensionStartSnap =
      tool === "dimension_linear" && !event[KEYS.CTRL_OR_CMD]
        ? findDimensionSnapTarget(
            pointerDownState.origin.x,
            pointerDownState.origin.y,
            this.app.scene.getNonDeletedElements(),
            this.app.scene.getNonDeletedElementsMap(),
            this.app.state.zoom.value,
          )
        : null;
    const snappedStart =
      dimensionStartSnap?.point ??
      (isSchematicTool && !event[KEYS.CTRL_OR_CMD]
        ? this.findNearestSymbolPort(
            pointerDownState.origin.x,
            pointerDownState.origin.y,
          )
        : null);
    const effectiveStart = snappedStart ?? pt;

    this.dragState = {
      tool,
      start: effectiveStart,
      rawStart: pt,
      current: effectiveStart,
      altKey: event.altKey,
      ctrlOrCmd: Boolean(event[KEYS.CTRL_OR_CMD]),
      snappedStart,
      snappedEnd: null,
      startSnap: dimensionStartSnap,
      endSnap: null,
    };
    this.notify();
    return true;
  };

  public handlePointerMove = (
    sceneX: number,
    sceneY: number,
    event: { shiftKey?: boolean; altKey?: boolean; [key: string]: any },
  ): boolean => {
    const ctrlOrCmd = Boolean(event[KEYS.CTRL_OR_CMD]);
    const pt = this.snapScenePoint(sceneX, sceneY, ctrlOrCmd);

    if (this.dragState) {
      const isSchematicTool =
        this.dragState.tool === "electrical_symbol" ||
        this.dragState.tool === "pid_symbol";
      const isLinearDimTool = this.dragState.tool === "dimension_linear";
      let current = pt;
      let snappedEnd: [number, number] | null = null;
      let endSnap: DimensionSnapTarget | null = null;

      if (event.shiftKey) {
        const aligned = getLockedLinearCursorAlignSize(
          this.dragState.start[0],
          this.dragState.start[1],
          pt[0],
          pt[1],
        );
        current = [
          this.dragState.start[0] + aligned.width,
          this.dragState.start[1] + aligned.height,
        ];
        if (isLinearDimTool && !ctrlOrCmd) {
          const match = findDimensionSnapTarget(
            current[0],
            current[1],
            this.app.scene.getNonDeletedElements(),
            this.app.scene.getNonDeletedElementsMap(),
            this.app.state.zoom.value,
          );
          if (
            match &&
            Math.hypot(
              match.point[0] - this.dragState.start[0],
              match.point[1] - this.dragState.start[1],
            ) >= MIN_TOOL_DRAG_DISTANCE_PX
          ) {
            current = match.point;
            snappedEnd = match.point;
            endSnap = match;
          }
        }
      } else if (isLinearDimTool && !ctrlOrCmd) {
        const match = findDimensionSnapTarget(
          sceneX,
          sceneY,
          this.app.scene.getNonDeletedElements(),
          this.app.scene.getNonDeletedElementsMap(),
          this.app.state.zoom.value,
        );
        if (
          match &&
          Math.hypot(
            match.point[0] - this.dragState.start[0],
            match.point[1] - this.dragState.start[1],
          ) >= MIN_TOOL_DRAG_DISTANCE_PX
        ) {
          current = match.point;
          snappedEnd = match.point;
          endSnap = match;
        }
      } else if (isSchematicTool && !ctrlOrCmd) {
        const portMatch = this.findNearestSymbolPort(sceneX, sceneY);
        if (
          portMatch &&
          Math.hypot(
            portMatch[0] - this.dragState.start[0],
            portMatch[1] - this.dragState.start[1],
          ) >= MIN_TOOL_DRAG_DISTANCE_PX
        ) {
          current = portMatch;
          snappedEnd = portMatch;
        } else {
          current = snapDragEndToOrthogonal(
            this.dragState.start,
            pt,
            DEFAULT_ORTHOGONAL_SNAP_TOLERANCE_DEG,
          );
        }
      }
      this.dragState = {
        ...this.dragState,
        current,
        altKey: Boolean(event.altKey),
        ctrlOrCmd,
        snappedEnd,
        endSnap,
      };
      this.notify();
      return true;
    }

    if (this.angularState) {
      const hoverPt = event.shiftKey
        ? snapPointToAngleIncrement(
            this.angularState.vertex,
            pt,
            this.angularState.rayA,
          )
        : pt;
      this.angularState = {
        ...this.angularState,
        hover: hoverPt,
      };
      this.notify();
      return true;
    }

    if (this.leaderState) {
      this.leaderState = {
        ...this.leaderState,
        hover: pt,
      };
      this.notify();
      return true;
    }

    return false;
  };

  public handlePointerUp = (childEvent: PointerEvent): boolean => {
    this.keepToolActiveOnPointerUp = false;
    if (this.angularState) {
      // Multi-click angular tool stays open until 3rd point is clicked
      return true;
    }

    if (this.leaderState) {
      if (childEvent.type !== "pointerup") {
        this.leaderState = null;
        this.notify();
        return true;
      }
      if (!this.leaderState.elbow) {
        // Waiting for 2nd click (elbow/landing position)
        return true;
      }
      const { target, elbow } = this.leaderState;
      this.leaderState = null;
      const landingLength = TOOL_LEADER_LANDING_LENGTH_PX;
      const rawPoints = computeLeaderPoints(target, elbow, landingLength);
      const points: LocalPoint[] = rawPoints.map((p) =>
        pointFrom<LocalPoint>(p[0], p[1]),
      );
      const groupId = randomId();
      const element = newArrowElement({
        type: "arrow",
        x: target[0],
        y: target[1],
        points,
        ...getSizeFromPoints(points),
        strokeColor: this.app.state.currentItemStrokeColor,
        backgroundColor: "transparent",
        fillStyle: this.app.state.currentItemFillStyle,
        strokeWidth: this.app.getCurrentItemStrokeWidth("arrow"),
        strokeStyle: this.app.state.currentItemStrokeStyle,
        roughness: this.app.state.currentItemRoughness,
        opacity: this.app.state.currentItemOpacity,
        roundness: null,
        elbowed: false,
        startArrowhead: "arrow",
        endArrowhead: null,
        groupIds: [groupId],
        locked: false,
        customData: {
          engineering: {
            kind: "leader",
            landingLength,
            tipStyle: "arrow",
          },
        },
      });

      const dir = elbow[0] - target[0] >= 0 ? 1 : -1;
      const shelfLeftX = Math.min(elbow[0], elbow[0] + dir * landingLength);
      const shelfY = elbow[1];
      const fontFamily = this.app.state.currentItemFontFamily;
      const fontSize = this.app.state.currentItemFontSize;
      const lineHeight = getLineHeight(fontFamily);
      const lineHeightPx = getLineHeightInPx(fontSize, lineHeight);
      const textX = shelfLeftX + LEADER_TEXT_OFFSET_X_PX;
      const textY = shelfY - lineHeightPx - LEADER_TEXT_OFFSET_Y_PX;

      const textEl = newTextElement({
        x: textX,
        y: textY,
        text: "",
        fontSize,
        fontFamily,
        lineHeight,
        strokeColor: this.app.state.currentItemStrokeColor,
        backgroundColor: "transparent",
        fillStyle: this.app.state.currentItemFillStyle,
        strokeWidth: this.app.getCurrentItemStrokeWidth("text"),
        strokeStyle: this.app.state.currentItemStrokeStyle,
        roughness: this.app.state.currentItemRoughness,
        opacity: this.app.state.currentItemOpacity,
        textAlign: TEXT_ALIGN.LEFT,
        verticalAlign: VERTICAL_ALIGN.TOP,
        groupIds: [groupId],
        locked: false,
        renderEnvironment: this.app.renderEnvironment,
      });

      this.app.insertNewElements([element, textEl]);
      this.app.setState({
        selectedElementIds: { [element.id]: true, [textEl.id]: true },
        selectedGroupIds: { [groupId]: true },
      });
      this.app.store.scheduleCapture();
      this.notify();

      this.app.text.startTextEditing({
        sceneX: textX,
        sceneY: textY,
        insertAtParentCenter: false,
        autoEdit: true,
        textElement: textEl,
        placeholder: t("engineering.leaderTextPlaceholder"),
      });
      return true;
    }

    if (!this.dragState) {
      return false;
    }

    const drag = this.dragState;
    this.dragState = null;

    if (childEvent.type !== "pointerup") {
      this.notify();
      return true;
    }

    if (drag.tool === "balloon") {
      const prefix = this.app.state.engineeringBalloonPrefix || "";
      const style = this.app.state.engineeringBalloonStyle || "numeric";
      const nextExisting = getNextBalloonNumber(
        this.app.scene.getNonDeletedElements(),
        prefix,
        style,
      );
      const num = Math.max(
        this.app.state.engineeringBalloonCounter,
        nextExisting,
      );
      const label = formatBalloonLabel(num, prefix, style);
      const size = Math.max(
        BALLOON_MIN_DIAMETER_PX,
        Math.ceil(
          (label.length * BALLOON_CHAR_WIDTH_PX + BALLOON_HORIZONTAL_PAD_PX) /
            BALLOON_CIRCLE_INSCRIPTION_RATIO,
        ),
      );
      const fontSize = BALLOON_FONT_SIZE_PX;
      const strokeColor = this.app.state.currentItemStrokeColor;
      const container = newElement({
        type: "ellipse",
        x: drag.start[0] - size / 2,
        y: drag.start[1] - size / 2,
        width: size,
        height: size,
        strokeColor,
        backgroundColor: this.app.state.currentItemBackgroundColor,
        fillStyle: this.app.state.currentItemFillStyle,
        strokeWidth: this.app.getCurrentItemStrokeWidth("ellipse"),
        strokeStyle: this.app.state.currentItemStrokeStyle,
        roughness: this.app.state.currentItemRoughness,
        opacity: this.app.state.currentItemOpacity,
        roundness: null,
        locked: false,
        customData: {
          engineering: {
            kind: "balloon",
            number: num,
            prefix,
            style,
          },
        },
      });
      const textEl = newTextElement({
        x: container.x,
        y: container.y,
        text: label,
        fontSize,
        fontFamily: FONT_FAMILY.Cascadia,
        strokeColor,
        textAlign: TEXT_ALIGN.CENTER,
        verticalAlign: VERTICAL_ALIGN.MIDDLE,
        containerId: container.id,
        locked: false,
      });
      const boundContainer = {
        ...container,
        boundElements: [{ type: "text" as const, id: textEl.id }],
      };
      this.app.insertNewElements([boundContainer, textEl]);
      redrawTextBoundingBox(textEl, boundContainer, this.app.scene);
      this.app.setState({
        selectedElementIds: {},
        engineeringBalloonCounter: num + 1,
      });
      this.app.store.scheduleCapture();
      this.notify();
      return true;
    }

    if (drag.tool === "latex") {
      this.app.setState({
        openDialog: {
          name: "engineeringLatex",
          x: drag.start[0],
          y: drag.start[1],
        },
      });
      this.notify();
      return true;
    }

    if (drag.tool === "electrical_symbol") {
      const symbolId = this.pendingElectricalSymbolId;
      if (symbolId) {
        const usedAltPlace = Boolean(childEvent.altKey || drag.altKey);
        const keepToolActive = this.app.isToolLocked() || usedAltPlace;
        const autoConnectPorts = !childEvent[KEYS.CTRL_OR_CMD];
        const gridSize = childEvent[KEYS.CTRL_OR_CMD]
          ? null
          : this.app.getEffectiveGridSize();
        const dragSpan = Math.hypot(
          drag.current[0] - drag.start[0],
          drag.current[1] - drag.start[1],
        );
        if (dragSpan < SCHEMATIC_DRAG_THRESHOLD) {
          this.insertElectricalSymbol(
            symbolId,
            drag.start,
            autoConnectPorts,
            "anchor",
            !keepToolActive,
          );
        } else {
          this.insertDraggedElectricalSymbol(
            symbolId,
            drag.start,
            drag.current,
            autoConnectPorts,
            gridSize,
            !keepToolActive,
          );
        }
        if (keepToolActive) {
          this.keepToolActiveOnPointerUp = true;
          this.symbolHoverPoint = drag.current;
          this.symbolHoverSnappedPort = null;
        }
        this.prefs.recordSymbolPlacement(`electrical_symbol:${symbolId}`, {
          usedAltPlace,
          toolLocked: this.app.isToolLocked(),
        });
      }
      this.notify();
      return true;
    }

    if (drag.tool === "pid_symbol") {
      const symbolId = this.pendingPidSymbolId;
      if (symbolId) {
        const usedAltPlace = Boolean(childEvent.altKey || drag.altKey);
        const keepToolActive = this.app.isToolLocked() || usedAltPlace;
        const autoConnectPorts = !childEvent[KEYS.CTRL_OR_CMD];
        const gridSize = childEvent[KEYS.CTRL_OR_CMD]
          ? null
          : this.app.getEffectiveGridSize();
        const dragSpan = Math.hypot(
          drag.current[0] - drag.start[0],
          drag.current[1] - drag.start[1],
        );
        if (dragSpan < SCHEMATIC_DRAG_THRESHOLD) {
          this.insertPidSymbol(
            symbolId,
            drag.start,
            autoConnectPorts,
            "anchor",
            !keepToolActive,
          );
        } else {
          this.insertDraggedPidSymbol(
            symbolId,
            drag.start,
            drag.current,
            autoConnectPorts,
            gridSize,
            !keepToolActive,
          );
        }
        if (keepToolActive) {
          this.keepToolActiveOnPointerUp = true;
          this.symbolHoverPoint = drag.current;
          this.symbolHoverSnappedPort = null;
        }
        this.prefs.recordSymbolPlacement(`pid_symbol:${symbolId}`, {
          usedAltPlace,
          toolLocked: this.app.isToolLocked(),
        });
      }
      this.notify();
      return true;
    }

    if (drag.tool === "cg_marker" || drag.tool === "cp_marker") {
      const usedAltPlace = Boolean(childEvent.altKey || drag.altKey);
      const keepToolActive = this.app.isToolLocked() || usedAltPlace;
      this.insertAerospaceMarker(
        drag.tool,
        drag.current,
        "anchor",
        !keepToolActive,
      );
      if (keepToolActive) {
        this.keepToolActiveOnPointerUp = true;
        this.symbolHoverPoint = drag.current;
        this.symbolHoverSnappedPort = null;
      }
      this.prefs.recordSymbolPlacement(drag.tool, {
        usedAltPlace,
        toolLocked: this.app.isToolLocked(),
      });
      this.notify();
      return true;
    }

    const span = Math.hypot(
      drag.current[0] - drag.start[0],
      drag.current[1] - drag.start[1],
    );
    if (span < MIN_TOOL_DRAG_DISTANCE_PX) {
      this.notify();
      return true;
    }

    if (drag.tool === "calibrate_scale") {
      this.app.setState({
        openDialog: {
          name: "engineeringScaleCalibration",
          measuredPx: Math.round(span * 100) / 100,
        },
      });
      this.notify();
      return true;
    }

    const dx = drag.current[0] - drag.start[0];
    const dy = drag.current[1] - drag.start[1];
    const points: LocalPoint[] = [
      pointFrom<LocalPoint>(0, 0),
      pointFrom<LocalPoint>(dx, dy),
    ];

    if (drag.tool === "dimension_linear") {
      const offset = computeLinearDimensionOffsetForSnaps(
        drag.start,
        drag.current,
        drag.startSnap?.element,
        drag.endSnap?.element,
        DEFAULT_LINEAR_DIMENSION_OFFSET_PX,
      );
      const element = newArrowElement({
        type: "arrow",
        x: drag.start[0],
        y: drag.start[1],
        points,
        ...getSizeFromPoints(points),
        strokeColor: this.app.state.currentItemStrokeColor,
        backgroundColor: "transparent",
        fillStyle: this.app.state.currentItemFillStyle,
        strokeWidth: this.app.getCurrentItemStrokeWidth("arrow"),
        strokeStyle: this.app.state.currentItemStrokeStyle,
        roughness: this.app.state.currentItemRoughness,
        opacity: this.app.state.currentItemOpacity,
        roundness: null,
        elbowed: false,
        startArrowhead: "arch_tick",
        endArrowhead: "arch_tick",
        locked: false,
        customData: {
          engineering: {
            kind: "dimension_linear",
            offset,
            extGap: DEFAULT_DIMENSION_EXT_GAP_PX,
            extOvershoot: DEFAULT_DIMENSION_EXT_OVERSHOOT_PX,
          },
        },
      });
      this.app.insertNewElement(element);
      const elementsMap = this.app.scene.getNonDeletedElementsMap();
      if (drag.startSnap?.element && drag.startSnap.fixedPoint) {
        const startTarget = elementsMap.get(drag.startSnap.element.id);
        if (startTarget && isBindableElement(startTarget)) {
          bindBindingElementToFixedPoint(
            element,
            startTarget,
            "start",
            drag.startSnap.fixedPoint,
            this.app.scene,
            "inside",
          );
        }
      }
      if (drag.endSnap?.element && drag.endSnap.fixedPoint) {
        const endTarget = elementsMap.get(drag.endSnap.element.id);
        if (endTarget && isBindableElement(endTarget)) {
          bindBindingElementToFixedPoint(
            element,
            endTarget,
            "end",
            drag.endSnap.fixedPoint,
            this.app.scene,
            "inside",
          );
        }
      }
      const latestMap = this.app.scene.getNonDeletedElementsMap();
      const inserted = (latestMap.get(element.id) ?? element) as typeof element;
      this.app.setState({
        selectedElementIds: { [inserted.id]: true },
        selectedLinearElement: new LinearElementEditor(inserted, latestMap),
      });
      this.app.store.scheduleCapture();
      this.notify();
      return true;
    }

    if (drag.tool === "dimension_radial") {
      const isDiameter = Boolean(childEvent.altKey || drag.altKey);
      const element = newArrowElement({
        type: "arrow",
        x: drag.start[0],
        y: drag.start[1],
        points,
        ...getSizeFromPoints(points),
        strokeColor: this.app.state.currentItemStrokeColor,
        backgroundColor: "transparent",
        fillStyle: this.app.state.currentItemFillStyle,
        strokeWidth: this.app.getCurrentItemStrokeWidth("arrow"),
        strokeStyle: this.app.state.currentItemStrokeStyle,
        roughness: this.app.state.currentItemRoughness,
        opacity: this.app.state.currentItemOpacity,
        roundness: null,
        elbowed: false,
        startArrowhead: isDiameter ? "arrow" : null,
        endArrowhead: "arrow",
        locked: false,
        customData: {
          engineering: {
            kind: "dimension_radial",
            mode: isDiameter ? "diameter" : "radius",
          },
        },
      });
      this.app.insertNewElement(element);
      this.app.setState({
        selectedElementIds: { [element.id]: true },
        selectedLinearElement: new LinearElementEditor(
          element,
          this.app.scene.getNonDeletedElementsMap(),
        ),
      });
      this.app.store.scheduleCapture();
      this.notify();
      return true;
    }

    return true;
  };

  public getLiveOverlay = (): EngineeringLiveOverlay | null => {
    const scale = this.app.state.engineeringScale;

    if (this.dragState) {
      const { tool, start, current, altKey } = this.dragState;
      const span = Math.hypot(current[0] - start[0], current[1] - start[1]);

      if (tool === "calibrate_scale") {
        return {
          kind: "line",
          start,
          end: current,
          label: `${span.toFixed(1)} px`,
        };
      }
      if (tool === "dimension_linear") {
        const offset = computeLinearDimensionOffsetForSnaps(
          start,
          current,
          this.dragState.startSnap?.element,
          this.dragState.endSnap?.element,
          DEFAULT_LINEAR_DIMENSION_OFFSET_PX,
        );
        const geom = computeLinearDimensionGeometry(
          start,
          current,
          offset,
          DEFAULT_DIMENSION_EXT_GAP_PX,
          DEFAULT_DIMENSION_EXT_OVERSHOOT_PX,
        );
        return {
          kind: "line",
          start: geom.dimStart,
          end: geom.dimEnd,
          ext1: geom.ext1,
          ext2: geom.ext2,
          snappedStart: this.dragState.snappedStart ?? null,
          snappedEnd: this.dragState.snappedEnd ?? null,
          label: formatLinearValue(span, scale),
          offset,
        };
      }
      if (tool === "dimension_radial") {
        return {
          kind: "line",
          start,
          end: current,
          label: formatRadialValue(span, altKey ? "diameter" : "radius", scale),
        };
      }
      if (tool === "electrical_symbol" || tool === "pid_symbol") {
        const symbol = this.resolveActiveSchematicSymbol(tool);
        if (symbol) {
          const isDragged = span >= SCHEMATIC_DRAG_THRESHOLD;
          const dragGridSize = this.dragState.ctrlOrCmd
            ? null
            : this.app.getEffectiveGridSize();
          let layout = isDragged
            ? computeDraggedSchematicLayout(
                symbol,
                start,
                current,
                dragGridSize,
              )
            : computeAnchoredSchematicLayout(
                symbol,
                start,
                this.getSymbolPlacementRotation(),
              );
          if (
            tool === "pid_symbol" &&
            this.getPidLabelsEnabled() &&
            this.pendingPidSymbolId
          ) {
            const designator = this.getNextPidDesignator(
              this.pendingPidSymbolId,
            );
            layout = applyPidLabelToLayout(layout, designator);
          }
          return {
            kind: "schematic_preview",
            primitives: layout.primitives,
            ports: layout.ports,
            snappedStart: this.dragState.snappedStart ?? null,
            snappedEnd: isDragged ? this.dragState.snappedEnd ?? null : null,
            isGhost: !isDragged,
          };
        }
      }
      if (tool === "cg_marker" || tool === "cp_marker") {
        const marker = this.resolveActiveSchematicSymbol(tool);
        if (marker) {
          const layout = computeAnchoredSchematicLayout(
            marker,
            current,
            this.getSymbolPlacementRotation(),
          );
          return {
            kind: "schematic_preview",
            primitives: layout.primitives,
            ports: layout.ports,
          };
        }
      }
    }

    if (this.angularState) {
      const { vertex, rayA, hover } = this.angularState;
      if (!rayA) {
        return {
          kind: "angular",
          step: 2,
          stepLabel: ANGULAR_STEP_2_LABEL,
          cursor: hover,
          vertex,
          rayA: hover,
        };
      }
      const geom = computeAngularDimensionGeometry(
        rayA,
        vertex,
        hover,
        DEFAULT_ANGULAR_ARC_RADIUS_PX,
        this.isAngularUseLargerAngle(),
      );
      return {
        kind: "angular",
        step: 3,
        stepLabel: ANGULAR_STEP_3_LABEL,
        cursor: hover,
        vertex,
        rayA,
        rayB: hover,
        label: formatAngleValue(geom.angleRad, scale.precision),
      };
    }

    if (
      this.angularHoverPoint &&
      !this.app.state.newElement &&
      !this.app.state.multiElement &&
      this.app.state.activeTool.type === "dimension_angular"
    ) {
      return {
        kind: "angular",
        step: 1,
        stepLabel: ANGULAR_STEP_1_LABEL,
        cursor: this.angularHoverPoint,
      };
    }

    if (
      !this.dragState &&
      this.symbolHoverPoint &&
      !this.app.state.newElement &&
      !this.app.state.multiElement &&
      this.isSymbolPlacementTool(this.app.state.activeTool.type)
    ) {
      const activeToolType = this.app.state.activeTool.type;
      const symbol = this.resolveActiveSchematicSymbol(activeToolType);
      if (symbol) {
        let layout = computeAnchoredSchematicLayout(
          symbol,
          this.symbolHoverPoint,
          this.getSymbolPlacementRotation(),
        );
        if (
          activeToolType === "pid_symbol" &&
          this.getPidLabelsEnabled() &&
          this.pendingPidSymbolId
        ) {
          const designator = this.getNextPidDesignator(this.pendingPidSymbolId);
          layout = applyPidLabelToLayout(layout, designator);
        }
        return {
          kind: "schematic_preview",
          primitives: layout.primitives,
          ports: layout.ports,
          snappedStart: this.symbolHoverSnappedPort,
          isGhost: true,
        };
      }
    }

    if (this.leaderState) {
      const { target, hover } = this.leaderState;
      const localPts = computeLeaderPoints(
        target,
        hover,
        TOOL_LEADER_LANDING_LENGTH_PX,
      );
      return {
        kind: "leader",
        points: localPts.map((p) => [target[0] + p[0], target[1] + p[1]]),
        label: "Pick elbow",
      };
    }

    if (
      this.hoverSnap &&
      !this.app.state.newElement &&
      !this.app.state.multiElement &&
      (this.app.state.activeTool.type === "dimension_linear" ||
        this.app.state.activeTool.type === "wire")
    ) {
      return {
        kind: "snap_point",
        point: this.hoverSnap.point,
        snapKind: this.hoverSnap.kind,
      };
    }

    return null;
  };

  private computeBalloonFingerprint = (
    elements: readonly NonDeletedExcalidrawElement[],
  ): string => {
    let balloons: NonDeletedExcalidrawElement[] | null = null;
    for (const el of elements) {
      if (getEngineeringData(el)?.kind === "balloon") {
        (balloons ??= []).push(el);
      }
    }
    if (!balloons) {
      return "";
    }
    const elementsMap = this.app.scene.getNonDeletedElementsMap();
    const entries: string[] = [];
    for (const el of balloons) {
      const eng = getEngineeringData(el);
      if (eng?.kind !== "balloon") {
        continue;
      }
      const boundText = getBoundTextElement(el, elementsMap);
      if (boundText) {
        entries.push(
          `${el.id}:${boundText.originalText ?? boundText.text ?? ""}`,
        );
      } else {
        entries.push(
          `${el.id}:${eng.prefix ?? ""}:${eng.style ?? "numeric"}:${
            eng.number
          }`,
        );
      }
    }
    return entries.join("|");
  };

  /**
   * Synchronizes `engineeringBalloonCounter` with the highest balloon in the
   * scene without scanning on every drag/resize frame.
   *
   * Why the array-reference check works without a debounce timer:
   * `Scene.replaceAllElements` (add, delete, paste, undo/redo, import, clear,
   * WYSIWYG text submit, and immutable inspector edits) always allocates a new
   * `nonDeletedElements` array reference, whereas `Scene.mutateElement`
   * (60 fps drag/resize/routing updates) mutates elements in place and keeps
   * the exact same array reference. Checking `elements === lastBalloonElementsRef`
   * therefore skips all drag frames in O(1) while still syncing synchronously
   * on every structural or balloon-specific edit.
   */
  public syncBalloonCounterFromScene = (force = false): void => {
    const elements = this.app.scene.getNonDeletedElements();
    if (!force && elements === this.lastBalloonElementsRef) {
      return;
    }
    this.lastBalloonElementsRef = elements;
    const fingerprint = this.computeBalloonFingerprint(elements);
    if (!force && fingerprint === this.lastBalloonFingerprint) {
      return;
    }
    this.lastBalloonFingerprint = fingerprint;
    const prefix = this.app.state.engineeringBalloonPrefix || "";
    const style = this.app.state.engineeringBalloonStyle || "numeric";
    const nextNum = getNextBalloonNumber(elements, prefix, style);
    this.pendingSyncedBalloonCounter = nextNum;
    if (this.app.state.engineeringBalloonCounter !== nextNum) {
      this.app.setState({ engineeringBalloonCounter: nextNum });
    }
  };

  public clearPendingSyncedBalloonCounter = (): void => {
    this.pendingSyncedBalloonCounter = null;
  };

  public consumePendingSyncedBalloonCounter = (): number | null => {
    const val = this.pendingSyncedBalloonCounter;
    this.pendingSyncedBalloonCounter = null;
    return val;
  };

  public syncBalloonMetadataFromText = (
    textElement: ExcalidrawElement,
    nextText: string,
  ): void => {
    if (!("containerId" in textElement) || !textElement.containerId) {
      return;
    }
    const container = this.app.scene.getNonDeletedElement(
      textElement.containerId,
    );
    const eng = getEngineeringData(container);
    if (!container || eng?.kind !== "balloon") {
      return;
    }
    const curPrefix = eng.prefix ?? "";
    const curStyle = eng.style ?? "numeric";
    const parsedNum = parseBalloonLabel(nextText, curPrefix, curStyle);
    if (parsedNum !== null) {
      if (eng.number !== parsedNum) {
        this.lastBalloonElementsRef = null;
        this.app.scene.mutateElement(container, {
          customData: {
            ...container.customData,
            engineering: {
              ...eng,
              number: parsedNum,
            },
          },
        });
      }
      return;
    }
    const parts = parseBalloonTextParts(nextText, curStyle);
    if (!parts) {
      return;
    }
    if (
      eng.prefix !== parts.prefix ||
      eng.number !== parts.number ||
      eng.style !== parts.style
    ) {
      this.lastBalloonElementsRef = null;
      this.app.scene.mutateElement(container, {
        customData: {
          ...container.customData,
          engineering: {
            kind: "balloon",
            prefix: parts.prefix,
            number: parts.number,
            style: parts.style,
          },
        },
      });
    }
  };

  public insertElectricalSymbol = (
    symbolId: ElectricalSymbolId,
    point?: [number, number],
    autoConnectPorts = true,
    anchorMode: "center" | "anchor" = "center",
    selectInserted = true,
  ): void =>
    this.schematicInserter.insertElectricalSymbol(
      symbolId,
      point,
      autoConnectPorts,
      anchorMode,
      selectInserted,
    );

  public insertDraggedElectricalSymbol = (
    symbolId: ElectricalSymbolId,
    start: [number, number],
    end: [number, number],
    autoConnectPorts = true,
    gridSize?: number | null,
    selectInserted = true,
  ): void =>
    this.schematicInserter.insertDraggedElectricalSymbol(
      symbolId,
      start,
      end,
      autoConnectPorts,
      gridSize,
      selectInserted,
    );

  public insertPidSymbol = (
    symbolId: PidSymbolId,
    point?: [number, number],
    autoConnectPorts = true,
    anchorMode: "center" | "anchor" = "center",
    selectInserted = true,
  ): void =>
    this.schematicInserter.insertPidSymbol(
      symbolId,
      point,
      autoConnectPorts,
      anchorMode,
      selectInserted,
    );

  public insertDraggedPidSymbol = (
    symbolId: PidSymbolId,
    start: [number, number],
    end: [number, number],
    autoConnectPorts = true,
    gridSize?: number | null,
    selectInserted = true,
  ): void =>
    this.schematicInserter.insertDraggedPidSymbol(
      symbolId,
      start,
      end,
      autoConnectPorts,
      gridSize,
      selectInserted,
    );

  public insertAerospaceMarker = (
    markerId: AerospaceMarkerId,
    point?: [number, number],
    anchorMode: "center" | "anchor" = "center",
    selectInserted = true,
  ): void =>
    this.schematicInserter.insertAerospaceMarker(
      markerId,
      point,
      anchorMode,
      selectInserted,
    );

  public connectMovedSymbolPorts = (
    movedElements: readonly ExcalidrawElement[],
  ): number => this.schematicInserter.connectMovedSymbolPorts(movedElements);
}
