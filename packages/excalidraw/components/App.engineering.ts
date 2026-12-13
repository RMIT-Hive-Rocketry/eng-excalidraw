import {
  ARROW_TYPE,
  getGridPoint,
  getLineHeight,
  getSizeFromPoints,
  KEYS,
  matchKey,
  randomId,
  ROUNDNESS,
  TEXT_ALIGN,
  VERTICAL_ALIGN,
  FONT_FAMILY,
  viewportCoordsToSceneCoords,
  type ArrowType,
} from "@excalidraw/common";
import {
  bindBindingElementToFixedPoint,
  computeLinearDimensionOffsetForSnaps,
  findDimensionSnapTarget,
  getContainerCenter,
  getLineHeightInPx,
  getLockedLinearCursorAlignSize,
  getSelectedGroupIdForElement,
  isArrowElement,
  isBindableElement,
  isLinearElement,
  isNonDeletedElement,
  isTextBindableContainer,
  LinearElementEditor,
  newArrowElement,
  newElement,
  newLinearElement,
  newTextElement,
  redrawTextBoundingBox,
  unbindBindingElement,
  type DimensionSnapKind,
  type DimensionSnapTarget,
} from "@excalidraw/element";
import {
  SCHEMATIC_DRAG_THRESHOLD,
  applyPidLabelToLayout,
  computeAngularDimensionGeometry,
  computeClickSchematicLayout,
  computeDraggedSchematicLayout,
  computeLeaderPoints,
  computeLinearDimensionGeometry,
  formatAngleValue,
  formatBalloonLabel,
  formatLinearValue,
  formatRadialValue,
  getElectricalSymbolById,
  getEngineeringData,
  getNextBalloonNumber,
  getNextPidDesignator,
  getPidSymbolById,
  getAerospaceMarkerById,
  isDrawingScaleCalibrated,
  parseBalloonLabel,
  parseBalloonTextParts,
  parseDimensionAngleInput,
  parseDimensionLengthInput,
  snapDragEndToOrthogonal,
  snapPointToAngleIncrement,
  worldToPx,
  type AerospaceMarkerId,
  type ElectricalStandard,
  type ElectricalSymbolId,
  type PidSymbolId,
  type ResolvedSchematicLayout,
  type ResolvedSchematicPrimitive,
  type SchematicSymbolDefinition,
} from "@excalidraw/engineering";
import {
  normalizeRadians,
  pointDistance,
  pointFrom,
  pointRotateRads,
  type GlobalPoint,
  type LocalPoint,
  type Radians,
} from "@excalidraw/math";

import type {
  Arrowhead,
  ExcalidrawArrowElement,
  ExcalidrawBindableElement,
  ExcalidrawElement,
  NonDeleted,
  NonDeletedSceneElementsMap,
  ToolType,
} from "@excalidraw/element/types";

import { trackEvent } from "../analytics";
import { t } from "../i18n";

import { selectGroupsForSelectedElements } from "./App.selection";

import type React from "react";

import type App from "./App";
import type { PointerDownState } from "../types";

export type EngineeringSymbolPalette = "electrical" | "pid";

export type PinnedPaletteViewMode = "grid" | "list";

export const isLinearDimensionBoundToObject = (
  element: ExcalidrawElement,
  elementsMap: ReturnType<App["scene"]["getNonDeletedElementsMap"]>,
): boolean => {
  if (
    !isArrowElement(element) ||
    getEngineeringData(element)?.kind !== "dimension_linear"
  ) {
    return false;
  }
  const hasLiveBinding = (binding: typeof element.startBinding) => {
    const target = binding ? elementsMap.get(binding.elementId) : undefined;
    return Boolean(target && !target.isDeleted);
  };
  return (
    hasLiveBinding(element.startBinding) || hasLiveBinding(element.endBinding)
  );
};

export const ENGINEERING_PINNED_PALETTES_STORAGE_KEY =
  "eng-excalidraw-pinned-symbol-palettes";

export const ENGINEERING_PINNED_PALETTE_VIEW_MODES_STORAGE_KEY =
  "eng-excalidraw-pinned-palette-view-modes";

export const PINNED_PALETTE_EXPANDED_MIN_VIEWPORT_WIDTH_PX = 960;

export const canExpandPinnedPalettes = (viewportWidth: number): boolean =>
  viewportWidth <= 0 ||
  viewportWidth >= PINNED_PALETTE_EXPANDED_MIN_VIEWPORT_WIDTH_PX;

export const ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY =
  "eng-excalidraw-electrical-standard";

export const ENGINEERING_SYMBOL_ROTATE_HINT_SEEN_STORAGE_KEY =
  "eng-excalidraw-symbol-rotate-hint-seen";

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

interface ArrowPrefsSnapshot {
  currentItemArrowType: ArrowType;
  currentItemStartArrowhead: Arrowhead | null;
  currentItemEndArrowhead: Arrowhead | null;
}

export const isEngineeringTool = (
  type: ToolType | "custom",
): type is EngineeringToolType => ENGINEERING_TOOL_SET.has(type);

export const ANGULAR_STEP_1_LABEL = "1/3: Click vertex";
export const ANGULAR_STEP_2_LABEL = "2/3: Click 1st ray";
export const ANGULAR_STEP_3_LABEL = "3/3: Click 2nd ray (Shift: 10°)";

const SYMBOL_PORT_GRID_CELL_SIZE = 64;

