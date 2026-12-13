import {
  ARROW_TYPE,
  getSizeFromPoints,
  ROUNDNESS,
  viewportCoordsToSceneCoords,
} from "@excalidraw/common";
import {
  bindBindingElementToFixedPoint,
  isArrowElement,
  isBindableElement,
  newArrowElement,
  SYMBOL_PORT_CENTER_FIXED_POINT,
} from "@excalidraw/element";
import {
  applyPidLabelToLayout,
  computeAnchoredSchematicLayout,
  computeClickSchematicLayout,
  computeDraggedSchematicLayout,
  getAerospaceMarkerById,
  getElectricalSymbolById,
  getEngineeringData,
  getPidSymbolById,
  type AerospaceMarkerId,
  type ElectricalStandard,
  type ElectricalSymbolId,
  type PidSymbolId,
  type ResolvedSchematicLayout,
  type SchematicSymbolDefinition,
} from "@excalidraw/engineering";
import { pointFrom, type LocalPoint } from "@excalidraw/math";

import type {
  ExcalidrawArrowElement,
  ExcalidrawBindableElement,
  ExcalidrawElement,
  NonDeleted,
  NonDeletedSceneElementsMap,
} from "@excalidraw/element/types";

import { buildSchematicElementsFromLayout } from "./schematicElements";

import type App from "../App";
import type { ArrowPrefsSnapshot } from "./engineeringPreferences";

const WIRE_ELBOW_AXIS_EPSILON_PX = 1e-3;
const AUTO_CONNECT_PORT_MAX_DISTANCE_PX = 12;
const AUTO_CONNECT_PORT_SCREEN_THRESHOLD_PX = 10;
const AUTO_CONNECT_MIN_ZOOM = 0.25;
const SYMBOL_INSERT_STAGGER_SLOTS = 5;
const SYMBOL_INSERT_STAGGER_STEP_PX = 18;

export interface EngineeringSchematicInserterDeps {
  notify: () => void;
  getElectricalStandard: () => ElectricalStandard;
  getPidLabelsEnabled: () => boolean;
  getNextPidDesignator: (symbolId: PidSymbolId) => string;
  getSymbolPlacementRotation: () => number;
  getWireArrowPrefs: () => ArrowPrefsSnapshot;
  isWireElbowSharpCorners: () => boolean;
}

/**
 * Handles inserting Electrical, P&ID, and Aerospace symbols onto the scene
 * and auto-wiring overlapping `symbol_port` connection points.
 */
export class EngineeringSchematicInserter {
  private symbolInsertCount = 0;

  constructor(
    private app: App,
    private deps: EngineeringSchematicInserterDeps,
  ) {}

  public insertElectricalSymbol = (
    symbolId: ElectricalSymbolId,
    point?: [number, number],
    autoConnectPorts = true,
    anchorMode: "center" | "anchor" = "center",
    selectInserted = true,
  ): void => {
    const symbol = getElectricalSymbolById(
      symbolId,
      this.deps.getElectricalStandard(),
    );
    if (symbol) {
      this.insertSchematicSymbol(
        symbol,
        point,
        undefined,
        autoConnectPorts,
        anchorMode,
        selectInserted,
      );
    }
  };

  public insertDraggedElectricalSymbol = (
    symbolId: ElectricalSymbolId,
    start: [number, number],
    end: [number, number],
    autoConnectPorts = true,
    gridSize?: number | null,
    selectInserted = true,
  ): void => {
    const symbol = getElectricalSymbolById(
      symbolId,
      this.deps.getElectricalStandard(),
    );
    if (symbol) {
      this.insertSchematicLayout(
        computeDraggedSchematicLayout(symbol, start, end, gridSize),
        false,
        symbol.id,
        undefined,
        autoConnectPorts,
        selectInserted,
      );
    }
  };

  public insertPidSymbol = (
    symbolId: PidSymbolId,
    point?: [number, number],
    autoConnectPorts = true,
    anchorMode: "center" | "anchor" = "center",
    selectInserted = true,
  ): void => {
    const symbol = getPidSymbolById(symbolId);
    if (symbol) {
      const labelDesignator = this.deps.getPidLabelsEnabled()
        ? this.deps.getNextPidDesignator(symbolId)
        : undefined;
      this.insertSchematicSymbol(
        symbol,
        point,
        labelDesignator,
        autoConnectPorts,
        anchorMode,
        selectInserted,
      );
    }
  };

