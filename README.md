<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/images/logo-light.svg" />
    <img alt="eng-excalidraw" src="docs/images/logo-light.svg" width="460" />
  </picture>
</h1>

[![Made with Google Antigravity](docs/images/made-with-google-antigravity.svg)](https://antigravity.google)


An [Excalidraw](https://github.com/excalidraw/excalidraw) fork with engineering drafting, dimensioning, LaTeX, and schematic symbol tools.

>[!IMPORTANT]
> Go to website: [here]([eng-excalidraw.hiverocketry.com](https://eng-excalidraw.hiverocketry.com))

<!-- prettier-ignore -->
> [!NOTE]
> This project is maintained on a best-effort basis. Issues and pull requests are welcome, but there is no SLA or guaranteed response time.
> `eng-excalidraw` is a conceptual diagramming tool — it is **not** a recommended or certified CAD tool and should not be used for manufacturing drawings or safety-critical engineering sign-off.

![eng-excalidraw superset overview highlighting the Engineering tools menu, pinnable symbol palettes, drafting sidebar, bottom status bar with live coordinates, and on-canvas dimensions, schematics, and LaTeX over dimmed stock Excalidraw](docs/images/superset-overview.png)

## What's Added

- **Drafting mode, grids & status bar** 
  - `Blank` / `Cartesian` / `Isometric` / `Polar`
- **Scale & dimensioning** 
  - **associative linear dimensions** with edge/corner proximity snapping and double-click inline length editing;
  - **angular dimensions** with 3-step placement, 
- **Wire / Pipe tool** (Dedicated schematic routing tool)
- **Annotations & math**
  - Auto-prompted bent leader callouts
  - Auto-incrementing numbered balloons
  - Editable pure-SVG LaTeX equations
- **Schematic symbol libraries**
  - **Electrical Symbols** (ANSI & IEC)
  - **P&ID** (Toggleable automatic **ISO 10628** designators)
  - Port-anchored hover ghost preview
  - Falstad-style drag-to-extend leads
- **Mermaid P&ID & URL import** 
  - [Mermaid P&ID & URL import guide](docs/mermaid-pid.md).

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
