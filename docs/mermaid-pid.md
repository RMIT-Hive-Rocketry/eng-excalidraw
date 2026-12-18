# Mermaid P&ID & URL Import

This was designed to me used my LLMs, but you can give it a go if you want. 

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

![Mermaid P&ID import dialog translating %% pid syntax into grouped P&ID symbols and piped wires](images/mermaid-pid.png)

Pre-fill the Mermaid import preview dialog without overwriting your existing canvas via URL hash:

- **Inline Mermaid**: `https://eng-excalidraw.hiverocketry.com/#mermaid=<URL-encoded or base64 Mermaid>` (plain `encodeURIComponent`, `base64:<...>`, or URL-safe base64 up to 50 KB)
- **Remote `.mmd` file**: `https://eng-excalidraw.hiverocketry.com/#mermaidUrl=<URL-encoded https://... .mmd URL>` (requires CORS access from the browser)

See [`https://eng-excalidraw.hiverocketry.com/llms-full.txt`](https://eng-excalidraw.hiverocketry.com/llms-full.txt) for the full symbol ID and prefix reference (or [`llms.txt`](https://eng-excalidraw.hiverocketry.com/llms.txt) for the concise index).
