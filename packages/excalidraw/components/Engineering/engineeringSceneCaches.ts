import { SNAP_ANCHOR_THRESHOLD_PX } from "@excalidraw/element";
import {
  getEngineeringData,
  getNextPidDesignator,
  type PidSymbolId,
} from "@excalidraw/engineering";

import type App from "../App";

export const POINTER_CHANGE_EPSILON_PX = 0.01;
const SYMBOL_PORT_GRID_CELL_SIZE = 64;

const getSymbolPortCellKey = (cx: number, cy: number): string => `${cx},${cy}`;

/**
 * Holds scene-nonce-keyed spatial/designator caches and cursor scene coordinates
 * so schematic drag frames and live cursor readouts avoid redundant scene scans.
 */
export class EngineeringSceneCaches {
  private cursorListeners = new Set<() => void>();
  private cursorScenePos: readonly [number, number] | null = null;
  private symbolPortGridCache: {
    nonce: number;
    ports: readonly [number, number][];
    cells: Map<string, [number, number][]>;
  } | null = null;
  private pidDesignatorCache: {
    nonce: number;
    values: Map<PidSymbolId, string>;
  } | null = null;

  constructor(private app: App) {}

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
      Math.abs(prev[0] - x) <= POINTER_CHANGE_EPSILON_PX &&
      Math.abs(prev[1] - y) <= POINTER_CHANGE_EPSILON_PX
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

    const threshold = SNAP_ANCHOR_THRESHOLD_PX / this.app.state.zoom.value;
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
}
