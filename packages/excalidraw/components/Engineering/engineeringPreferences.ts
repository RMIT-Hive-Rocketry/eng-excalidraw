import { ARROW_TYPE, type ArrowType } from "@excalidraw/common";

import type { ElectricalStandard } from "@excalidraw/engineering";
import type { Arrowhead, ToolType } from "@excalidraw/element/types";

import { t } from "../../i18n";
import { getShortcutKey } from "../../shortcut";

import type App from "../App";

export type EngineeringSymbolPalette = "electrical" | "pid";

export type PinnedPaletteViewMode = "grid" | "list";

export interface ArrowPrefsSnapshot {
  currentItemArrowType: ArrowType;
  currentItemStartArrowhead: Arrowhead | null;
  currentItemEndArrowhead: Arrowhead | null;
}

export const ENGINEERING_PINNED_PALETTES_STORAGE_KEY =
  "eng-excalidraw-pinned-symbol-palettes";

export const DEFAULT_PINNED_SYMBOL_PALETTES: readonly EngineeringSymbolPalette[] =
  ["electrical", "pid"];

export const ENGINEERING_PINNED_PALETTE_VIEW_MODES_STORAGE_KEY =
  "eng-excalidraw-pinned-palette-view-modes";

export const PINNED_PALETTE_EXPANDED_MIN_VIEWPORT_WIDTH_PX = 960;
const SCALE_BOX_FLASH_DURATION_MS = 1800;

export const canExpandPinnedPalettes = (viewportWidth: number): boolean =>
  viewportWidth <= 0 ||
  viewportWidth >= PINNED_PALETTE_EXPANDED_MIN_VIEWPORT_WIDTH_PX;

export const ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY =
  "eng-excalidraw-electrical-standard";

export const ENGINEERING_SYMBOL_ROTATE_HINT_SEEN_STORAGE_KEY =
  "eng-excalidraw-symbol-rotate-hint-seen";

export const ENGINEERING_SYMBOL_REPEAT_HINT_SEEN_STORAGE_KEY =
  "eng-excalidraw-symbol-repeat-hint-seen";

export const ENGINEERING_SYMBOL_REPEAT_HINT_WINDOW_MS = 15_000;

/**
 * Manages persisted engineering UI preferences, grid snap overrides,
 * wire/arrow preference swapping, and scale-box flash timing.
 */
export class EngineeringPreferencesStore {
  private symbolRotateHintSeenLoaded = false;
  private symbolRotateHintSeen = false;
  private symbolRepeatHintSeenLoaded = false;
  private symbolRepeatHintSeen = false;
  private lastSingleSymbolPlacement: {
    itemKey: string;
    timestamp: number;
  } | null = null;
  private pinnedSymbolPalettes: readonly EngineeringSymbolPalette[] =
    DEFAULT_PINNED_SYMBOL_PALETTES;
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
  private wireElbowSharpCorners = true;
  private arrowElbowSharpCorners = false;

  private wireArrowPrefs: ArrowPrefsSnapshot = {
    currentItemArrowType: ARROW_TYPE.elbow,
    currentItemStartArrowhead: null,
    currentItemEndArrowhead: null,
  };
  private savedStandardArrowPrefs: ArrowPrefsSnapshot | null = null;

  private scaleFlashActive = false;
  private scaleFlashToken = 0;
  private scaleFlashTimer: number | null = null;
  private hasFlashedScaleForLinearDim = false;

  constructor(private app: App, private notify: () => void) {}

  public isScaleBoxFlashing = (): boolean => this.scaleFlashActive;

  public getScaleFlashToken = (): number => this.scaleFlashToken;

  public clearScaleBoxFlash = (): void => {
    if (this.scaleFlashTimer !== null) {
      this.app.ownerWindow.clearTimeout(this.scaleFlashTimer);
      this.scaleFlashTimer = null;
    }
    if (this.scaleFlashActive) {
      this.scaleFlashActive = false;
      this.notify();
    }
  };

