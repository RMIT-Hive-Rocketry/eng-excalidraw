import type {
  SchematicSymbolDefinition,
  SchematicSymbolPrimitive,
} from "./types";

export type ElectricalSymbolId =
  | "resistor"
  | "capacitor"
  | "inductor"
  | "diode"
  | "led"
  | "ground"
  | "battery"
  | "ac_source"
  | "switch"
  | "pushbutton_no"
  | "pushbutton_nc"
  | "opamp"
  | "mosfet_n"
  | "mosfet_p";

export type ElectricalStandard = "ansi" | "iec";

export type ElectricalSymbolPrimitive = SchematicSymbolPrimitive;

export type ElectricalSymbolDefinition =
  SchematicSymbolDefinition<ElectricalSymbolId>;

export const ELECTRICAL_SYMBOLS: readonly ElectricalSymbolDefinition[] = [
  {
    id: "resistor",
    label: "Resistor",
    width: 120,
    height: 36,
    ports: [
      [0, 18],
      [120, 18],
    ],
    dragPlacement: {
      mode: "inline",
      startAnchor: [0, 18],
      endAnchor: [120, 18],
      minSpan: 80,
      nonPolarized: true,
    },
    primitives: [
      {
        kind: "line",
        points: [
          [0, 18],
          [24, 18],
          [30, 4],
          [42, 32],
          [54, 4],
          [66, 32],
          [78, 4],
          [90, 32],
          [96, 18],
          [120, 18],
        ],
      },
    ],
  },
  {
    id: "capacitor",
    label: "Capacitor",
    width: 100,
    height: 48,
    ports: [
      [0, 24],
      [100, 24],
    ],
    dragPlacement: {
      mode: "inline",
      startAnchor: [0, 24],
      endAnchor: [100, 24],
      minSpan: 36,
      nonPolarized: true,
    },
    primitives: [
      {
        kind: "line",
        points: [
          [0, 24],
          [42, 24],
        ],
      },
      {
        kind: "line",
        points: [
          [42, 0],
          [42, 48],
        ],
      },
      {
        kind: "line",
        points: [
          [58, 0],
          [58, 48],
        ],
      },
      {
        kind: "line",
        points: [
          [58, 24],
          [100, 24],
        ],
      },
    ],
  },
  {
    id: "inductor",
    label: "Inductor",
    width: 120,
    height: 32,
    ports: [
      [0, 24],
      [120, 24],
    ],
    dragPlacement: {
      mode: "inline",
      startAnchor: [0, 24],
      endAnchor: [120, 24],
      minSpan: 88,
      nonPolarized: true,
    },
    primitives: [
      {
        kind: "line",
        points: [
          [0, 24],
          [20, 24],
          [22, 12],
          [26, 6],
          [32, 6],
          [36, 12],
          [38, 24],
          [40, 12],
          [44, 6],
          [50, 6],
          [54, 12],
          [56, 24],
          [58, 12],
          [62, 6],
          [68, 6],
          [72, 12],
          [74, 24],
          [76, 12],
          [80, 6],
          [86, 6],
          [90, 12],
          [92, 24],
          [120, 24],
        ],
      },
    ],
  },
  {
    id: "diode",
    label: "Diode",
    width: 100,
    height: 44,
    ports: [
      [0, 22],
      [100, 22],
    ],
    dragPlacement: {
      mode: "inline",
      startAnchor: [0, 22],
      endAnchor: [100, 22],
      minSpan: 44,
    },
    primitives: [
      {
        kind: "line",
        points: [
          [0, 22],
          [34, 22],
        ],
      },
      {
        kind: "line",
        points: [
          [34, 4],
          [66, 22],
          [34, 40],
          [34, 4],
        ],
        polygon: true,
      },
      {
        kind: "line",
        points: [
          [66, 4],
          [66, 40],
        ],
      },
      {
        kind: "line",
        points: [
          [66, 22],
          [100, 22],
        ],
      },
    ],
  },
  {
    id: "led",
    label: "LED",
    width: 100,
    height: 60,
    ports: [
      [0, 38],
      [100, 38],
    ],
    dragPlacement: {
      mode: "inline",
      startAnchor: [0, 38],
      endAnchor: [100, 38],
      minSpan: 56,
    },
    primitives: [
      {
        kind: "line",
        points: [
          [0, 38],
          [34, 38],
        ],
      },
      {
        kind: "line",
        points: [
          [34, 20],
          [66, 38],
          [34, 56],
          [34, 20],
        ],
        polygon: true,
      },
      {
        kind: "line",
        points: [
          [66, 20],
          [66, 56],
        ],
      },
      {
        kind: "line",
        points: [
          [66, 38],
          [100, 38],
        ],
      },
      {
        kind: "arrow",
        points: [
          [52, 14],
          [66, 0],
        ],
      },
      {
        kind: "arrow",
        points: [
          [66, 18],
          [80, 4],
        ],
      },
    ],
  },
  {
    id: "ground",
    label: "Ground (GND)",
    width: 56,
    height: 56,
    ports: [[28, 0]],
    dragPlacement: {
      mode: "stem",
      terminalAnchor: [28, 0],
      bodyAnchor: [28, 28],
      keepBodyUpright: false,
    },
    primitives: [
      {
        kind: "line",
        points: [
          [28, 0],
          [28, 28],
        ],
      },
      {
        kind: "line",
        points: [
          [0, 28],
          [56, 28],
        ],
      },
      {
        kind: "line",
        points: [
          [10, 40],
          [46, 40],
        ],
      },
      {
        kind: "line",
        points: [
          [20, 52],
          [36, 52],
        ],
      },
    ],
  },
  {
    id: "battery",
    label: "DC battery",
    width: 100,
    height: 56,
    ports: [
      [0, 28],
      [100, 28],
    ],
    dragPlacement: {
      mode: "inline",
      startAnchor: [0, 28],
      endAnchor: [100, 28],
      minSpan: 84,
    },
    primitives: [
      {
        kind: "line",
        points: [
          [0, 28],
          [34, 28],
        ],
      },
      {
        kind: "line",
        points: [
          [34, 4],
          [34, 52],
        ],
      },
      {
        kind: "line",
        points: [
          [44, 16],
          [44, 40],
        ],
      },
      {
        kind: "line",
        points: [
          [56, 4],
          [56, 52],
        ],
      },
      {
        kind: "line",
        points: [
          [66, 16],
          [66, 40],
        ],
      },
      {
        kind: "line",
        points: [
          [66, 28],
          [100, 28],
        ],
      },
      {
        kind: "text",
        x: 16,
        y: 4,
        text: "+",
        fontSize: 14,
      },
      {
        kind: "text",
        x: 74,
        y: 4,
        text: "-",
        fontSize: 14,
      },
    ],
  },
  {
    id: "ac_source",
    label: "AC source",
    width: 100,
    height: 56,
    ports: [
      [0, 28],
      [100, 28],
    ],
    dragPlacement: {
      mode: "inline",
      startAnchor: [0, 28],
      endAnchor: [100, 28],
      minSpan: 68,
      nonPolarized: true,
    },
    primitives: [
      {
        kind: "line",
        points: [
          [0, 28],
          [22, 28],
        ],
      },
      {
        kind: "ellipse",
        x: 22,
        y: 0,
        width: 56,
        height: 56,
      },
      {
        kind: "line",
        points: [
          [34, 28],
          [40, 18],
          [46, 18],
          [54, 38],
          [60, 38],
          [66, 28],
        ],
      },
      {
        kind: "line",
        points: [
          [78, 28],
          [100, 28],
        ],
      },
    ],
  },
  {
    id: "switch",
    label: "SPST switch",
    width: 100,
    height: 36,
    ports: [
      [0, 26],
      [100, 26],
    ],
    dragPlacement: {
      mode: "inline",
      startAnchor: [0, 26],
      endAnchor: [100, 26],
      minSpan: 64,
      nonPolarized: true,
    },
    primitives: [
      {
        kind: "line",
        points: [
          [0, 26],
          [24, 26],
        ],
      },
      {
        kind: "ellipse",
        x: 24,
        y: 22,
        width: 8,
        height: 8,
        filled: true,
      },
      {
        kind: "line",
        points: [
          [31, 24],
          [68, 6],
        ],
      },
      {
        kind: "ellipse",
        x: 68,
        y: 22,
        width: 8,
        height: 8,
        filled: true,
      },
      {
        kind: "line",
        points: [
          [76, 26],
          [100, 26],
        ],
      },
    ],
  },
  {
    id: "pushbutton_no",
    label: "Momentary button (NO)",
    width: 100,
    height: 40,
    ports: [
      [0, 30],
      [100, 30],
    ],
    dragPlacement: {
      mode: "inline",
      startAnchor: [0, 30],
      endAnchor: [100, 30],
      minSpan: 60,
      nonPolarized: true,
    },
    primitives: [
      {
        kind: "line",
        points: [
          [0, 30],
          [26, 30],
        ],
      },
      {
        kind: "ellipse",
        x: 26,
        y: 26,
        width: 8,
        height: 8,
        filled: true,
      },
      {
        kind: "ellipse",
        x: 66,
        y: 26,
        width: 8,
        height: 8,
        filled: true,
      },
      {
        kind: "line",
        points: [
          [74, 30],
          [100, 30],
        ],
      },
      {
        kind: "line",
        points: [
          [26, 16],
          [74, 16],
        ],
      },
      {
        kind: "line",
        points: [
          [50, 16],
          [50, 4],
        ],
      },
      {
        kind: "line",
        points: [
          [40, 4],
          [60, 4],
        ],
      },
    ],
  },
  {
    id: "pushbutton_nc",
    label: "Momentary button (NC)",
    width: 100,
    height: 40,
    ports: [
      [0, 30],
      [100, 30],
    ],
    dragPlacement: {
      mode: "inline",
      startAnchor: [0, 30],
      endAnchor: [100, 30],
      minSpan: 60,
      nonPolarized: true,
    },
    primitives: [
      {
        kind: "line",
        points: [
          [0, 30],
          [26, 30],
        ],
      },
      {
        kind: "ellipse",
        x: 26,
        y: 26,
        width: 8,
        height: 8,
        filled: true,
      },
      {
        kind: "ellipse",
        x: 66,
        y: 26,
        width: 8,
        height: 8,
        filled: true,
      },
      {
        kind: "line",
        points: [
          [74, 30],
          [100, 30],
        ],
      },
      {
        kind: "line",
        points: [
          [26, 34],
          [74, 34],
        ],
      },
      {
        kind: "line",
        points: [
          [50, 34],
          [50, 4],
        ],
      },
      {
        kind: "line",
        points: [
          [40, 4],
          [60, 4],
        ],
      },
    ],
  },
  {
    id: "opamp",
    label: "Op-amp",
    width: 120,
    height: 80,
    ports: [
      [0, 20],
      [0, 60],
      [120, 40],
    ],
    dragPlacement: {
      mode: "inline",
      startAnchor: [0, 40],
      endAnchor: [120, 40],
      startPortIndices: [0, 1],
      endPortIndices: [2],
      minSpan: 80,
    },
    primitives: [
      {
        kind: "line",
        points: [
          [0, 20],
          [28, 20],
        ],
      },
      {
        kind: "line",
        points: [
          [0, 60],
          [28, 60],
        ],
      },
      {
        kind: "line",
        points: [
          [28, 0],
          [94, 40],
          [28, 80],
          [28, 0],
        ],
        polygon: true,
      },
      {
        kind: "line",
        points: [
          [94, 40],
          [120, 40],
        ],
      },
      {
        kind: "text",
        x: 34,
        y: 10,
        text: "-",
        fontSize: 16,
      },
      {
        kind: "text",
        x: 34,
        y: 50,
        text: "+",
        fontSize: 16,
      },
    ],
  },
  {
    id: "mosfet_n",
    label: "N-MOSFET",
    width: 80,
    height: 80,
    ports: [
      [0, 40],
      [60, 0],
      [60, 80],
    ],
    dragPlacement: {
      mode: "inline",
      startAnchor: [60, 0],
      endAnchor: [60, 80],
      startPortIndices: [1],
      endPortIndices: [2],
      minSpan: 80,
    },
    primitives: [
      {
        kind: "ellipse",
        x: 14,
        y: 10,
        width: 60,
        height: 60,
      },
      {
        kind: "line",
        points: [
          [0, 40],
          [28, 40],
        ],
      },
      {
        kind: "line",
        points: [
          [28, 20],
          [28, 60],
        ],
      },
      {
        kind: "line",
        points: [
          [36, 18],
          [36, 30],
        ],
      },
      {
        kind: "line",
        points: [
          [36, 34],
          [36, 46],
        ],
      },
      {
        kind: "line",
        points: [
          [36, 50],
          [36, 62],
        ],
      },
      {
        kind: "line",
        points: [
          [36, 24],
          [60, 24],
          [60, 0],
        ],
      },
      {
        kind: "line",
        points: [
          [36, 56],
          [60, 56],
          [60, 80],
        ],
      },
      {
        kind: "line",
        points: [
          [36, 40],
          [60, 40],
          [60, 56],
        ],
      },
      {
        kind: "ellipse",
        x: 57,
        y: 53,
        width: 6,
        height: 6,
        filled: true,
      },
      {
        kind: "line",
        points: [
          [37, 40],
          [47, 35],
          [47, 45],
          [37, 40],
        ],
        polygon: true,
        filled: true,
      },
    ],
  },
  {
    id: "mosfet_p",
    label: "P-MOSFET",
    width: 80,
    height: 80,
    ports: [
      [0, 40],
      [60, 0],
      [60, 80],
    ],
    dragPlacement: {
      mode: "inline",
      startAnchor: [60, 0],
      endAnchor: [60, 80],
      startPortIndices: [1],
      endPortIndices: [2],
      minSpan: 80,
    },
    primitives: [
      {
        kind: "ellipse",
        x: 14,
        y: 10,
        width: 60,
        height: 60,
      },
      {
        kind: "line",
        points: [
          [0, 40],
          [28, 40],
        ],
      },
      {
        kind: "line",
        points: [
          [28, 20],
          [28, 60],
        ],
      },
      {
        kind: "line",
        points: [
          [36, 18],
          [36, 30],
        ],
      },
      {
        kind: "line",
        points: [
          [36, 34],
          [36, 46],
        ],
      },
      {
        kind: "line",
        points: [
          [36, 50],
          [36, 62],
        ],
      },
      {
        kind: "line",
        points: [
          [36, 24],
          [60, 24],
          [60, 0],
        ],
      },
      {
        kind: "line",
        points: [
          [36, 56],
          [60, 56],
          [60, 80],
        ],
      },
      {
        kind: "line",
        points: [
          [36, 40],
          [60, 40],
          [60, 24],
        ],
      },
      {
        kind: "ellipse",
        x: 57,
        y: 21,
        width: 6,
        height: 6,
        filled: true,
      },
      {
        kind: "line",
        points: [
          [52, 40],
          [42, 35],
          [42, 45],
          [52, 40],
        ],
        polygon: true,
        filled: true,
      },
    ],
  },
];

