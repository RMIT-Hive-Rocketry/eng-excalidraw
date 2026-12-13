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

![eng-excalidraw superset overview highlighting added engineering tools, pinned symbols, sidebar, status bar, and on-canvas elements over dimmed stock Excalidraw](docs/images/superset-overview.png)

## What's Added

- **Drafting mode & grids** — One-click `Clean CAD` vs `Sketchy` toggle, `Blank` / `Cartesian` / `Isometric` / `Polar` grids, and a bottom scale & mode status bar.
- **Scale & dimensioning** — Calibrated canvas scale (`px`, `mm`, `cm`, `m`, `in`, `mil`, `ft`), optional on-canvas scale bar, linear (with double-click length editing once calibrated), angular (10° Shift snapping), and radial/diameter dimensions.
- **Annotations & math** — Auto-prompted leader callouts, persistent auto-incrementing numbered balloons (live-tracked across edits and deletions), pure-SVG LaTeX equations, and an inline engineering symbol picker.
- **Schematic symbol libraries** — Click-to-place and Falstad-style drag-to-extend leads for **Electrical symbols** (ANSI & IEC standards), **P&ID symbols** (valves, regulators, PRV, burst disc, filter, pump, tank, heat exchanger, PT/TT/FT/LC/TC sensors), and **Aerospace CG / CP markers** with transparent arrow snap ports and pinnable palettes.
- **Mermaid P&ID & URL import** — Add `%% pid` to a Mermaid flowchart to generate native P&ID symbols, snap ports, ISO 10628 labels, and piped wires, or open diagrams directly via `#mermaid=` / `#mermaidUrl=` URL hashes.

![Engineering workspace with Clean CAD mode, grid, calibrated dimensions, callouts, balloons, LaTeX, and drafting sidebar](docs/images/engineering-workspace.png)

![Engineering tools dropdown and P&ID symbols submenu](docs/images/tools-menu.png)

![P&ID and electrical schematic symbols](docs/images/symbols-showcase.png)

## Mermaid P&ID & URL Import

Add a `%% pid` (or `%% eng:pid`) comment anywhere in a Mermaid `flowchart LR` / `flowchart TD` diagram to translate matched nodes into grouped P&ID symbols, snap ports, ISO 10628 labels, and piped wires:

- **ISO designator shorthand**: Prefix node IDs or labels with `<PREFIX>-<NUM>` (`MV`, `NV`, `BV`, `SV`, `CV`, `PR`, `PRV`, `BD`, `F`, `P`, `TK`, `PT`, `TT`, `FT`, `TC`, `LC`, `LT`, `IMU`, `HX`) — e.g., `TK-01[LOX Tank]`, `SV-01[Main LOX]`, `PT-01`.
- **Explicit symbol ID**: Reference any canonical P&ID symbol ID with `node[solenoid_valve: Main LOX]` or `node[pid:filter: 10 micron]`.
- **Flow orientation & mixed graphs**: Inline valves and equipment rotate automatically to match `LR`, `RL`, `TD`, or `BT` flow direction; unmatched nodes, subgraphs, and dashed signal lines remain standard Excalidraw shapes and wires.

```mermaid
%% pid
flowchart LR
  He[GN2 Supply] --> PR-01[Pressurant Reg]
  PR-01 --> TK-01[LOX Tank]
  TK-01 --- PT-01
  TK-01 -->|LOX| F-01[10 micron]
  F-01 --> SV-01[Main LOX]
  SV-01 --> Chamber[Combustion Chamber]
```

Pre-fill the Mermaid import preview dialog without overwriting your existing canvas via URL hash:

- **Inline Mermaid**: `https://eng-excalidraw.hiverocketry.com/#mermaid=<URL-encoded or base64 Mermaid>` (plain `encodeURIComponent`, `base64:<...>`, or URL-safe base64 up to 50 KB)
- **Remote `.mmd` file**: `https://eng-excalidraw.hiverocketry.com/#mermaidUrl=<URL-encoded https://... .mmd URL>` (requires CORS access from the browser)

See [`https://eng-excalidraw.hiverocketry.com/llms.txt`](https://eng-excalidraw.hiverocketry.com/llms.txt) for the full symbol ID and prefix reference.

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
