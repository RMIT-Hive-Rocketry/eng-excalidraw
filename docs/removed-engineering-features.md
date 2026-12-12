# Removed Engineering Features (Restoration Reference)

The following engineering annotation features were removed on `master` after commit `938ab734` (`2026-12-12`). All implementations are preserved in git history at commit **`938ab734`** (originally introduced in `66987287` and `468ae02b`) so they can be restored cleanly if needed.

---

## 1. Revision Cloud (`revision_cloud`)

- **Original commit**: `468ae02b` (last present at `938ab734`)
- **What it did**: Allowed dragging a rectangular bounding box that rendered as a scalloped revision cloud arc path in canvas, SVG export, and shape cache.
- **Files / Symbols that implemented it**:
  - `packages/engineering/src/geometry.ts`: `buildRevisionCloudPath(width, height, arcRadius)` and `RevisionCloudSegment`
  - `packages/engineering/src/types.ts`: `"revision_cloud"` in `EngineeringElementKind` & `EngineeringElementData` (`arcRadius`)
  - `packages/engineering/tests/geometry.test.ts`: `buildRevisionCloudPath` unit test
  - `packages/element/src/types.ts`: `"revision_cloud"` in `ToolType`
  - `packages/element/src/comparisons.ts`: `"revision_cloud"` in shape/tool comparison predicates
  - `packages/element/src/shape.ts`: `rectEng?.kind === "revision_cloud"` branch generating the scalloped path shape
  - `packages/element/src/renderElement.ts`: `eng?.kind === "revision_cloud"` handling
  - `packages/excalidraw/data/restore.ts`: `revision_cloud: true` in `ALLOWED_TOOL_TYPES`
  - `packages/excalidraw/components/App.engineering.ts`: `"revision_cloud"` in `EngineeringToolType`, `ENGINEERING_TOOL_SET`, `dragState`, `handlePointerUp`, and `getLiveOverlay`
  - `packages/excalidraw/components/Engineering/EngineeringToolsDropdown.tsx`: dropdown entry
  - `packages/excalidraw/components/icons.tsx`: `RevisionCloudIcon`
  - `packages/excalidraw/locales/en.json`: `toolBar.revision_cloud`

---

## 2. Engineering Stamp (`stamp`)

- **Original commit**: `468ae02b` (last present at `938ab734`)
- **What it did**: Placed single-click double-bordered stamp rectangles with presets (`REDLINE`, `HOLD`, `FOR REVIEW`, `APPROVED`, `CONFIDENTIAL`).
- **Files / Symbols that implemented it**:
  - `packages/engineering/src/stamps.ts`: `ENGINEERING_STAMP_PRESETS`, `EngineeringStampPreset`, `getStampPresetById`
  - `packages/engineering/src/index.ts`: `export * from "./stamps"`
  - `packages/engineering/src/types.ts`: `"stamp"` in `EngineeringElementKind` & `EngineeringElementData` (`preset`, `subtitle`, `showDoubleBorder`)
  - `packages/element/src/types.ts`: `"stamp"` in `ToolType`
  - `packages/element/src/comparisons.ts`: `"stamp"` in tool predicates
  - `packages/element/src/shape.ts`: `rectEng?.kind === "stamp" && rectEng.showDoubleBorder` inset inner border rect
  - `packages/excalidraw/appState.ts` & `packages/excalidraw/types.ts`: `engineeringStampPreset` (`"REDLINE"` default)
  - `packages/excalidraw/data/restore.ts`: `stamp: true` in `ALLOWED_TOOL_TYPES` and `engineeringStampPreset` restoration
  - `packages/excalidraw/components/App.engineering.ts`: `"stamp"` tool click-placement creating bound `rectangle` + `text`
  - `packages/excalidraw/components/Engineering/EngineeringSidebar.tsx`: preset buttons under Balloons & Stamps
  - `packages/excalidraw/components/Engineering/EngineeringToolsDropdown.tsx`: dropdown entry
  - `packages/excalidraw/components/icons.tsx`: `StampIcon`
  - `packages/excalidraw/locales/en.json`: `toolBar.stamp`

---

## 3. Engineering Discipline Layers (`engineeringLayers` / `activeEngineeringLayerId`)

- **Original commit**: `66987287` (last present at `938ab734`)
- **What it did**: Provided multi-layer discipline management (`DEFAULT`, `BASE_MEDIA`, `REDLINE`, custom layers) with visibility toggle, lock toggle, base-media dimming (`DIM`), per-layer opacity, element assignment/auto-tagging, export filtering, and a status bar layer indicator chip.
- **Files / Symbols that implemented it**:
  - `packages/engineering/src/layers.ts`: `DEFAULT_LAYER_ID`, `BASE_MEDIA_LAYER_ID`, `DEFAULT_ENGINEERING_LAYERS`, `sanitizeEngineeringLayers`, `getLayerMap`, `getElementLayerId`, `isElementVisibleInLayers`, `isElementLockedByLayer`, `isEffectivelyLocked`, `getElementEffectiveOpacity`, `isElementDimmed`, `getLayersRenderSignature`
  - `packages/engineering/src/types.ts`: `EngineeringLayer`, `engineeringLayerId` on `EngineeringCustomData`
  - `packages/engineering/src/index.ts`: `export * from "./layers"`
  - `packages/engineering/tests/layers.test.ts` & `packages/excalidraw/tests/engineeringLayers.test.tsx`
  - `packages/excalidraw/appState.ts` & `packages/excalidraw/types.ts`: `engineeringLayers`, `activeEngineeringLayerId`
  - `packages/excalidraw/data/restore.ts`: `engineeringLayers` & `activeEngineeringLayerId` restoration
  - `packages/excalidraw/actions/actionEngineering.tsx` & `packages/excalidraw/actions/index.ts`: `actionAssignEngineeringLayer`, `actionDeleteEngineeringLayer`
  - `packages/excalidraw/actions/actionDeleteSelected.tsx` & `packages/excalidraw/actions/actionSelectAll.ts`: layer lock/visibility guards
  - `packages/excalidraw/components/Engineering/EngineeringSidebar.tsx` & `EngineeringStatusBar.tsx`: Layer list UI, DIM/eye/lock/opacity controls, status chip
  - `packages/excalidraw/components/App.tsx`: auto-tagging in `insertNewElements`, visibility/lock checks on selection & hit-testing, passing `engineeringLayers` into scene renderers
  - `packages/excalidraw/components/canvases/StaticCanvas.tsx`, `packages/excalidraw/scene/Renderer.ts`, `packages/excalidraw/scene/types.ts`, `packages/excalidraw/scene/export.ts`, `packages/excalidraw/renderer/staticSvgScene.ts`: layer visibility & render signature plumbing
  - `packages/element/src/renderElement.ts` & `packages/element/src/types.ts`: layer dimming & opacity resolution, `engineeringLayers` on render config types

---

## Restoring from Git

```bash
# View or restore any removed file from commit 938ab734:
git show 938ab734:packages/engineering/src/stamps.ts
git show 938ab734:packages/engineering/src/layers.ts
git show 938ab734:packages/excalidraw/tests/engineeringLayers.test.tsx

# Inspect the full diff of the removal commit:
git show HEAD --stat
```
