<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/images/logo-light.svg" />
    <img alt="eng-excalidraw" src="docs/images/logo-light.svg" width="460" />
  </picture>
</h1>

[![Made with Google Antigravity](docs/images/made-with-google-antigravity.svg)](https://antigravity.google)

An [Excalidraw](https://github.com/excalidraw/excalidraw) fork with engineering drafting, dimensioning, LaTeX, and schematic symbol tools — built for RMIT Hive student rocketry and hosted at [eng-excalidraw.hiverocketry.com](https://eng-excalidraw.hiverocketry.com). Runs locally in the browser (no live collaboration, cloud links, or Excalidraw+), and saves standard `.excalidraw` files that open cleanly in regular Excalidraw while restoring full live engineering metadata in another `eng-excalidraw` client.

<!-- prettier-ignore -->
> [!NOTE]
> `eng-excalidraw` is a conceptual diagramming tool — it is **not** a recommended or certified CAD tool and should not be used for manufacturing drawings or safety-critical engineering sign-off.

![eng-excalidraw superset overview highlighting the Engineering tools menu, pinnable symbol palettes, drafting sidebar, bottom status bar with live coordinates, and on-canvas dimensions, schematics, and LaTeX over dimmed stock Excalidraw](docs/images/superset-overview.png)

## What's Added

- **Drafting mode, grids & status bar** — Segmented `Sketchy` / `Clean CAD` toggle (preserving stroke width), `Blank` / `Cartesian` / `Isometric` / `Polar` grids, independent **Grid snapping** override (sidebar checkbox and bottom-bar magnet toggle), **Center** / **Phantom** engineering strokes and architectural tick arrowheads, and a bottom status bar displaying scale, grid/snap, sloppiness, and live `(X, Y)` cursor coordinates.
- **Scale & dimensioning** — Auto-estimated physical screen scale rounded to clean grid multiples (`4 px/mm`, `100 px/in`, Metric/Imperial region-aware when hosted on Cloudflare) plus manual calibration (`px`, `mm`, `cm`, `m`, `in`, `mil`, `ft`) and an optional on-canvas scale bar; **associative linear dimensions** with edge/corner proximity snapping and double-click inline length editing; **angular dimensions** with 3-step placement, `Shift` 10° snapping, double-click exact angle editing (`°`/`rad`), and a **Smaller / Larger** (reflex > 180°) toggle; **radial / diameter dimensions** with offset, tolerance, and label overrides.
- **Wire / Pipe tool (`W` / `Shift+W`)** — Dedicated schematic routing tool defaulting to **sharp 90° elbow corners** (toggleable between Sharp and Rounded for wires/pipes and elbow arrows), port/shape proximity snapping, automatic wire linking when joining symbols port-to-port, and automatic **junction dots** at T-junctions and 3+ branch nodes.
- **Annotations & math** — Auto-prompted bent leader callouts, persistent auto-incrementing numbered balloons (`1, 2, 3` or `A, B, C` with custom prefix, live-tracked across edits/deletions until `Esc`), editable pure-SVG LaTeX equations, and an inline engineering symbol picker (Greek, Math, Electrical, Mech / GD&T).
- **Schematic symbol libraries** — EasyEDA-style port-anchored hover ghost preview (`Shift+R` 90° rotation), Falstad-style drag-to-extend leads, 20 px grid-aligned snap ports, and pinnable palettes with **Grid / categorized List** views — covering **Electrical** (14 ANSI & IEC symbols including NO/NC momentary buttons and N/P-MOSFETs, with automatic `Ω`/`H` suffixes), **P&ID** (19 symbols with toggleable automatic **ISO 10628** designators and split sensor bubbles), and **Aerospace CG / CP markers**.
- **Mermaid P&ID & URL import** — Add `%% pid` to a Mermaid flowchart to generate native grouped P&ID symbols, snap ports, ISO 10628 labels, and piped wires, or open diagrams directly via `#mermaid=` / `#mermaidUrl=` URL hashes — see the [Mermaid P&ID & URL import guide](docs/mermaid-pid.md).

![Engineering workspace with Clean CAD mode, Cartesian grid, grid snapping, calibrated dimensions, callouts, balloons, LaTeX, drafting sidebar, and live status bar](docs/images/engineering-workspace.png)

![Engineering tools dropdown and P&ID symbols submenu with ISO designator, view mode, and pin controls](docs/images/tools-menu.png)

![P&ID symbols with ISO 10628 split sensor bubbles, ANSI and IEC electrical symbols, aerospace CG/CP markers, and sharp 90-degree wire routing with junction dot](docs/images/symbols-showcase.png)

## Superset Architecture & Compatibility

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/superset-architecture-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="docs/images/superset-architecture-light.svg" />
  <img alt="eng-excalidraw superset architecture and .excalidraw compatibility" src="docs/images/superset-architecture-light.svg" />
</picture>

_Editable source: [docs/images/superset-architecture.excalidraw](docs/images/superset-architecture.excalidraw)_

## Local Development

```bash
pnpm install
pnpm start
pnpm build
```

MIT licensed ([LICENSE](LICENSE)) — based on [Excalidraw](https://github.com/excalidraw/excalidraw).