const getSymbolPortCellKey = (cx: number, cy: number): string => `${cx},${cy}`;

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
    snappedStart?: [number, number] | null;
    snappedEnd?: [number, number] | null;
    startSnap?: DimensionSnapTarget | null;
    endSnap?: DimensionSnapTarget | null;
  } | null = null;

  private hoverSnap: DimensionSnapTarget | null = null;
  private angularHoverPoint: [number, number] | null = null;
  private symbolHoverPoint: [number, number] | null = null;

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
  private cursorListeners = new Set<() => void>();
  private cursorScenePos: readonly [number, number] | null = null;
  private symbolInsertCount = 0;
  private pendingElectricalSymbolId: ElectricalSymbolId | null = null;
  private pendingPidSymbolId: PidSymbolId | null = null;
  private symbolPlacementRotationSteps: 0 | 1 | 2 | 3 = 0;
  private symbolRotateHintSeenLoaded = false;
  private symbolRotateHintSeen = false;
  private symbolPortGridCache: {
    nonce: number;
    ports: readonly [number, number][];
    cells: Map<string, [number, number][]>;
  } | null = null;
  private pidDesignatorCache: {
    nonce: number;
    values: Map<PidSymbolId, string>;
  } | null = null;
  private pinnedSymbolPalettes: readonly EngineeringSymbolPalette[] = [];
  private pinnedPalettesLoaded = false;
  private pinnedPaletteViewModes: Readonly<
    Record<EngineeringSymbolPalette, PinnedPaletteViewMode>
  > = {
    electrical: "grid",
    pid: "grid",
  };
  private pinnedPaletteViewModesLoaded = false;
  private electricalStandard: ElectricalStandard = "ansi";
  private electricalStandardLoaded = false;
  private pidLabelsEnabled = false;
  private gridSnapOverride: boolean | null = null;
  private angularUseLargerAngle = false;
  private editingDimensionId: string | null = null;
  private lastBalloonFingerprint = "";
  private pendingSyncedBalloonCounter: number | null = null;
  private wireArrowPrefs: ArrowPrefsSnapshot = {
    currentItemArrowType: ARROW_TYPE.elbow,
    currentItemStartArrowhead: null,
    currentItemEndArrowhead: null,
  };
  private savedStandardArrowPrefs: ArrowPrefsSnapshot | null = null;

  private scaleFlashActive = false;
  private scaleFlashToken = 0;
  private scaleFlashTimer: ReturnType<typeof setTimeout> | null = null;
  private hasFlashedScaleForLinearDim = false;

  constructor(private app: App) {}

  public isScaleBoxFlashing = (): boolean => this.scaleFlashActive;

  public getScaleFlashToken = (): number => this.scaleFlashToken;

  public clearScaleBoxFlash = (): void => {
    if (this.scaleFlashTimer !== null) {
      clearTimeout(this.scaleFlashTimer);
      this.scaleFlashTimer = null;
    }
    if (this.scaleFlashActive) {
      this.scaleFlashActive = false;
      this.notify();
    }
  };

  public triggerScaleBoxFlash = (): void => {
    if (this.scaleFlashTimer !== null) {
      clearTimeout(this.scaleFlashTimer);
      this.scaleFlashTimer = null;
    }
    this.scaleFlashToken += 1;
    this.scaleFlashActive = true;
    this.scaleFlashTimer = setTimeout(() => {
      this.scaleFlashTimer = null;
      if (this.scaleFlashActive) {
        this.scaleFlashActive = false;
        this.notify();
      }
    }, 1800);
    this.notify();
  };

  public notifyLinearDimensionToolSelected = (): void => {
    if (!this.hasFlashedScaleForLinearDim) {
      this.hasFlashedScaleForLinearDim = true;
      this.triggerScaleBoxFlash();
    }
  };

  private ensureSymbolRotateHintSeenLoaded(): void {
    if (this.symbolRotateHintSeenLoaded) {
      return;
    }
    this.symbolRotateHintSeenLoaded = true;
    try {
      this.symbolRotateHintSeen =
        this.app.ownerWindow?.localStorage?.getItem(
          ENGINEERING_SYMBOL_ROTATE_HINT_SEEN_STORAGE_KEY,
        ) === "1";
    } catch {
      // Ignore storage restrictions
    }
  }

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
    if (
      nextToolType === "dimension_linear" &&
      prevToolType !== "dimension_linear"
    ) {
      this.notifyLinearDimensionToolSelected();
    }

    if (!this.isSymbolPlacementTool(nextToolType)) {
      this.symbolPlacementRotationSteps = 0;
      return;
    }

    if (!this.isSymbolPlacementTool(prevToolType)) {
      this.symbolPlacementRotationSteps = 0;
      this.ensureSymbolRotateHintSeenLoaded();
      if (!this.symbolRotateHintSeen) {
        this.symbolRotateHintSeen = true;
        try {
          this.app.ownerWindow?.localStorage?.setItem(
            ENGINEERING_SYMBOL_ROTATE_HINT_SEEN_STORAGE_KEY,
            "1",
          );
        } catch {
          // Ignore storage quota / privacy restrictions
        }
        this.app.setToast({
          message: t("engineering.symbolRotateHintToast"),
          closable: true,
        });
      }
    }
  };

  public getArrowPrefPatchForToolSwitch = (
    prevToolType: string,
    nextToolType: string,
    currentState: ArrowPrefsSnapshot,
  ): ArrowPrefsSnapshot | null => {
    const captureSnapshot = (): ArrowPrefsSnapshot => ({
      currentItemArrowType: currentState.currentItemArrowType,
      currentItemStartArrowhead: currentState.currentItemStartArrowhead,
      currentItemEndArrowhead: currentState.currentItemEndArrowhead,
    });
    if (prevToolType === "wire" && nextToolType !== "wire") {
      this.wireArrowPrefs = captureSnapshot();
      return this.savedStandardArrowPrefs
        ? { ...this.savedStandardArrowPrefs }
        : null;
    }
    if (prevToolType !== "wire" && nextToolType === "wire") {
      this.savedStandardArrowPrefs = captureSnapshot();
      return { ...this.wireArrowPrefs };
    }
    return null;
  };

  public resolveArrowPrefPatch = (
    prevState: ArrowPrefsSnapshot,
    patch: ArrowPrefsSnapshot | null,
  ): ArrowPrefsSnapshot =>
    patch ?? {
      currentItemArrowType: prevState.currentItemArrowType,
      currentItemStartArrowhead: prevState.currentItemStartArrowhead,
      currentItemEndArrowhead: prevState.currentItemEndArrowhead,
    };

  private ensurePinnedPalettesLoaded(): void {
    if (this.pinnedPalettesLoaded) {
      return;
    }
    this.pinnedPalettesLoaded = true;
    try {
      const raw = this.app.ownerWindow?.localStorage?.getItem(
        ENGINEERING_PINNED_PALETTES_STORAGE_KEY,
      );
      if (!raw) {
        return;
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return;
      }
      const valid = parsed.filter(
        (item): item is EngineeringSymbolPalette =>
          item === "electrical" || item === "pid",
      );
      this.pinnedSymbolPalettes = Array.from(new Set(valid));
    } catch {
      // Ignore invalid JSON or storage restrictions
    }
  }

  private savePinnedPalettes(next: readonly EngineeringSymbolPalette[]): void {
    this.pinnedSymbolPalettes = next;
    try {
      this.app.ownerWindow?.localStorage?.setItem(
        ENGINEERING_PINNED_PALETTES_STORAGE_KEY,
        JSON.stringify(next),
      );
    } catch {
      // Ignore storage quota / privacy restrictions
    }
    this.notify();
  }

  public getPinnedSymbolPalettes = (): readonly EngineeringSymbolPalette[] => {
    this.ensurePinnedPalettesLoaded();
    return this.pinnedSymbolPalettes;
  };

  public isSymbolPalettePinned = (palette: EngineeringSymbolPalette): boolean =>
    this.getPinnedSymbolPalettes().includes(palette);

  public togglePinnedSymbolPalette = (
    palette: EngineeringSymbolPalette,
  ): void => {
    const cur = this.getPinnedSymbolPalettes();
    this.savePinnedPalettes(
      cur.includes(palette)
        ? cur.filter((p) => p !== palette)
        : [...cur, palette],
    );
  };

  public unpinSymbolPalette = (palette: EngineeringSymbolPalette): void => {
    const cur = this.getPinnedSymbolPalettes();
    if (cur.includes(palette)) {
      this.savePinnedPalettes(cur.filter((p) => p !== palette));
    }
  };

  private ensurePinnedPaletteViewModesLoaded(): void {
    if (this.pinnedPaletteViewModesLoaded) {
      return;
    }
    this.pinnedPaletteViewModesLoaded = true;
    try {
      const raw = this.app.ownerWindow?.localStorage?.getItem(
        ENGINEERING_PINNED_PALETTE_VIEW_MODES_STORAGE_KEY,
      );
      if (!raw) {
        return;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") {
        return;
      }
      this.pinnedPaletteViewModes = {
        electrical: parsed.electrical === "list" ? "list" : "grid",
        pid: parsed.pid === "list" ? "list" : "grid",
      };
    } catch {
      // Ignore invalid JSON or storage restrictions
    }
  }

  public getPinnedPaletteViewModes = (): Readonly<
    Record<EngineeringSymbolPalette, PinnedPaletteViewMode>
  > => {
    this.ensurePinnedPaletteViewModesLoaded();
    return this.pinnedPaletteViewModes;
  };

  public setPinnedPaletteViewMode = (
    palette: EngineeringSymbolPalette,
    mode: PinnedPaletteViewMode,
  ): void => {
    this.ensurePinnedPaletteViewModesLoaded();
    if (this.pinnedPaletteViewModes[palette] === mode) {
      return;
    }
    const next: Readonly<
      Record<EngineeringSymbolPalette, PinnedPaletteViewMode>
    > = {
      ...this.pinnedPaletteViewModes,
      [palette]: mode,
    };
    this.pinnedPaletteViewModes = next;
    try {
      this.app.ownerWindow?.localStorage?.setItem(
        ENGINEERING_PINNED_PALETTE_VIEW_MODES_STORAGE_KEY,
        JSON.stringify(next),
      );
    } catch {
      // Ignore storage quota / privacy restrictions
    }
    this.notify();
  };

  public togglePinnedPaletteViewMode = (
    palette: EngineeringSymbolPalette,
  ): void => {
    const cur = this.getPinnedPaletteViewModes()[palette];
    this.setPinnedPaletteViewMode(palette, cur === "list" ? "grid" : "list");
  };

  private ensureElectricalStandardLoaded(): void {
    if (this.electricalStandardLoaded) {
      return;
    }
    this.electricalStandardLoaded = true;
    try {
      const raw = this.app.ownerWindow?.localStorage?.getItem(
        ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY,
      );
      if (raw === "iec" || raw === "ansi") {
        this.electricalStandard = raw;
      }
    } catch {
      // Ignore storage restrictions
    }
  }

  public getElectricalStandard = (): ElectricalStandard => {
    this.ensureElectricalStandardLoaded();
    return this.electricalStandard;
  };

  public setElectricalStandard = (standard: ElectricalStandard): void => {
    this.ensureElectricalStandardLoaded();
    if (this.electricalStandard === standard) {
      return;
    }
    this.electricalStandard = standard;
    try {
      this.app.ownerWindow?.localStorage?.setItem(
        ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY,
        standard,
      );
    } catch {
      // Ignore storage quota / privacy restrictions
    }
    this.notify();
  };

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

  public getPidLabelsEnabled = (): boolean => this.pidLabelsEnabled;

  public setPidLabelsEnabled = (enabled: boolean): void => {
    if (this.pidLabelsEnabled === enabled) {
      return;
    }
    this.pidLabelsEnabled = enabled;
    this.notify();
  };

  public isAngularUseLargerAngle = (): boolean => this.angularUseLargerAngle;

  public setAngularUseLargerAngle = (enabled: boolean): void => {
    if (this.angularUseLargerAngle === enabled) {
      return;
    }
    this.angularUseLargerAngle = enabled;
    this.notify();
  };

  public togglePidLabelsEnabled = (): void => {
    this.setPidLabelsEnabled(!this.pidLabelsEnabled);
  };

  public getGridSnapOverride = (): boolean | null => this.gridSnapOverride;

  public isGridSnappingEnabled = (): boolean =>
    this.gridSnapOverride ??
    Boolean(this.app.props.gridModeEnabled ?? this.app.state.gridModeEnabled);

  public setGridSnappingEnabled = (enabled: boolean): void => {
    const defaultEnabled = Boolean(
      this.app.props.gridModeEnabled ?? this.app.state.gridModeEnabled,
    );
    const nextOverride = enabled === defaultEnabled ? null : enabled;
    if (this.gridSnapOverride === nextOverride) {
      return;
    }
    this.gridSnapOverride = nextOverride;
    this.notify();
  };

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

  public getEditingDimensionId = (): string | null => this.editingDimensionId;

  public startEditingDimension = (elementId: string): void => {
    if (this.editingDimensionId !== elementId) {
      this.editingDimensionId = elementId;
      this.notify();
    }
  };

  public stopEditingDimension = (): void => {
    if (this.editingDimensionId !== null) {
      this.editingDimensionId = null;
      this.notify();
    }
  };

  public warnBoundDimensionLengthUnsupported = (): void => {
    this.app.setToast({
      message: t("engineering.boundDimensionLengthEditUnsupportedToast"),
      closable: true,
    });
  };

  public handleDimensionDoubleClick = (element: ExcalidrawElement): boolean => {
    const eng = getEngineeringData(element);
    if (
      !eng ||
      (eng.kind !== "dimension_linear" &&
        eng.kind !== "dimension_angular" &&
        eng.kind !== "dimension_radial")
    ) {
      return false;
    }

    if (eng.kind === "dimension_angular") {
      if (isLinearElement(element) && element.points.length >= 3) {
        if (!this.app.state.selectedElementIds[element.id]) {
          this.app.setState({
            selectedElementIds: { [element.id]: true },
          });
        }
        this.startEditingDimension(element.id);
      }
      return true;
    }

    if (
      eng.kind === "dimension_linear" &&
      isLinearDimensionBoundToObject(
        element,
        this.app.scene.getNonDeletedElementsMap(),
      )
    ) {
      this.stopEditingDimension();
      if (!this.app.state.selectedElementIds[element.id]) {
        this.app.setState({
          selectedElementIds: { [element.id]: true },
        });
      }
      this.warnBoundDimensionLengthUnsupported();
      return true;
    }

    if (!isDrawingScaleCalibrated(this.app.state.engineeringScale)) {
      this.stopEditingDimension();
      this.triggerScaleBoxFlash();
      return true;
    }

    if (eng.kind === "dimension_linear") {
      if (!this.app.state.selectedElementIds[element.id]) {
        this.app.setState({
          selectedElementIds: { [element.id]: true },
        });
      }
      this.startEditingDimension(element.id);
      return true;
    }

    // Radial dimensions cannot be inline-resized yet; swallow double-click
    // so Excalidraw does not attach bound text or enter multi-point vertex editing.
    return true;
  };

  public handleSymbolBodyDoubleClick = (
    sceneX: number,
    sceneY: number,
    hitElement: ExcalidrawElement | null,
  ): boolean => {
    const candidate =
      hitElement && getEngineeringData(hitElement)?.kind === "symbol_body"
        ? hitElement
        : (() => {
            const containerHit =
              this.app.text.getTextBindableContainerAtPosition(sceneX, sceneY);
            return containerHit &&
              getEngineeringData(containerHit)?.kind === "symbol_body"
              ? containerHit
              : null;
          })();

    if (!candidate || !isTextBindableContainer(candidate, false)) {
      return false;
    }

    const selectedGroupId = getSelectedGroupIdForElement(
      candidate,
      this.app.state.selectedGroupIds,
    );
    if (selectedGroupId) {
      this.app.store.scheduleCapture();
      this.app.setState((prevState) => ({
        ...prevState,
        ...selectGroupsForSelectedElements(
          {
            editingGroupId: selectedGroupId,
            selectedElementIds: { [candidate.id]: true },
          },
          this.app.scene.getNonDeletedElements(),
          prevState,
          this.app,
        ),
      }));
    }

    const midPoint = getContainerCenter(
      candidate,
      this.app.scene.getNonDeletedElementsMap(),
    );
    this.app.text.startTextEditing({
      sceneX: midPoint.x,
      sceneY: midPoint.y,
      insertAtParentCenter: true,
      container: candidate,
    });
    return true;
  };

  public commitLinearDimensionLength = (
    elementId: string,
    rawInput: string,
    options?: { focusCanvas?: boolean },
  ): boolean => {
    const element = this.app.scene.getElement(elementId);
    if (!element || element.isDeleted || !isLinearElement(element)) {
      this.stopEditingDimension();
      return false;
    }
    const eng = getEngineeringData(element);
    const scale = this.app.state.engineeringScale;
    const elementsMap = this.app.scene.getNonDeletedElementsMap();
    if (
      eng?.kind !== "dimension_linear" ||
      element.points.length < 2 ||
      !isDrawingScaleCalibrated(scale)
    ) {
      this.stopEditingDimension();
      return false;
    }
    if (isLinearDimensionBoundToObject(element, elementsMap)) {
      this.stopEditingDimension();
      this.warnBoundDimensionLengthUnsupported();
      return false;
    }

    const worldLength = parseDimensionLengthInput(rawInput, scale.unit);
    if (worldLength === null) {
      return false;
    }
    const targetPx = worldToPx(worldLength, scale);
    if (!Number.isFinite(targetPx) || targetPx < 1) {
      return false;
    }

    const oldPoints = element.points;
    const p0 = oldPoints[0];
    const pLast = oldPoints[oldPoints.length - 1];
    const dx = pLast[0] - p0[0];
    const dy = pLast[1] - p0[1];
    const span = Math.hypot(dx, dy);
    const ux = span > 1e-6 ? dx / span : 1;
    const uy = span > 1e-6 ? dy / span : 0;

    const newPoints: LocalPoint[] = [
      pointFrom<LocalPoint>(0, 0),
      pointFrom<LocalPoint>(ux * targetPx, uy * targetPx),
    ];

    this.finalizeDimensionPointsEdit(
      element,
      eng,
      p0,
      newPoints,
      true,
      options?.focusCanvas ?? true,
    );
    return true;
  };

  public commitAngularDimensionAngle = (
    elementId: string,
    rawInput: string,
    options?: { focusCanvas?: boolean },
  ): boolean => {
    const element = this.app.scene.getElement(elementId);
    if (!element || element.isDeleted || !isLinearElement(element)) {
      this.stopEditingDimension();
      return false;
    }
    const eng = getEngineeringData(element);
    if (eng?.kind !== "dimension_angular" || element.points.length < 3) {
      this.stopEditingDimension();
      return false;
    }

    const targetDeg = parseDimensionAngleInput(rawInput, {
      allowReflex: Boolean(eng.useLargerAngle),
    });
    if (targetDeg === null) {
      return false;
    }
    const targetRad = (targetDeg * Math.PI) / 180;

    // Points are stored in `[rayA, vertex, rayB]` order (`p1` is the vertex).
    const [p0, p1, p2] = element.points;
    const dxA = p0[0] - p1[0];
    const dyA = p0[1] - p1[1];
    const lenA = Math.hypot(dxA, dyA);
    const angleA = lenA > 1e-6 ? Math.atan2(dyA, dxA) : 0;

    const dxB = p2[0] - p1[0];
    const dyB = p2[1] - p1[1];
    const lenB = Math.hypot(dxB, dyB);
    const angleB = lenB > 1e-6 ? Math.atan2(dyB, dxB) : Math.PI / 4;

    const ccwDelta =
      (((angleB - angleA) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const nextUseLargerAngle = Boolean(eng.useLargerAngle) && targetDeg >= 180;
    const interiorRad = nextUseLargerAngle
      ? Math.PI * 2 - targetRad
      : targetRad;
    const nextAngleB =
      ccwDelta > Math.PI ? angleA - interiorRad : angleA + interiorRad;
    const nextLenB = lenB > 1e-6 ? lenB : Math.max(eng.arcRadius + 16, 40);

    const vx = p1[0] - p0[0];
    const vy = p1[1] - p0[1];
    const newPoints: LocalPoint[] = [
      pointFrom<LocalPoint>(0, 0),
      pointFrom<LocalPoint>(vx, vy),
      pointFrom<LocalPoint>(
        vx + Math.cos(nextAngleB) * nextLenB,
        vy + Math.sin(nextAngleB) * nextLenB,
      ),
    ];

    const nextEng =
      nextUseLargerAngle === Boolean(eng.useLargerAngle)
        ? eng
        : { ...eng, useLargerAngle: nextUseLargerAngle };

    this.finalizeDimensionPointsEdit(
      element,
      nextEng,
      p0,
      newPoints,
      false,
      options?.focusCanvas ?? true,
    );
    return true;
  };

  private finalizeDimensionPointsEdit = (
    element: ReturnType<App["scene"]["getElement"]> & {},
    eng: NonNullable<ReturnType<typeof getEngineeringData>>,
    p0: LocalPoint,
    newPoints: LocalPoint[],
    unbindEnd: boolean,
    focusCanvas = true,
  ): void => {
    if (!isLinearElement(element)) {
      return;
    }
    const oldPoints = element.points;
    let nextX = element.x + p0[0];
    let nextY = element.y + p0[1];
    if (element.angle) {
      const boundsOf = (pts: readonly LocalPoint[]) => {
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const [px, py] of pts) {
          if (px < minX) {
            minX = px;
          }
          if (py < minY) {
            minY = py;
          }
          if (px > maxX) {
            maxX = px;
          }
          if (py > maxY) {
            maxY = py;
          }
        }
        return [minX, minY, maxX, maxY] as const;
      };
      const [oldMinX, oldMinY, oldMaxX, oldMaxY] = boundsOf(oldPoints);
      const oldCenter = pointFrom<GlobalPoint>(
        element.x + (oldMinX + oldMaxX) / 2,
        element.y + (oldMinY + oldMaxY) / 2,
      );
      const oldP0Scene = pointRotateRads(
        pointFrom<GlobalPoint>(element.x + p0[0], element.y + p0[1]),
        oldCenter,
        element.angle,
      );

      const [newMinX, newMinY, newMaxX, newMaxY] = boundsOf(newPoints);
      const newCenter = pointFrom<GlobalPoint>(
        nextX + (newMinX + newMaxX) / 2,
        nextY + (newMinY + newMaxY) / 2,
      );
      const newP0Scene = pointRotateRads(
        pointFrom<GlobalPoint>(nextX, nextY),
        newCenter,
        element.angle,
      );

      nextX += oldP0Scene[0] - newP0Scene[0];
      nextY += oldP0Scene[1] - newP0Scene[1];
    }

    const engChanged = eng !== getEngineeringData(element);
    const hasOverrideText =
      "overrideText" in eng && eng.overrideText !== undefined;
    let nextCustomData = element.customData;
    if (engChanged || hasOverrideText) {
      let nextEng = eng;
      if (hasOverrideText) {
        const { overrideText: _removed, ...restEng } = eng;
        nextEng = restEng;
      }
      nextCustomData = {
        ...element.customData,
        engineering: nextEng,
      };
    }

    this.app.store.scheduleCapture();
    if (unbindEnd && isArrowElement(element) && element.endBinding) {
      unbindBindingElement(element, "end", this.app.scene);
    }
    const updated = this.app.scene.mutateElement(element, {
      x: nextX,
      y: nextY,
      points: newPoints,
      ...getSizeFromPoints(newPoints),
      ...(engChanged || hasOverrideText ? { customData: nextCustomData } : {}),
    });

    if (
      this.app.state.selectedLinearElement?.elementId === element.id &&
      isNonDeletedElement(updated)
    ) {
      this.app.setState({
        selectedLinearElement: new LinearElementEditor(
          updated,
          this.app.scene.getNonDeletedElementsMap(),
        ),
      });
    }

    this.editingDimensionId = null;
    this.notify();
    if (focusCanvas) {
      this.app.focusContainer();
    }
  };

  public subscribe = (cb: () => void): (() => void) => {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  };

  private notify = () => {
    this.listeners.forEach((cb) => cb());
  };

  public subscribeCursor = (cb: () => void): (() => void) => {
    this.cursorListeners.add(cb);
    return () => {
      this.cursorListeners.delete(cb);
    };
  };

  public getCursorScenePos = (): readonly [number, number] | null =>
    this.cursorScenePos;

  private notifyCursor = (): void => {
    for (const cb of this.cursorListeners) {
      cb();
    }
  };

  public setCursorScenePos = (x: number, y: number): void => {
    const prev = this.cursorScenePos;
    if (
      prev &&
      Math.abs(prev[0] - x) <= 0.01 &&
      Math.abs(prev[1] - y) <= 0.01
    ) {
      return;
    }
    this.cursorScenePos = [x, y];
    this.notifyCursor();
  };

  public clearCursorScenePos = (): void => {
    if (this.cursorScenePos !== null) {
      this.cursorScenePos = null;
      this.notifyCursor();
    }
  };

  public hasPendingGesture = (): boolean =>
    Boolean(this.dragState || this.angularState || this.leaderState);

  private isSymbolPlacementTool = (tool: ToolType | "custom"): boolean =>
    tool === "electrical_symbol" ||
    tool === "pid_symbol" ||
    tool === "cg_marker" ||
    tool === "cp_marker";

  public clearHoverPreview = (): void => {
    const hadHover = Boolean(
      this.hoverSnap || this.angularHoverPoint || this.symbolHoverPoint,
    );
    this.hoverSnap = null;
    this.angularHoverPoint = null;
    this.symbolHoverPoint = null;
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
        this.symbolHoverPoint,
    );
    this.dragState = null;
    this.angularState = null;
    this.leaderState = null;
    this.hoverSnap = null;
    this.angularHoverPoint = null;
    this.symbolHoverPoint = null;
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
        Math.abs(prevPt[0] - pt[0]) > 0.01 ||
        Math.abs(prevPt[1] - pt[1]) > 0.01;
      const hadOtherHover =
        this.hoverSnap !== null || this.symbolHoverPoint !== null;
      this.hoverSnap = null;
      this.symbolHoverPoint = null;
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
      const pt = this.snapScenePoint(
        sceneX,
        sceneY,
        Boolean(event[KEYS.CTRL_OR_CMD]),
      );
      const prevPt = this.symbolHoverPoint;
      const pointChanged =
        !prevPt ||
        Math.abs(prevPt[0] - pt[0]) > 0.01 ||
        Math.abs(prevPt[1] - pt[1]) > 0.01;
      const hadOtherHover =
        this.hoverSnap !== null || this.angularHoverPoint !== null;
      this.hoverSnap = null;
      this.angularHoverPoint = null;
      if (pointChanged) {
        this.symbolHoverPoint = pt;
      }
      if (pointChanged || hadOtherHover) {
        this.notify();
      }
      return;
    }

    let hoverCleared = false;
    if (this.angularHoverPoint !== null) {
      this.angularHoverPoint = null;
      hoverCleared = true;
    }
    if (this.symbolHoverPoint !== null) {
      this.symbolHoverPoint = null;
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
          Math.abs(prev.point[0] - nextSnap.point[0]) > 0.01 ||
          Math.abs(prev.point[1] - nextSnap.point[1]) > 0.01));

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

  private getSymbolPortGrid = (): {
    ports: readonly [number, number][];
    cells: Map<string, [number, number][]>;
  } => {
    const nonce = this.app.scene.getSceneNonce();
    if (nonce !== undefined && this.symbolPortGridCache?.nonce === nonce) {
      return this.symbolPortGridCache;
    }

    const ports: [number, number][] = [];
    const cells = new Map<string, [number, number][]>();

    for (const el of this.app.scene.getNonDeletedElements()) {
      if (getEngineeringData(el)?.kind !== "symbol_port") {
        continue;
      }
      const px = el.x + el.width / 2;
      const py = el.y + el.height / 2;
      const point: [number, number] = [px, py];
      ports.push(point);

      const cx = Math.floor(px / SYMBOL_PORT_GRID_CELL_SIZE);
      const cy = Math.floor(py / SYMBOL_PORT_GRID_CELL_SIZE);
      const key = getSymbolPortCellKey(cx, cy);
      const bucket = cells.get(key);
      if (bucket) {
        bucket.push(point);
      } else {
        cells.set(key, [point]);
      }
    }

    const result = { ports, cells };
    if (nonce !== undefined) {
      this.symbolPortGridCache = { nonce, ...result };
    }
    return result;
  };

  public findNearestSymbolPort = (
    x: number,
    y: number,
  ): [number, number] | null => {
    const { ports, cells } = this.getSymbolPortGrid();
    if (ports.length === 0) {
      return null;
    }

    const threshold = 14 / this.app.state.zoom.value;
    let bestPort: [number, number] | null = null;
    let bestDistSq = threshold * threshold;

    const minCx = Math.floor((x - threshold) / SYMBOL_PORT_GRID_CELL_SIZE);
    const maxCx = Math.floor((x + threshold) / SYMBOL_PORT_GRID_CELL_SIZE);
    const minCy = Math.floor((y - threshold) / SYMBOL_PORT_GRID_CELL_SIZE);
    const maxCy = Math.floor((y + threshold) / SYMBOL_PORT_GRID_CELL_SIZE);
    const cellCount = (maxCx - minCx + 1) * (maxCy - minCy + 1);

    if (cellCount > ports.length) {
      for (const point of ports) {
        const dx = point[0] - x;
        const dy = point[1] - y;
        const distSq = dx * dx + dy * dy;
        if (distSq <= bestDistSq) {
          bestDistSq = distSq;
          bestPort = point;
        }
      }
      return bestPort;
    }

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const bucket = cells.get(getSymbolPortCellKey(cx, cy));
        if (!bucket) {
          continue;
        }
        for (const point of bucket) {
          const dx = point[0] - x;
          const dy = point[1] - y;
          const distSq = dx * dx + dy * dy;
          if (distSq <= bestDistSq) {
            bestDistSq = distSq;
            bestPort = point;
          }
        }
      }
    }

    return bestPort;
  };

  public getNextPidDesignator = (symbolId: PidSymbolId): string => {
    const nonce = this.app.scene.getSceneNonce();
    if (nonce === undefined) {
      return getNextPidDesignator(
        this.app.scene.getNonDeletedElements(),
        symbolId,
      );
    }

    if (this.pidDesignatorCache?.nonce === nonce) {
      const cached = this.pidDesignatorCache.values.get(symbolId);
      if (cached !== undefined) {
        return cached;
      }
    } else {
      this.pidDesignatorCache = { nonce, values: new Map() };
    }

    const designator = getNextPidDesignator(
      this.app.scene.getNonDeletedElements(),
      symbolId,
    );
    this.pidDesignatorCache.values.set(symbolId, designator);
    return designator;
  };

  public handlePointerDown = (
    event: React.PointerEvent<HTMLElement>,
    pointerDownState: PointerDownState,
  ): boolean => {
    const tool = this.app.state.activeTool.type;
    if (!isEngineeringTool(tool) || tool === "wire") {
      if (
        this.hoverSnap !== null ||
        this.angularHoverPoint !== null ||
        this.symbolHoverPoint !== null
      ) {
        this.hoverSnap = null;
        this.angularHoverPoint = null;
        this.symbolHoverPoint = null;
        this.notify();
      }
      return false;
    }
    this.hoverSnap = null;
    this.angularHoverPoint = null;
    this.symbolHoverPoint = null;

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
          ) >= 4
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
        if (pointDistance(pointFrom(...vertex), pointFrom(...rayBPt)) >= 4) {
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
                arcRadius: 40,
                ...(this.angularUseLargerAngle ? { useLargerAngle: true } : {}),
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
            ) >= 4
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
          ) >= 4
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
          ) >= 4
        ) {
          current = portMatch;
          snappedEnd = portMatch;
        } else {
          current = snapDragEndToOrthogonal(this.dragState.start, pt, 4);
        }
      }
      this.dragState = {
        ...this.dragState,
        current,
        altKey: Boolean(event.altKey),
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
      const landingLength = 72;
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
      const textX = shelfLeftX + 6;
      const textY = shelfY - lineHeightPx - 4;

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
      const size = Math.max(38, Math.ceil((label.length * 10 + 18) / 0.7));
      const fontSize = 14;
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
        const autoConnectPorts = !childEvent[KEYS.CTRL_OR_CMD];
        const dragSpan = Math.hypot(
          drag.current[0] - drag.start[0],
          drag.current[1] - drag.start[1],
        );
        if (dragSpan < SCHEMATIC_DRAG_THRESHOLD) {
          this.insertElectricalSymbol(
            symbolId,
            drag.rawStart,
            autoConnectPorts,
          );
        } else {
          this.insertDraggedElectricalSymbol(
            symbolId,
            drag.start,
            drag.current,
            autoConnectPorts,
          );
        }
      }
      this.notify();
      return true;
    }

    if (drag.tool === "pid_symbol") {
      const symbolId = this.pendingPidSymbolId;
      if (symbolId) {
        const autoConnectPorts = !childEvent[KEYS.CTRL_OR_CMD];
        const dragSpan = Math.hypot(
          drag.current[0] - drag.start[0],
          drag.current[1] - drag.start[1],
        );
        if (dragSpan < SCHEMATIC_DRAG_THRESHOLD) {
          this.insertPidSymbol(symbolId, drag.rawStart, autoConnectPorts);
        } else {
          this.insertDraggedPidSymbol(
            symbolId,
            drag.start,
            drag.current,
            autoConnectPorts,
          );
        }
      }
      this.notify();
      return true;
    }

    if (drag.tool === "cg_marker" || drag.tool === "cp_marker") {
      this.insertAerospaceMarker(drag.tool, drag.current);
      this.notify();
      return true;
    }

    const span = Math.hypot(
      drag.current[0] - drag.start[0],
      drag.current[1] - drag.start[1],
    );
    if (span < 4) {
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
        32,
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
            extGap: 6,
            extOvershoot: 6,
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
          32,
        );
        const geom = computeLinearDimensionGeometry(
          start,
          current,
          offset,
          6,
          6,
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
      if (
        (tool === "electrical_symbol" || tool === "pid_symbol") &&
        span >= SCHEMATIC_DRAG_THRESHOLD
      ) {
        const symbol =
          tool === "electrical_symbol"
            ? this.pendingElectricalSymbolId
              ? getElectricalSymbolById(
                  this.pendingElectricalSymbolId,
                  this.getElectricalStandard(),
                )
              : undefined
            : this.pendingPidSymbolId
            ? getPidSymbolById(this.pendingPidSymbolId)
            : undefined;
        if (symbol) {
          let layout = computeDraggedSchematicLayout(symbol, start, current);
          if (
            tool === "pid_symbol" &&
            this.pidLabelsEnabled &&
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
            snappedEnd: this.dragState.snappedEnd ?? null,
          };
        }
      }
      if (tool === "cg_marker" || tool === "cp_marker") {
        const marker = getAerospaceMarkerById(tool);
        if (marker) {
          const layout = computeClickSchematicLayout(
            marker,
            current[0] - marker.width / 2,
            current[1] - marker.height / 2,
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
        40,
        this.angularUseLargerAngle,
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
      const symbol =
        activeToolType === "electrical_symbol"
          ? this.pendingElectricalSymbolId
            ? getElectricalSymbolById(
                this.pendingElectricalSymbolId,
                this.getElectricalStandard(),
              )
            : undefined
          : activeToolType === "pid_symbol"
          ? this.pendingPidSymbolId
            ? getPidSymbolById(this.pendingPidSymbolId)
            : undefined
          : activeToolType === "cg_marker" || activeToolType === "cp_marker"
          ? getAerospaceMarkerById(activeToolType)
          : undefined;
      if (symbol) {
        let layout = computeClickSchematicLayout(
          symbol,
          this.symbolHoverPoint[0] - symbol.width / 2,
          this.symbolHoverPoint[1] - symbol.height / 2,
          this.getSymbolPlacementRotation(),
        );
        if (
          activeToolType === "pid_symbol" &&
          this.pidLabelsEnabled &&
          this.pendingPidSymbolId
        ) {
          const designator = this.getNextPidDesignator(this.pendingPidSymbolId);
          layout = applyPidLabelToLayout(layout, designator);
        }
        return {
          kind: "schematic_preview",
          primitives: layout.primitives,
          ports: layout.ports,
          isGhost: true,
        };
      }
    }

    if (this.leaderState) {
      const { target, hover } = this.leaderState;
      const localPts = computeLeaderPoints(target, hover, 72);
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

  private computeBalloonFingerprint = (): string => {
    const elements = this.app.scene.getNonDeletedElements();
    const textByContainer = new Map<string, string>();
    for (const el of elements) {
      if (el.type === "text" && el.containerId) {
        textByContainer.set(el.containerId, el.originalText ?? el.text ?? "");
      }
    }
    const entries: string[] = [];
    for (const el of elements) {
      const eng = getEngineeringData(el);
      if (eng?.kind !== "balloon") {
        continue;
      }
      const liveText = textByContainer.get(el.id);
      if (liveText !== undefined) {
        entries.push(`${el.id}:${liveText}`);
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

  public syncBalloonCounterFromScene = (force = false): void => {
    const fingerprint = this.computeBalloonFingerprint();
    if (!force && fingerprint === this.lastBalloonFingerprint) {
      return;
    }
    this.lastBalloonFingerprint = fingerprint;
    const prefix = this.app.state.engineeringBalloonPrefix || "";
    const style = this.app.state.engineeringBalloonStyle || "numeric";
    const nextNum = getNextBalloonNumber(
      this.app.scene.getNonDeletedElements(),
      prefix,
      style,
    );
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
    centerPoint?: [number, number],
    autoConnectPorts = true,
  ): void => {
    const symbol = getElectricalSymbolById(
      symbolId,
      this.getElectricalStandard(),
    );
    if (symbol) {
      this.insertSchematicSymbol(
        symbol,
        centerPoint,
        undefined,
        autoConnectPorts,
      );
    }
  };

  public insertDraggedElectricalSymbol = (
    symbolId: ElectricalSymbolId,
    start: [number, number],
    end: [number, number],
    autoConnectPorts = true,
  ): void => {
    const symbol = getElectricalSymbolById(
      symbolId,
      this.getElectricalStandard(),
    );
    if (symbol) {
      this.insertSchematicLayout(
        computeDraggedSchematicLayout(symbol, start, end),
        false,
        symbol.id,
        undefined,
        autoConnectPorts,
      );
    }
  };

  public insertPidSymbol = (
    symbolId: PidSymbolId,
    centerPoint?: [number, number],
    autoConnectPorts = true,
  ): void => {
    const symbol = getPidSymbolById(symbolId);
    if (symbol) {
      const labelDesignator = this.pidLabelsEnabled
        ? this.getNextPidDesignator(symbolId)
        : undefined;
      this.insertSchematicSymbol(
        symbol,
        centerPoint,
        labelDesignator,
        autoConnectPorts,
      );
    }
  };

  public insertDraggedPidSymbol = (
    symbolId: PidSymbolId,
    start: [number, number],
    end: [number, number],
    autoConnectPorts = true,
  ): void => {
    const symbol = getPidSymbolById(symbolId);
    if (symbol) {
      const labelDesignator = this.pidLabelsEnabled
        ? this.getNextPidDesignator(symbolId)
        : undefined;
      this.insertSchematicLayout(
        computeDraggedSchematicLayout(symbol, start, end),
        false,
        symbol.id,
        labelDesignator,
        autoConnectPorts,
      );
    }
  };

  public insertAerospaceMarker = (
    markerId: AerospaceMarkerId,
    centerPoint?: [number, number],
  ): void => {
    const marker = getAerospaceMarkerById(markerId);
    if (marker) {
      this.insertSchematicSymbol(marker, centerPoint, undefined, false);
    }
  };

  private hasDirectPortConnection = (
    portAId: string,
    portBId: string,
    elementsMap: NonDeletedSceneElementsMap,
  ): boolean => {
    const portA = elementsMap.get(portAId);
    if (!portA?.boundElements) {
      return false;
    }
    for (const bound of portA.boundElements) {
      if (bound.type !== "arrow") {
        continue;
      }
      const arrow = elementsMap.get(bound.id);
      if (!isArrowElement(arrow)) {
        continue;
      }
      const startId = arrow.startBinding?.elementId;
      const endId = arrow.endBinding?.elementId;
      if (
        (startId === portAId && endId === portBId) ||
        (startId === portBId && endId === portAId)
      ) {
        return true;
      }
    }
    return false;
  };

  private createPortJoinWire = (
    portA: NonDeleted<ExcalidrawBindableElement>,
    portB: NonDeleted<ExcalidrawBindableElement>,
  ): ExcalidrawArrowElement => {
    const ax = portA.x + portA.width / 2;
    const ay = portA.y + portA.height / 2;
    const bx = portB.x + portB.width / 2;
    const by = portB.y + portB.height / 2;
    const dx = bx - ax;
    const dy = by - ay;
    const {
      currentItemArrowType,
      currentItemStartArrowhead,
      currentItemEndArrowhead,
    } = this.wireArrowPrefs;
    const elbowed = currentItemArrowType === ARROW_TYPE.elbow;
    const roundness =
      currentItemArrowType === ARROW_TYPE.round
        ? { type: ROUNDNESS.PROPORTIONAL_RADIUS }
        : null;
    const points: LocalPoint[] =
      elbowed && Math.abs(dx) >= 1e-3 && Math.abs(dy) >= 1e-3
        ? [
            pointFrom<LocalPoint>(0, 0),
            pointFrom<LocalPoint>(dx, 0),
            pointFrom<LocalPoint>(dx, dy),
          ]
        : [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(dx, dy)];

    const wire = newArrowElement({
      type: "arrow",
      x: ax,
      y: ay,
      points,
      ...getSizeFromPoints(points),
      strokeColor: this.app.state.currentItemStrokeColor,
      backgroundColor: "transparent",
      fillStyle: this.app.state.currentItemFillStyle,
      strokeWidth: this.app.getCurrentItemStrokeWidth("line"),
      strokeStyle: this.app.state.currentItemStrokeStyle,
      roughness: this.app.state.currentItemRoughness,
      opacity: this.app.state.currentItemOpacity,
      roundness,
      elbowed,
      startArrowhead: currentItemStartArrowhead,
      endArrowhead: currentItemEndArrowhead,
      groupIds: [],
      locked: false,
      customData: {
        engineering: {
          kind: "wire",
        },
      },
    });

    this.app.insertNewElement(wire);
    const elementsMap = this.app.scene.getNonDeletedElementsMap();
    const latestWire = (elementsMap.get(wire.id) ?? wire) as typeof wire;
    const latestPortA = (elementsMap.get(portA.id) ?? portA) as typeof portA;
    const latestPortB = (elementsMap.get(portB.id) ?? portB) as typeof portB;
    bindBindingElementToFixedPoint(
      latestWire,
      latestPortA,
      "start",
      [0.5001, 0.5001],
      this.app.scene,
      "inside",
    );
    bindBindingElementToFixedPoint(
      latestWire,
      latestPortB,
      "end",
      [0.5001, 0.5001],
      this.app.scene,
      "inside",
    );
    return latestWire;
  };

  private connectSymbolPortsToExisting = (
    ports: readonly ExcalidrawElement[],
    excludedIds?: ReadonlySet<string>,
  ): number => {
    const threshold = Math.min(
      12,
      10 / Math.max(this.app.state.zoom.value, 0.25),
    );
    const portIds = new Set(ports.map((p) => p.id));
    let elementsMap = this.app.scene.getNonDeletedElementsMap();
    const candidatePorts = this.app.scene
      .getNonDeletedElements()
      .filter(
        (el) =>
          isBindableElement(el) &&
          getEngineeringData(el)?.kind === "symbol_port" &&
          !portIds.has(el.id) &&
          !excludedIds?.has(el.id),
      );
    if (candidatePorts.length === 0) {
      return 0;
    }

    let createdCount = 0;
    for (const rawPort of ports) {
      const port = elementsMap.get(rawPort.id);
      if (!port || !isBindableElement(port)) {
        continue;
      }
      const px = port.x + port.width / 2;
      const py = port.y + port.height / 2;
      const portGroups = new Set(port.groupIds);

      let bestCandidate: NonDeleted<ExcalidrawBindableElement> | null = null;
      let bestDist = threshold;
      for (const rawCandidate of candidatePorts) {
        const candidate = elementsMap.get(rawCandidate.id);
        if (
          !candidate ||
          !isBindableElement(candidate) ||
          candidate.groupIds.some((gid) => portGroups.has(gid))
        ) {
          continue;
        }
        const cx = candidate.x + candidate.width / 2;
        const cy = candidate.y + candidate.height / 2;
        const dist = Math.hypot(cx - px, cy - py);
        if (dist <= bestDist) {
          bestDist = dist;
          bestCandidate = candidate;
        }
      }

      if (
        bestCandidate &&
        !this.hasDirectPortConnection(bestCandidate.id, port.id, elementsMap)
      ) {
        this.createPortJoinWire(bestCandidate, port);
        createdCount += 1;
        elementsMap = this.app.scene.getNonDeletedElementsMap();
      }
    }

    return createdCount;
  };

  public connectMovedSymbolPorts = (
    movedElements: readonly ExcalidrawElement[],
  ): number => {
    const movedPorts = movedElements.filter(
      (el) =>
        isBindableElement(el) && getEngineeringData(el)?.kind === "symbol_port",
    );
    if (movedPorts.length === 0) {
      return 0;
    }
    const movedIds = new Set(movedElements.map((el) => el.id));
    const createdCount = this.connectSymbolPortsToExisting(
      movedPorts,
      movedIds,
    );
    if (createdCount > 0) {
      this.app.store.scheduleCapture();
      this.notify();
    }
    return createdCount;
  };

  private insertSchematicSymbol = (
    symbol: SchematicSymbolDefinition,
    centerPoint?: [number, number],
    pidLabelDesignator?: string,
    autoConnectPorts = true,
  ): void => {
    let originX: number;
    let originY: number;
    if (centerPoint) {
      originX = centerPoint[0] - symbol.width / 2;
      originY = centerPoint[1] - symbol.height / 2;
    } else {
      const center = viewportCoordsToSceneCoords(
        {
          clientX: this.app.state.offsetLeft + this.app.state.width / 2,
          clientY: this.app.state.offsetTop + this.app.state.height / 2,
        },
        this.app.state,
      );
      const stagger = (this.symbolInsertCount % 5) * 18;
      this.symbolInsertCount += 1;
      originX = center.x - symbol.width / 2 + stagger;
      originY = center.y - symbol.height / 2 + stagger;
    }
    this.insertSchematicLayout(
      computeClickSchematicLayout(
        symbol,
        originX,
        originY,
        this.getSymbolPlacementRotation(),
      ),
      !centerPoint,
      symbol.id,
      pidLabelDesignator,
      autoConnectPorts,
    );
  };

  private insertSchematicLayout = (
    layout: ResolvedSchematicLayout,
    revertToSelection: boolean,
    symbolId?: string,
    pidLabelDesignator?: string,
    autoConnectPorts = true,
  ): void => {
    const effectiveLayout = pidLabelDesignator
      ? applyPidLabelToLayout(layout, pidLabelDesignator)
      : layout;
    const groupId = randomId();
    const strokeColor = this.app.state.currentItemStrokeColor;
    const strokeWidth = this.app.getCurrentItemStrokeWidth("line");
    const roughness = this.app.state.currentItemRoughness;
    const opacity = this.app.state.currentItemOpacity;
    const fillStyle = this.app.state.currentItemFillStyle;

    const created: ExcalidrawElement[] = [];

    for (const prim of effectiveLayout.primitives) {
      if (prim.kind === "line") {
        const [firstX, firstY] = prim.points[0];
        const localPts: LocalPoint[] = prim.points.map(([px, py]) =>
          pointFrom<LocalPoint>(px - firstX, py - firstY),
        );
        created.push(
          newLinearElement({
            type: "line",
            x: firstX,
            y: firstY,
            points: localPts,
            ...getSizeFromPoints(localPts),
            polygon: Boolean(prim.polygon),
            strokeColor,
            backgroundColor: prim.filled ? strokeColor : "transparent",
            fillStyle: prim.filled ? "solid" : fillStyle,
            strokeWidth,
            strokeStyle: prim.strokeStyle ?? "solid",
            roughness,
            opacity,
            roundness: null,
            groupIds: [groupId],
            locked: false,
          }),
        );
      } else if (prim.kind === "rectangle") {
        created.push(
          newElement({
            type: "rectangle",
            x: prim.cx - prim.width / 2,
            y: prim.cy - prim.height / 2,
            width: prim.width,
            height: prim.height,
            angle: normalizeRadians(prim.angle as Radians),
            strokeColor,
            backgroundColor: prim.filled ? strokeColor : "transparent",
            fillStyle: prim.filled ? "solid" : fillStyle,
            strokeWidth,
            strokeStyle: prim.strokeStyle ?? "solid",
            roughness,
            opacity,
            roundness: null,
            groupIds: [groupId],
            locked: false,
            customData: prim.boundTextDefaults
              ? {
                  engineering: {
                    kind: "symbol_body",
                    symbolId: symbolId ?? "",
                    defaultTextSuffix: prim.boundTextDefaults.suffix,
                    defaultTextColor: prim.boundTextDefaults.strokeColor,
                    defaultTextFontSize: prim.boundTextDefaults.fontSize,
                  },
                }
              : undefined,
          }),
        );
      } else if (prim.kind === "ellipse") {
        created.push(
          newElement({
            type: "ellipse",
            x: prim.cx - prim.width / 2,
            y: prim.cy - prim.height / 2,
            width: prim.width,
            height: prim.height,
            angle: normalizeRadians(prim.angle as Radians),
            strokeColor,
            backgroundColor: prim.filled ? strokeColor : "transparent",
            fillStyle: prim.filled ? "solid" : fillStyle,
            strokeWidth,
            strokeStyle: prim.strokeStyle ?? "solid",
            roughness,
            opacity,
            roundness: null,
            groupIds: [groupId],
            locked: false,
            customData: prim.boundTextDefaults
              ? {
                  engineering: {
                    kind: "symbol_body",
                    symbolId: symbolId ?? "",
                    defaultTextSuffix: prim.boundTextDefaults.suffix,
                    defaultTextColor: prim.boundTextDefaults.strokeColor,
                    defaultTextFontSize: prim.boundTextDefaults.fontSize,
                  },
                }
              : undefined,
          }),
        );
      } else if (prim.kind === "arrow") {
        const [firstX, firstY] = prim.points[0];
        const localPts: LocalPoint[] = prim.points.map(([px, py]) =>
          pointFrom<LocalPoint>(px - firstX, py - firstY),
        );
        created.push(
          newArrowElement({
            type: "arrow",
            x: firstX,
            y: firstY,
            points: localPts,
            ...getSizeFromPoints(localPts),
            strokeColor,
            backgroundColor: "transparent",
            fillStyle,
            strokeWidth,
            strokeStyle: "solid",
            roughness,
            opacity,
            roundness: null,
            elbowed: false,
            startArrowhead: null,
            endArrowhead: "arrow",
            groupIds: [groupId],
            locked: false,
          }),
        );
      } else if (prim.kind === "text") {
        const textEl = newTextElement({
          x: prim.cx,
          y: prim.cy,
          text: prim.text,
          fontSize: prim.fontSize,
          fontFamily: FONT_FAMILY.Cascadia,
          strokeColor,
          textAlign: prim.textAlign ?? TEXT_ALIGN.LEFT,
          verticalAlign: prim.verticalAlign ?? VERTICAL_ALIGN.TOP,
          groupIds: [groupId],
          locked: false,
          renderEnvironment: this.app.renderEnvironment,
          customData: prim.isPidLabel
            ? {
                engineering: {
                  kind: "pid_label",
                  symbolId: symbolId ?? "",
                },
              }
            : undefined,
        });
        created.push(
          prim.centeredAtPoint
            ? {
                ...textEl,
                x: prim.cx - textEl.width / 2,
                y: prim.cy - textEl.height / 2,
              }
            : textEl,
        );
      }
    }

    const SYMBOL_PORT_SIZE = 10;
    const createdPorts: ExcalidrawElement[] = [];

    for (const [px, py] of effectiveLayout.ports) {
      const portEl = newElement({
        type: "ellipse",
        x: px - SYMBOL_PORT_SIZE / 2,
        y: py - SYMBOL_PORT_SIZE / 2,
        width: SYMBOL_PORT_SIZE,
        height: SYMBOL_PORT_SIZE,
        strokeColor: "transparent",
        backgroundColor: "transparent",
        fillStyle: "solid",
        strokeWidth: 1,
        strokeStyle: "solid",
        roughness: 0,
        opacity: 100,
        roundness: null,
        groupIds: [groupId],
        locked: false,
        customData: {
          engineering: {
            kind: "symbol_port",
          },
        },
      });
      created.push(portEl);
      createdPorts.push(portEl);
    }

    if (created.length === 0) {
      return;
    }

    const selectedElementIds = created.reduce(
      (acc: Record<string, true>, el) => {
        acc[el.id] = true;
        return acc;
      },
      {},
    );

    this.app.insertNewElements(created);
    if (autoConnectPorts && createdPorts.length > 0) {
      this.connectSymbolPortsToExisting(
        createdPorts,
        new Set(created.map((el) => el.id)),
      );
    }
    if (revertToSelection) {
      this.app.setActiveTool({ type: "selection" });
    }
    this.app.setState({
      selectedElementIds,
      selectedGroupIds: { [groupId]: true },
    });
    this.app.store.scheduleCapture();
    this.notify();
  };
}
