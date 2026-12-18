import { describe, expect, it, vi } from "vitest";

import {
  getBoundTextElement,
  isArrowElement,
  isTextElement,
} from "@excalidraw/element";
import {
  PID_SYMBOLS,
  PID_SYMBOL_DESIGNATORS,
  getMermaidFlowDirection,
  getPidSymbolById,
  getPidSymbolRotationForDirection,
  isPidMermaidDiagram,
  resolvePidMermaidNode,
  type PidSymbolId,
} from "@excalidraw/engineering";

import { convertPidMermaidElements } from "../components/Engineering/mermaidPid";
import { convertMermaidToExcalidraw } from "../components/TTDDialog/common";

type ConvertMermaidArgs = Parameters<typeof convertMermaidToExcalidraw>[0];
type ParseMermaidToExcalidraw = Awaited<
  ConvertMermaidArgs["mermaidToExcalidrawLib"]["api"]
>["parseMermaidToExcalidraw"];

const createRectVertex = ({
  id,
  label,
  x,
  y,
  width = 100,
  height = 50,
}: {
  id: string;
  label: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
}) => ({
  id,
  type: "rectangle" as const,
  x,
  y,
  width,
  height,
  label: {
    text: label,
    fontSize: 16,
  },
});

const PID_SYMBOL_IDS = Object.keys(PID_SYMBOL_DESIGNATORS) as PidSymbolId[];

