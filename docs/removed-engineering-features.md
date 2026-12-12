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

---

# Removed Hosted / Backend-Dependent Features (Static-Site Cleanup)

All real-time collaboration, cloud backend storage, Excalidraw+ SaaS integrations, hosted AI endpoints, and upstream telemetry were removed on `master` after commit **`96e6bae7`** (`2026-12-12`) so `eng-excalidraw` can be deployed as a pure static site. Every removed file and symbol is preserved in git history at **`96e6bae7`**.

## 1. Live Collaboration (`collab` / `share`)

- **Last commit present**: `96e6bae7`
- **What it did**: Connected to an upstream Socket.IO collaboration server (`VITE_APP_WS_SERVER_URL`) and Firebase Realtime Database / Storage for multi-user real-time editing, cursor broadcasting, user following, and room sharing links.
- **Removed files / wiring**:
  - `excalidraw-app/collab/` (`Collab.tsx`, `CollabError.tsx`, `CollabError.scss`, `Portal.tsx`, `joinAnswers.ts`, `reconnectPacing.ts`)
  - `excalidraw-app/share/` (`ShareDialog.tsx`, `ShareDialog.scss`, `QRCode.tsx`, `qrcode.chunk.ts`)
  - `excalidraw-app/debugCollaborators.ts`
  - `excalidraw-app/tests/collab*.test.tsx`, `joinAnswers.test.ts`, `reconnectPacing.test.ts`
  - Top-right `LiveCollaborationTrigger`, `CollabError`, main menu/welcome screen/command palette collaboration triggers, offline collaboration alert, and `?id=` / `#room=` startup handling in `excalidraw-app/App.tsx`, `AppMainMenu.tsx`, and `AppWelcomeScreen.tsx`

## 2. Cloud Shareable Links & Backend Scene Storage

- **Last commit present**: `96e6bae7`
- **What it did**: Uploaded encrypted scenes & binary files to Firebase / Excalidraw JSON backend (`VITE_APP_BACKEND_V2_POST_URL`, `VITE_APP_BACKEND_V2_GET_URL`) to generate read-only `#json=...` shareable links.
- **Removed files / wiring**:
  - `excalidraw-app/data/index.ts`, `excalidraw-app/data/firebase.ts`, `excalidraw-app/data/firebaseSDK.ts`, `excalidraw-app/data/syncable.ts`
  - `excalidraw-app/tests/firebase.test.ts`
  - `onExportToBackend`, `ShareableLinkDialog`, `#json=` import handling, and `encodeFilesForUpload` in `excalidraw-app/App.tsx` and `excalidraw-app/data/FileManager.ts`

## 3. Excalidraw+ Export, Auth, Promos & Redirects

- **Last commit present**: `96e6bae7`
- **What it did**: Migrated scenes/files to `plus.excalidraw.com` / `app.excalidraw.com`, promoted Excalidraw+ Comments & Presentation tabs, displayed `EncryptedIcon`, and auto-redirected cookied users.
- **Removed files / wiring**:
  - `excalidraw-app/components/ExportToExcalidrawPlus.tsx`, `excalidraw-app/ExcalidrawPlusIframeExport.tsx`, `excalidraw-app/components/ExcalidrawPlusPromoBanner.tsx`, `excalidraw-app/components/AppSidebar.tsx`, `excalidraw-app/components/AppSidebar.scss`, `excalidraw-app/components/EncryptedIcon.tsx`
  - Promo & collab assets: `public/sidebar-comments-promo-*.jpg`, `public/sidebar-presentation-promo-*.jpg`, `public/screenshots/collaboration.png`
  - `AppMainMenu` `Excalidraw+` / `Socials` / `Sign up` links, `AppWelcomeScreen` `Sign up` / signed-in Excalidraw+ heading, `OverwriteConfirmDialog` Excalidraw+ action, `CommandPalette` Excalidraw+ items, `/excalidraw-plus-export` route in `app_routes.ts` & `vercel.json`, `excplus-autoredirect` script in `excalidraw-app/index.html`, and `Excalidraw+` nav links in `public/404.html`

## 4. Hosted AI Endpoints (Text-to-Diagram & Diagram-to-Code)

- **Last commit present**: `96e6bae7`
- **What it did**: Streamed prompts and frame snapshots to `VITE_APP_AI_BACKEND`.
- **Removed / disabled**:
  - `excalidraw-app/components/AI.tsx` (`AIComponents`) and `excalidraw-app/data/TTDStorage.ts`
  - `<Excalidraw aiEnabled={false} />` in `excalidraw-app/App.tsx` (hides AI toolbar/menu/palette entries while keeping client-side Mermaid-to-Excalidraw enabled)

## 5. Upstream Sentry & SimpleAnalytics

- **Last commit present**: `96e6bae7`
- **Removed files / wiring**: `excalidraw-app/sentry.ts`, `excalidraw-app/bug-issue-template.js`, Sentry reporting and upstream GitHub issue button in `excalidraw-app/components/TopErrorBoundary.tsx`, and SimpleAnalytics snippets in `excalidraw-app/index.html` and `public/404.html`.

---

## Remaining 100% Client-Side Capabilities (Static Hosting)

- **Local file save & open**: `.excalidraw` JSON export (**Save to disk**) and import (**Open** / drag-and-drop / `#url=...` static URL fetch)
- **Local image export**: **PNG**, **SVG**, and **Copy to clipboard** rendered in-browser
- **Local persistence**: `localStorage`, IndexedDB file/library storage, multi-tab storage sync, and PWA offline support
- **In-browser tools**: Mermaid-to-Excalidraw, LaTeX math equations, grids, dimensioning, datums, callouts, balloons, tolerances, and electrical symbols

```bash
# Inspect or restore any removed hosted feature from commit 96e6bae7:
git show 96e6bae7:excalidraw-app/App.tsx
git show 96e6bae7:excalidraw-app/collab/Collab.tsx
git show 96e6bae7:excalidraw-app/share/ShareDialog.tsx
```
