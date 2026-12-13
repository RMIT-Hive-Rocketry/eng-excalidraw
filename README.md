# eng-excalidraw

An [Excalidraw](https://github.com/excalidraw/excalidraw) fork with engineering drafting, dimensioning, LaTeX, and schematic symbol tools — built for RMIT Hive student rocketry and hosted as a static, local-first web app at [eng-excalidraw.hiverocketry.com](https://eng-excalidraw.hiverocketry.com) (no live collaboration, cloud links, or Excalidraw+).

![Engineering workspace with Clean CAD mode, grid, calibrated dimensions, callouts, balloons, LaTeX, and drafting sidebar](docs/images/engineering-workspace.png)

## What's Added

- **Drafting mode & grids** — One-click `Clean CAD` vs `Sketchy` toggle, `Blank` / `Cartesian` / `Isometric` / `Polar` grids, and a bottom scale & mode status bar.
- **Scale & dimensioning** — Calibrated canvas scale (`px`, `mm`, `cm`, `m`, `in`, `mil`, `ft`), optional on-canvas scale bar, linear, angular (10° Shift snapping), and radial/diameter dimensions.
- **Annotations & math** — Auto-prompted leader callouts, persistent auto-incrementing numbered balloons, pure-SVG LaTeX equations, and an inline engineering symbol picker.
- **Schematic symbol libraries** — Click-to-place **P&ID symbols** (14 valves, regulators, PRV, burst disc, filter, pump, tank, heat exchanger, PT/TT/FT sensors) and **Electrical symbols** (10 components) under **Engineering tools**, supporting Escape cancel and Tool Lock repeat.

![Engineering tools dropdown and P&ID symbols submenu](docs/images/tools-menu.png)

![P&ID and electrical schematic symbols](docs/images/symbols-showcase.png)

## Local Development

```bash
pnpm install
pnpm start
pnpm build
```

MIT licensed ([LICENSE](LICENSE)) — based on [Excalidraw](https://github.com/excalidraw/excalidraw).