  public insertDraggedPidSymbol = (
    symbolId: PidSymbolId,
    start: [number, number],
    end: [number, number],
    autoConnectPorts = true,
    gridSize?: number | null,
    selectInserted = true,
  ): void => {
    const symbol = getPidSymbolById(symbolId);
    if (symbol) {
      const labelDesignator = this.deps.getPidLabelsEnabled()
        ? this.deps.getNextPidDesignator(symbolId)
        : undefined;
      this.insertSchematicLayout(
        computeDraggedSchematicLayout(symbol, start, end, gridSize),
        false,
        symbol.id,
        labelDesignator,
        autoConnectPorts,
        selectInserted,
      );
    }
  };

  public insertAerospaceMarker = (
    markerId: AerospaceMarkerId,
    point?: [number, number],
    anchorMode: "center" | "anchor" = "center",
    selectInserted = true,
  ): void => {
    const marker = getAerospaceMarkerById(markerId);
    if (marker) {
      this.insertSchematicSymbol(
        marker,
        point,
        undefined,
        false,
        anchorMode,
        selectInserted,
      );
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
    } = this.deps.getWireArrowPrefs();
    const elbowed = currentItemArrowType === ARROW_TYPE.elbow;
    const roundness =
      currentItemArrowType === ARROW_TYPE.round
        ? { type: ROUNDNESS.PROPORTIONAL_RADIUS }
        : null;
    const points: LocalPoint[] =
      elbowed &&
      Math.abs(dx) >= WIRE_ELBOW_AXIS_EPSILON_PX &&
      Math.abs(dy) >= WIRE_ELBOW_AXIS_EPSILON_PX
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
          ...(elbowed && this.deps.isWireElbowSharpCorners()
            ? { sharpElbow: true }
            : {}),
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
      SYMBOL_PORT_CENTER_FIXED_POINT,
      this.app.scene,
      "inside",
    );
    bindBindingElementToFixedPoint(
      latestWire,
      latestPortB,
      "end",
      SYMBOL_PORT_CENTER_FIXED_POINT,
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
      AUTO_CONNECT_PORT_MAX_DISTANCE_PX,
      AUTO_CONNECT_PORT_SCREEN_THRESHOLD_PX /
        Math.max(this.app.state.zoom.value, AUTO_CONNECT_MIN_ZOOM),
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
      this.deps.notify();
    }
    return createdCount;
  };

  private insertSchematicSymbol = (
    symbol: SchematicSymbolDefinition,
    point?: [number, number],
    pidLabelDesignator?: string,
    autoConnectPorts = true,
    anchorMode: "center" | "anchor" = "center",
    selectInserted = true,
  ): void => {
    let layout: ResolvedSchematicLayout;
    const rotation = this.deps.getSymbolPlacementRotation();
    if (point) {
      layout =
        anchorMode === "anchor"
          ? computeAnchoredSchematicLayout(symbol, point, rotation)
          : computeClickSchematicLayout(
              symbol,
              point[0] - symbol.width / 2,
              point[1] - symbol.height / 2,
              rotation,
            );
    } else {
      const center = viewportCoordsToSceneCoords(
        {
          clientX: this.app.state.offsetLeft + this.app.state.width / 2,
          clientY: this.app.state.offsetTop + this.app.state.height / 2,
        },
        this.app.state,
      );
      const stagger =
        (this.symbolInsertCount % SYMBOL_INSERT_STAGGER_SLOTS) *
        SYMBOL_INSERT_STAGGER_STEP_PX;
      this.symbolInsertCount += 1;
      layout = computeClickSchematicLayout(
        symbol,
        center.x - symbol.width / 2 + stagger,
        center.y - symbol.height / 2 + stagger,
        rotation,
      );
    }
    this.insertSchematicLayout(
      layout,
      !point,
      symbol.id,
      pidLabelDesignator,
      autoConnectPorts,
      selectInserted,
    );
  };

  private insertSchematicLayout = (
    layout: ResolvedSchematicLayout,
    revertToSelection: boolean,
    symbolId?: string,
    pidLabelDesignator?: string,
    autoConnectPorts = true,
    selectInserted = true,
  ): void => {
    const effectiveLayout = pidLabelDesignator
      ? applyPidLabelToLayout(layout, pidLabelDesignator)
      : layout;
    const {
      elements: created,
      ports: createdPorts,
      groupId,
    } = buildSchematicElementsFromLayout({
      layout: effectiveLayout,
      symbolId,
      strokeColor: this.app.state.currentItemStrokeColor,
      strokeWidth: this.app.getCurrentItemStrokeWidth("line"),
      roughness: this.app.state.currentItemRoughness,
      opacity: this.app.state.currentItemOpacity,
      fillStyle: this.app.state.currentItemFillStyle,
      renderEnvironment: this.app.renderEnvironment,
    });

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
      selectedElementIds: selectInserted ? selectedElementIds : {},
      selectedGroupIds: selectInserted ? { [groupId]: true } : {},
    });
    this.app.store.scheduleCapture();
    this.deps.notify();
  };
}