const ANSI_BY_ID = Object.fromEntries(
  ELECTRICAL_SYMBOLS.map((symbol) => [symbol.id, symbol]),
) as Record<ElectricalSymbolId, ElectricalSymbolDefinition>;

export const ELECTRICAL_SYMBOLS_IEC: readonly ElectricalSymbolDefinition[] = [
  {
    id: "resistor",
    label: "Resistor",
    width: 120,
    height: 36,
    ports: [
      [0, 18],
      [120, 18],
    ],
    dragPlacement: {
      mode: "inline",
      startAnchor: [0, 18],
      endAnchor: [120, 18],
      minSpan: 80,
      nonPolarized: true,
    },
    primitives: [
      {
        kind: "line",
        points: [
          [0, 18],
          [24, 18],
        ],
      },
      {
        kind: "rectangle",
        x: 24,
        y: 6,
        width: 72,
        height: 24,
        boundTextDefaults: {
          suffix: "Ω",
          fontSize: 12,
        },
      },
      {
        kind: "line",
        points: [
          [96, 18],
          [120, 18],
        ],
      },
    ],
  },
  ANSI_BY_ID.capacitor,
  {
    id: "inductor",
    label: "Inductor",
    width: 120,
    height: 32,
    ports: [
      [0, 16],
      [120, 16],
    ],
    dragPlacement: {
      mode: "inline",
      startAnchor: [0, 16],
      endAnchor: [120, 16],
      minSpan: 80,
      nonPolarized: true,
    },
    primitives: [
      {
        kind: "line",
        points: [
          [0, 16],
          [24, 16],
        ],
      },
      {
        kind: "rectangle",
        x: 24,
        y: 6,
        width: 72,
        height: 20,
        filled: true,
        boundTextDefaults: {
          suffix: "H",
          strokeColor: "#ffffff",
          fontSize: 12,
        },
      },
      {
        kind: "line",
        points: [
          [96, 16],
          [120, 16],
        ],
      },
    ],
  },
  {
    id: "diode",
    label: "Diode",
    width: 100,
    height: 44,
    ports: [
      [0, 22],
      [100, 22],
    ],
    dragPlacement: {
      mode: "inline",
      startAnchor: [0, 22],
      endAnchor: [100, 22],
      minSpan: 44,
    },
    primitives: [
      {
        kind: "line",
        points: [
          [0, 22],
          [100, 22],
        ],
      },
      {
        kind: "line",
        points: [
          [34, 4],
          [66, 22],
          [34, 40],
          [34, 4],
        ],
        polygon: true,
      },
      {
        kind: "line",
        points: [
          [66, 4],
          [66, 40],
        ],
      },
    ],
  },
  {
    id: "led",
    label: "LED",
    width: 100,
    height: 60,
    ports: [
      [0, 38],
      [100, 38],
    ],
    dragPlacement: {
      mode: "inline",
      startAnchor: [0, 38],
      endAnchor: [100, 38],
      minSpan: 56,
    },
    primitives: [
      {
        kind: "line",
        points: [
          [0, 38],
          [100, 38],
        ],
      },
      {
        kind: "line",
        points: [
          [34, 20],
          [66, 38],
          [34, 56],
          [34, 20],
        ],
        polygon: true,
      },
      {
        kind: "line",
        points: [
          [66, 20],
          [66, 56],
        ],
      },
      {
        kind: "arrow",
        points: [
          [52, 14],
          [66, 0],
        ],
      },
      {
        kind: "arrow",
        points: [
          [66, 18],
          [80, 4],
        ],
      },
    ],
  },
  ANSI_BY_ID.ground,
  ANSI_BY_ID.battery,
  ANSI_BY_ID.ac_source,
  ANSI_BY_ID.switch,
  ANSI_BY_ID.pushbutton_no,
  ANSI_BY_ID.pushbutton_nc,
  {
    id: "opamp",
    label: "Op-amp",
    width: 120,
    height: 80,
    ports: [
      [0, 20],
      [0, 60],
      [120, 40],
    ],
    dragPlacement: {
      mode: "inline",
      startAnchor: [0, 40],
      endAnchor: [120, 40],
      startPortIndices: [0, 1],
      endPortIndices: [2],
      minSpan: 80,
    },
    primitives: [
      {
        kind: "line",
        points: [
          [0, 20],
          [26, 20],
        ],
      },
      {
        kind: "line",
        points: [
          [0, 60],
          [26, 60],
        ],
      },
      {
        kind: "rectangle",
        x: 26,
        y: 0,
        width: 68,
        height: 80,
      },
      {
        kind: "line",
        points: [
          [94, 40],
          [120, 40],
        ],
      },
      {
        kind: "text",
        x: 52,
        y: 8,
        text: "∞",
        fontSize: 16,
      },
      {
        kind: "text",
        x: 32,
        y: 12,
        text: "-",
        fontSize: 15,
      },
      {
        kind: "text",
        x: 32,
        y: 52,
        text: "+",
        fontSize: 15,
      },
    ],
  },
  ANSI_BY_ID.mosfet_n,
  ANSI_BY_ID.mosfet_p,
];

export const getElectricalSymbols = (
  standard: ElectricalStandard = "ansi",
): readonly ElectricalSymbolDefinition[] =>
  standard === "iec" ? ELECTRICAL_SYMBOLS_IEC : ELECTRICAL_SYMBOLS;

export const getElectricalSymbolById = (
  id: string,
  standard: ElectricalStandard = "ansi",
): ElectricalSymbolDefinition | undefined =>
  getElectricalSymbols(standard).find((symbol) => symbol.id === id);