describe("Mermaid P&ID parsing & translation", () => {
  describe("isPidMermaidDiagram and getMermaidFlowDirection", () => {
    it("detects opt-in %% pid / %% eng:pid directives only on flowcharts", () => {
      expect(
        isPidMermaidDiagram("%% pid\nflowchart LR\n  TK-01 --> SV-01"),
      ).toBe(true);
      expect(
        isPidMermaidDiagram("flowchart TD\n  %% eng:pid\n  TK-01 --> SV-01"),
      ).toBe(true);
      expect(
        isPidMermaidDiagram(
          "---\ntitle: Propellant Feed\n---\n%% eng-pid\ngraph RL\n  A --> B",
        ),
      ).toBe(true);

      // Plain flowcharts and other Mermaid diagram types must not opt in
      expect(isPidMermaidDiagram("flowchart LR\n  P-1 --> F-1")).toBe(false);
      expect(
        isPidMermaidDiagram("%% pid\nsequenceDiagram\n  A->>B: ping"),
      ).toBe(false);
    });

    it("extracts flowchart direction with TB normalized to TD", () => {
      expect(getMermaidFlowDirection("%% pid\nflowchart LR\nA-->B")).toBe("LR");
      expect(getMermaidFlowDirection("%% pid\nflowchart RL\nA-->B")).toBe("RL");
      expect(getMermaidFlowDirection("%% pid\nflowchart TB\nA-->B")).toBe("TD");
      expect(getMermaidFlowDirection("%% pid\nflowchart BT\nA-->B")).toBe("BT");
      expect(getMermaidFlowDirection("%% pid\ngraph\nA-->B")).toBe("TD");
    });
  });

  describe("resolvePidMermaidNode", () => {
    it("declares an ISO designator prefix for every P&ID symbol", () => {
      expect(PID_SYMBOL_IDS).toHaveLength(PID_SYMBOLS.length);
    });

    it.each(PID_SYMBOL_IDS)(
      "resolves %s from its ISO designator prefix",
      (symbolId) => {
        const prefix = PID_SYMBOL_DESIGNATORS[symbolId];
        const nodeId = `${prefix}-01`;
        expect(resolvePidMermaidNode(nodeId, nodeId)).toEqual({
          symbolId,
          designator: `${prefix}-01`,
        });
      },
    );

    // Ambiguous prefixes pick longest match (`PRV` vs `PR` vs `P`, `PT` vs `P`, `FT` vs `F`)
    it.each([
      ["PRV-02", "relief_valve"],
      ["PR-02", "pressure_regulator"],
      ["P-02", "pump"],
      ["PT-02", "pressure_sensor"],
      ["FT-02", "flow_meter"],
      ["F-02", "filter"],
    ])("resolves ambiguous prefix %s to %s by longest match", (nodeId, id) => {
      expect(resolvePidMermaidNode(nodeId)?.symbolId).toBe(id);
    });

    it("supports underscored IDs, subtitles, explicit symbol IDs, bubble split tags, and generic node IDs", () => {
      expect(resolvePidMermaidNode("SV_01", "SV_01: LOX Main")).toEqual({
        symbolId: "solenoid_valve",
        designator: "SV-01",
        description: "LOX Main",
      });

      expect(resolvePidMermaidNode("TK-01", "LOX Tank")).toEqual({
        symbolId: "tank",
        designator: "TK-01",
        description: "LOX Tank",
      });

      expect(resolvePidMermaidNode("v1", "solenoid_valve: LOX Main")).toEqual({
        symbolId: "solenoid_valve",
        designator: "LOX Main",
      });

      expect(resolvePidMermaidNode("flt1", "pid:filter: 10 micron")).toEqual({
        symbolId: "filter",
        designator: "10 micron",
      });
      expect(resolvePidMermaidNode("f1", "pid:filter: 10 micron")).toEqual({
        symbolId: "filter",
        designator: "F-1",
        description: "10 micron",
      });

      // Bubble sensors keep tag inside bubble and extra text below
      expect(
        resolvePidMermaidNode("s1", "pressure_sensor: Chamber PT"),
      ).toEqual({
        symbolId: "pressure_sensor",
        description: "Chamber PT",
      });
      expect(resolvePidMermaidNode("s1", "pressure_sensor: PT-12")).toEqual({
        symbolId: "pressure_sensor",
        designator: "PT-12",
      });
      expect(resolvePidMermaidNode("PT-03", "Tank Pressure")).toEqual({
        symbolId: "pressure_sensor",
        designator: "PT-03",
        description: "Tank Pressure",
      });

      // Generic node ID with hyphenated ISO label
      expect(resolvePidMermaidNode("n1", "CV-04: Check Valve")).toEqual({
        symbolId: "check_valve",
        designator: "CV-04",
        description: "Check Valve",
      });
    });

    it("returns null for non-matching prose words", () => {
      expect(resolvePidMermaidNode("Feed", "Feed Line")).toBeNull();
      expect(resolvePidMermaidNode("Pressurant", "GN2 Pressurant")).toBeNull();
      expect(resolvePidMermaidNode("Engine", "Combustion Chamber")).toBeNull();
    });
  });

  describe("getPidSymbolRotationForDirection", () => {
    it("rotates horizontal inline valves/equipment while keeping tanks, pumps, and sensors upright", () => {
      const checkValve = getPidSymbolById("check_valve")!;
      const solenoid = getPidSymbolById("solenoid_valve")!;
      const tank = getPidSymbolById("tank")!;
      const pump = getPidSymbolById("pump")!;
      const sensor = getPidSymbolById("pressure_sensor")!;

      expect(getPidSymbolRotationForDirection(checkValve, "LR")).toBe(0);
      expect(getPidSymbolRotationForDirection(checkValve, "RL")).toBe(Math.PI);
      expect(getPidSymbolRotationForDirection(checkValve, "TD")).toBe(
        Math.PI / 2,
      );
      expect(getPidSymbolRotationForDirection(checkValve, "BT")).toBe(
        -Math.PI / 2,
      );

      // Non-polarized inline valves stay right-side-up on RL / BT
      expect(getPidSymbolRotationForDirection(solenoid, "RL")).toBe(0);
      expect(getPidSymbolRotationForDirection(solenoid, "BT")).toBe(
        Math.PI / 2,
      );

      expect(getPidSymbolRotationForDirection(tank, "LR")).toBe(0);
      expect(getPidSymbolRotationForDirection(pump, "TD")).toBe(0);
      expect(getPidSymbolRotationForDirection(sensor, "LR")).toBe(0);
    });
  });

  describe("convertPidMermaidElements", () => {
    // Titled subgraph + P&ID tank/solenoid/sensor + an unmatched chamber box,
    // wired by a labelled pipe, a pipe to the unmatched box, and two parallel
    // signal lines sharing an edge ID.
    const convertFeedSystem = () => {
      const skeletons: any[] = [
        // Titled subgraph container + title band must remain intact
        {
          id: "sub_feed",
          type: "rectangle",
          x: 0,
          y: 0,
          width: 720,
          height: 260,
          strokeColor: "#1e1e1e",
        },
        {
          id: "sub_feed__title",
          type: "text",
          x: 20,
          y: 10,
          text: "Feed System",
          fontSize: 16,
        },
        // P&ID tank + solenoid + sensor (doublecircle) + unmatched chamber box
        createRectVertex({
          id: "TK-01",
          label: "LOX Tank",
          x: 40,
          y: 80,
        }),
        createRectVertex({
          id: "SV-01",
          label: "SV-01: Main LOX",
          x: 240,
          y: 90,
        }),
        {
          id: "PT-01",
          type: "ellipse",
          groupIds: ["doublecircle_PT-01}"],
          x: 60,
          y: 200,
          width: 60,
          height: 60,
        },
        {
          type: "ellipse",
          groupIds: ["doublecircle_PT-01}"],
          x: 65,
          y: 205,
          width: 50,
          height: 50,
          label: { text: "Tank Pressure", fontSize: 14 },
        },
        createRectVertex({
          id: "Chamber",
          label: "Combustion Chamber",
          x: 480,
          y: 85,
          width: 140,
          height: 55,
        }),
        // Edges: TK-01 -->|LOX| SV-01, SV-01 --> Chamber, and parallel dashed signal TK-01 -.-> PT-01
        {
          id: "TK-01_SV-01",
          type: "arrow",
          x: 140,
          y: 105,
          points: [
            [0, 0],
            [50, 0],
            [50, 10],
            [100, 10],
          ],
          elbowed: true,
          fixedSegments: [{ index: 1, start: [0, 0], end: [50, 0] }],
          roundness: { type: 2 },
          label: { text: "LOX", fontSize: 14 },
          start: { id: "TK-01" },
          end: { id: "SV-01" },
        },
        {
          id: "SV-01_Chamber",
          type: "arrow",
          x: 340,
          y: 115,
          points: [
            [0, 0],
            [140, 0],
          ],
          start: { id: "SV-01" },
          end: { id: "Chamber" },
        },
        // Duplicate arrow ID to verify per-edge tracking doesn't collide
        {
          id: "TK-01_PT-01",
          type: "arrow",
          x: 90,
          y: 130,
          points: [
            [0, 0],
            [0, 70],
          ],
          strokeStyle: "dashed",
          start: { id: "TK-01" },
          end: { id: "PT-01" },
        },
        {
          id: "TK-01_PT-01",
          type: "arrow",
          x: 100,
          y: 130,
          points: [
            [0, 0],
            [0, 70],
          ],
          start: { id: "TK-01" },
          end: { id: "PT-01" },
        },
      ];

      return convertPidMermaidElements(
        skeletons,
        "%% pid\nflowchart LR\nTK-01 -->|LOX| SV-01\nSV-01 --> Chamber",
      );
    };

    it("keeps non-P&ID nodes and subgraphs", () => {
      const elements = convertFeedSystem();

      // Subgraph container + __title preserved
      expect(
        elements.some((el) => isTextElement(el) && el.text === "Feed System"),
      ).toBe(true);
      // Unmatched Combustion Chamber box preserved (check originalText in case container wraps lines)
      expect(
        elements.some(
          (el) =>
            isTextElement(el) &&
            (el.originalText ?? el.text) === "Combustion Chamber",
        ),
      ).toBe(true);
    });

    it("translates symbols and their designator labels", () => {
      const elements = convertFeedSystem();

      // ISO 10628 tank designator, valve designator + subtitle, and split bubble tag + subtitle present
      const textValues = elements
        .filter((el) => isTextElement(el))
        .map((el) => el.text);
      expect(textValues).toContain("TK-01");
      expect(textValues).toContain("LOX Tank");
      expect(textValues).toContain("SV-01");
      expect(textValues).toContain("Main LOX");
      expect(textValues).toContain("PT");
      expect(textValues).toContain("01");
      expect(textValues).toContain("Tank Pressure");

      // tank (2) + solenoid (3) + PT (1) = 6 ports
      expect(
        elements.filter(
          (el) => el.customData?.engineering?.kind === "symbol_port",
        ),
      ).toHaveLength(6);
    });

    it("binds wires to ports and strips internal metadata", () => {
      const elements = convertFeedSystem();

      const portIds = new Set(
        elements
          .filter((el) => el.customData?.engineering?.kind === "symbol_port")
          .map((el) => el.id),
      );

      const arrows = elements.filter((el) => isArrowElement(el));
      expect(arrows.length).toBeGreaterThanOrEqual(4);
      const wireArrows = arrows.filter(
        (a) => a.customData?.engineering?.kind === "wire",
      );
      expect(wireArrows).toHaveLength(4);

      expect(
        wireArrows.map((wire) => wire.customData?.__mermaidPidEdgeKey),
      ).toEqual([undefined, undefined, undefined, undefined]);

      // First wire (TK-01 -> SV-01) bound on both sides to symbol_ports & keeps LOX label
      const loxWire = wireArrows.find((w) => {
        const label = getBoundTextElement(
          w,
          new Map(elements.map((el) => [el.id, el])),
        );
        return label?.text === "LOX";
      });
      expect(loxWire).toBeDefined();
      expect(loxWire!.startBinding?.mode).toBe("inside");
      expect(loxWire!.endBinding?.mode).toBe("inside");
      expect(portIds.has(loxWire!.startBinding!.elementId)).toBe(true);
      expect(portIds.has(loxWire!.endBinding!.elementId)).toBe(true);

      // SV-01 -> Chamber starts on a symbol_port and ends on the Chamber box
      const chamberWire = wireArrows.find(
        (w) =>
          w.startBinding &&
          portIds.has(w.startBinding.elementId) &&
          w.endBinding &&
          !portIds.has(w.endBinding.elementId),
      );
      expect(chamberWire).toBeDefined();
    });

    it("rotates inline valves vertically in TD flowcharts", () => {
      const skeletons: any[] = [
        createRectVertex({
          id: "CV-01",
          label: "CV-01",
          x: 100,
          y: 100,
        }),
        createRectVertex({
          id: "TK-01",
          label: "TK-01",
          x: 100,
          y: 260,
        }),
        {
          id: "CV-01_TK-01",
          type: "arrow",
          x: 150,
          y: 150,
          points: [
            [0, 0],
            [0, 110],
          ],
          start: { id: "CV-01" },
          end: { id: "TK-01" },
        },
      ];

      const elements = convertPidMermaidElements(
        skeletons,
        "%% pid\nflowchart TD\nCV-01 --> TK-01",
      );
      const wire = elements.find(
        (el) =>
          isArrowElement(el) && el.customData?.engineering?.kind === "wire",
      );
      expect(wire).toBeDefined();
      expect(isArrowElement(wire)).toBe(true);

      if (isArrowElement(wire)) {
        // CV-01 rotated 90deg -> ports lie vertically stacked at same X (~150)
        const ports = elements.filter(
          (el) => el.customData?.engineering?.kind === "symbol_port",
        );
        const cvPorts = ports.slice(0, 2);
        expect(cvPorts).toHaveLength(2);
        expect(Math.abs(cvPorts[0].x - cvPorts[1].x)).toBeLessThan(1);
        expect(Math.abs(cvPorts[1].y - cvPorts[0].y)).toBeGreaterThan(80);
      }
    });
  });

  describe("convertMermaidToExcalidraw integration", () => {
    const runConvert = async (
      mermaidDefinition: string,
      returnedSkeletons: any[],
    ) => {
      const parent = document.createElement("div");
      const canvas = document.createElement("div");
      parent.appendChild(canvas);
      const parseMermaidToExcalidraw = vi
        .fn<ParseMermaidToExcalidraw>()
        .mockResolvedValueOnce({
          elements: returnedSkeletons,
          files: {},
        });
      const data: ConvertMermaidArgs["data"] = {
        current: { elements: [], files: null },
      };

      const result = await convertMermaidToExcalidraw({
        canvasRef: { current: canvas },
        mermaidToExcalidrawLib: {
          status: "loaded",
          api: Promise.resolve({ parseMermaidToExcalidraw }),
        },
        mermaidDefinition,
        setError: vi.fn(),
        data,
        theme: "light",
      });

      return { result, data };
    };

    it("translates %% pid diagrams via convertMermaidToExcalidraw while leaving standard flowcharts untouched", async () => {
      const skeletons = [
        createRectVertex({ id: "SV-01", label: "LOX Main", x: 0, y: 0 }),
        createRectVertex({ id: "F-01", label: "Filter", x: 200, y: 0 }),
        {
          id: "SV-01_F-01",
          type: "arrow",
          x: 100,
          y: 25,
          points: [
            [0, 0],
            [100, 0],
          ],
          start: { id: "SV-01" },
          end: { id: "F-01" },
        },
      ];

      const pidRun = await runConvert(
        "%% pid\nflowchart LR\nSV-01 --> F-01",
        skeletons,
      );
      expect(pidRun.result.success).toBe(true);
      expect(
        pidRun.data.current.elements.some(
          (el) => el.customData?.engineering?.kind === "symbol_port",
        ),
      ).toBe(true);
      expect(
        pidRun.data.current.elements.some(
          (el) => el.customData?.engineering?.kind === "wire",
        ),
      ).toBe(true);

      const plainRun = await runConvert(
        "flowchart LR\nSV-01 --> F-01",
        skeletons,
      );
      expect(plainRun.result.success).toBe(true);
      expect(
        plainRun.data.current.elements.some(
          (el) => el.customData?.engineering?.kind === "symbol_port",
        ),
      ).toBe(false);
    });
  });
});
