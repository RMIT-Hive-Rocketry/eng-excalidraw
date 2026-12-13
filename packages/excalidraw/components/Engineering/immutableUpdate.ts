import { newElementWith, type ElementUpdate } from "@excalidraw/element";
import {
  CaptureUpdateAction,
  type CaptureUpdateActionType,
} from "@excalidraw/history";

import type { Scene } from "@excalidraw/element";
import type { ExcalidrawElement } from "@excalidraw/element/types";

type SyncableApp = {
  scene: Scene;
  syncActionResult: (actionResult: {
    elements?: readonly ExcalidrawElement[] | null;
    captureUpdate: CaptureUpdateActionType;
  }) => void;
};

/**
 * Applies an immutable `newElementWith`-based element transform across the scene
 * and syncs via `app.syncActionResult` so memoized UI and undo/redo stay coherent.
 */
export const updateElementsImmutably = (
  app: SyncableApp,
  updater: (element: ExcalidrawElement) => ExcalidrawElement,
  captureUpdate: CaptureUpdateActionType = CaptureUpdateAction.IMMEDIATELY,
  scene: Scene = app.scene,
): readonly ExcalidrawElement[] => {
  const nextElements = scene.getElementsIncludingDeleted().map(updater);
  app.syncActionResult({
    elements: nextElements,
    captureUpdate,
  });
  return nextElements;
};

/**
 * Immutably updates a single element by ID via `newElementWith` and syncs the scene.
 */
export const updateElementByIdImmutably = <
  TElement extends ExcalidrawElement = ExcalidrawElement,
>(
  app: SyncableApp,
  elementId: string,
  updates: ElementUpdate<TElement>,
  captureUpdate: CaptureUpdateActionType = CaptureUpdateAction.IMMEDIATELY,
  scene: Scene = app.scene,
): ExcalidrawElement | null => {
  let updated: ExcalidrawElement | null = null;
  updateElementsImmutably(
    app,
    (el) => {
      if (el.id !== elementId) {
        return el;
      }
      updated = newElementWith(el as TElement, updates);
      return updated;
    },
    captureUpdate,
    scene,
  );
  return updated;
};