  public triggerScaleBoxFlash = (): void => {
    if (this.scaleFlashTimer !== null) {
      this.app.ownerWindow.clearTimeout(this.scaleFlashTimer);
      this.scaleFlashTimer = null;
    }
    this.scaleFlashToken += 1;
    this.scaleFlashActive = true;
    this.scaleFlashTimer = this.app.ownerWindow.setTimeout(() => {
      this.scaleFlashTimer = null;
      if (this.scaleFlashActive) {
        this.scaleFlashActive = false;
        this.notify();
      }
    }, SCALE_BOX_FLASH_DURATION_MS);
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

  public showSymbolRotateHintIfUnseen = (): void => {
    this.ensureSymbolRotateHintSeenLoaded();
    if (this.symbolRotateHintSeen) {
      return;
    }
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
  };

  private ensureSymbolRepeatHintSeenLoaded(): void {
    if (this.symbolRepeatHintSeenLoaded) {
      return;
    }
    this.symbolRepeatHintSeenLoaded = true;
    try {
      this.symbolRepeatHintSeen =
        this.app.ownerWindow?.localStorage?.getItem(
          ENGINEERING_SYMBOL_REPEAT_HINT_SEEN_STORAGE_KEY,
        ) === "1";
    } catch {
      // Ignore storage restrictions
    }
  }

  private markSymbolRepeatHintSeen(): void {
    this.symbolRepeatHintSeenLoaded = true;
    if (this.symbolRepeatHintSeen) {
      return;
    }
    this.symbolRepeatHintSeen = true;
    try {
      this.app.ownerWindow?.localStorage?.setItem(
        ENGINEERING_SYMBOL_REPEAT_HINT_SEEN_STORAGE_KEY,
        "1",
      );
    } catch {
      // Ignore storage quota / privacy restrictions
    }
  }

  public showSymbolRepeatHintIfUnseen = (): void => {
    this.ensureSymbolRepeatHintSeenLoaded();
    if (this.symbolRepeatHintSeen) {
      return;
    }
    this.markSymbolRepeatHintSeen();
    this.app.setToast({
      message: t("engineering.symbolRepeatHintToast", {
        shortcut: getShortcutKey("Alt"),
      }),
      closable: true,
    });
  };

  public recordSymbolPlacement = (
    itemKey: string,
    options: { usedAltPlace: boolean; toolLocked: boolean },
  ): void => {
    if (options.usedAltPlace) {
      this.markSymbolRepeatHintSeen();
      this.lastSingleSymbolPlacement = null;
      return;
    }
    if (options.toolLocked) {
      this.lastSingleSymbolPlacement = null;
      return;
    }
    const now = Date.now();
    const prev = this.lastSingleSymbolPlacement;
    this.lastSingleSymbolPlacement = { itemKey, timestamp: now };
    if (
      prev &&
      prev.itemKey === itemKey &&
      now - prev.timestamp <= ENGINEERING_SYMBOL_REPEAT_HINT_WINDOW_MS
    ) {
      this.showSymbolRepeatHintIfUnseen();
    }
  };

  public getWireArrowPrefs = (): ArrowPrefsSnapshot => this.wireArrowPrefs;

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

  public getPidLabelsEnabled = (): boolean => this.pidLabelsEnabled;

  public setPidLabelsEnabled = (enabled: boolean): void => {
    if (this.pidLabelsEnabled === enabled) {
      return;
    }
    this.pidLabelsEnabled = enabled;
    this.notify();
  };

  public togglePidLabelsEnabled = (): void => {
    this.setPidLabelsEnabled(!this.pidLabelsEnabled);
  };

  public isAngularUseLargerAngle = (): boolean => this.angularUseLargerAngle;

  public setAngularUseLargerAngle = (enabled: boolean): void => {
    if (this.angularUseLargerAngle === enabled) {
      return;
    }
    this.angularUseLargerAngle = enabled;
    this.notify();
  };

  public isWireElbowSharpCorners = (): boolean => this.wireElbowSharpCorners;

  public isArrowElbowSharpCorners = (): boolean => this.arrowElbowSharpCorners;

  public setElbowSharpCorners = (sharp: boolean, toolType?: string): void => {
    const targetTool = toolType ?? this.app.state.activeTool.type;
    if (targetTool === "wire") {
      if (this.wireElbowSharpCorners === sharp) {
        return;
      }
      this.wireElbowSharpCorners = sharp;
    } else {
      if (this.arrowElbowSharpCorners === sharp) {
        return;
      }
      this.arrowElbowSharpCorners = sharp;
    }
    this.notify();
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

  public handleToolSelected = (
    prevToolType: ToolType | "custom",
    nextToolType: ToolType | "custom",
    isSymbolTool: (tool: ToolType | "custom") => boolean,
  ): void => {
    if (
      nextToolType === "dimension_linear" &&
      prevToolType !== "dimension_linear"
    ) {
      this.notifyLinearDimensionToolSelected();
    }
    if (isSymbolTool(nextToolType) && !isSymbolTool(prevToolType)) {
      this.showSymbolRotateHintIfUnseen();
    }
    if (
      nextToolType !== "selection" &&
      nextToolType !== "hand" &&
      !isSymbolTool(nextToolType)
    ) {
      this.lastSingleSymbolPlacement = null;
    }
  };
}
