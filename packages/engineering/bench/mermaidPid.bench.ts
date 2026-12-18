import { bench, describe } from "vitest";

import { getPidSymbolById } from "../src/pidSymbols";
import {
  getMermaidFlowDirection,
  getPidSymbolRotationForDirection,
  isPidMermaidDiagram,
  resolvePidMermaidNode,
} from "../src/mermaidPid";

const CHECK_VALVE = getPidSymbolById("check_valve")!;
const PUMP = getPidSymbolById("pump")!;
const SOLENOID_VALVE = getPidSymbolById("solenoid_valve")!;

const SAMPLE_DIAGRAM = [
  "%% pid",
  "flowchart LR",
  "  TK-01[TK-01: Feed Tank] --> F-01[F-01: Inlet Strainer]",
  "  F-01 --> P-01[P-01: Feed Pump]",
  "  P-01 --> CV-01[CV-01: Check Valve]",
  "  CV-01 --> PT-01[PT-01: Discharge Pressure]",
  "  PT-01 --> FT-01[FT-01: Flow Meter]",
  "  FT-01 --> V-01[V-01: Control Valve]",
  "  V-01 --> HX-01[HX-01: Preheater]",
  "  HX-01 --> TT-01[TT-01: Outlet Temp]",
  "  TT-01 --> R-01[R-01: Reactor]",
  "  R-01 --> PRV-01[PRV-01: Relief Valve]",
  "  R-01 --> SV-01[SV-01: Isolation Valve]",
].join("\n");

const NODE_CASES: readonly [string, string][] = [
  ["TK-01", "TK-01: Feed Tank"],
  ["F-01", "F-01: Inlet Strainer"],
  ["P-01", "P-01: Feed Pump"],
  ["CV-01", "CV-01: Check Valve"],
  ["PT-01", "PT-01: Discharge Pressure"],
  ["FT-01", "FT-01: Flow Meter"],
  ["V-01", "V-01: Control Valve"],
  ["HX-01", "HX-01: Preheater"],
  ["PRV-01", "PRV-01: Relief Valve"],
  ["PR-02", "PR-02: Pressure Regulator"],
  ["SV_01", "SV_01: LOX Main"],
  ["UNKNOWN-1", "Process Node"],
];

describe("mermaidPid", () => {
  bench("isPidMermaidDiagram + getMermaidFlowDirection", () => {
    isPidMermaidDiagram(SAMPLE_DIAGRAM);
    getMermaidFlowDirection(SAMPLE_DIAGRAM);
  });

  bench("resolvePidMermaidNode batch (12 nodes)", () => {
    for (const [id, label] of NODE_CASES) {
      resolvePidMermaidNode(id, label);
    }
  });

  bench("getPidSymbolRotationForDirection batch", () => {
    for (const dir of ["LR", "RL", "TD", "BT"] as const) {
      getPidSymbolRotationForDirection(CHECK_VALVE, dir);
      getPidSymbolRotationForDirection(PUMP, dir);
      getPidSymbolRotationForDirection(SOLENOID_VALVE, dir);
    }
  });
});
