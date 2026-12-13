import type {
  SchematicSymbolDefinition,
  SchematicSymbolPrimitive,
} from "./types";

export type PidSymbolId =
  | "manual_valve"
  | "needle_valve"
  | "ball_valve"
  | "solenoid_valve"
  | "check_valve"
  | "pressure_regulator"
  | "relief_valve"
  | "burst_disc"
  | "filter"
  | "pump"
  | "tank"
  | "pressure_sensor"
  | "temp_sensor"
  | "flow_meter"
  | "thermocouple"
  | "load_cell"
  | "capacitive_fill_sensor"
  | "imu"
  | "heat_exchanger";

export type PidSymbolPrimitive = SchematicSymbolPrimitive;

export type PidSymbolDefinition = SchematicSymbolDefinition<PidSymbolId>;

export const PID_SYMBOLS: readonly PidSymbolDefinition[] = [
  {
    id: "manual_valve",
    label: "Manual valve",
    width: 100,
    height: 64,
    ports: [
      [0, 44],
      [100, 44],
    ],
    dragPlacement: {
      mode: "inline",
      startAnchor: [0, 44],
      endAnchor: [100, 44],
      minSpan: 64,
      nonPolarized: true,
    },
    labelPlacement: {
      mode: "anchor",
      point: [50, 64],
      normal: [0, 1],
    },
    primitives: [
      {
        kind: "line",
        points: [
          [0, 44],
          [24, 44],
        ],
      },
      {
        kind: "line",
        points: [
          [24, 24],
          [50, 44],
          [24, 64],
          [24, 24],
        ],
        polygon: true,
      },
      {
        kind: "line",
        points: [
          [76, 24],
          [50, 44],
          [76, 64],
          [76, 24],
        ],
        polygon: true,
      },
      {
        kind: "line",
        points: [
          [76, 44],
          [100, 44],
        ],
      },
      {
        kind: "line",
        points: [
          [50, 0],
          [50, 44],
        ],
      },
      {
        kind: "line",
        points: [
          [34, 0],
          [66, 0],
        ],
      },
    ],
  },
  {
    id: "needle_valve",
    label: "Needle valve",
    width: 100,
    height: 64,
    ports: [
      [0, 44],
      [100, 44],
    ],
    dragPlacement: {
      mode: "inline",
      startAnchor: [0, 44],
      endAnchor: [100, 44],
      minSpan: 64,
      nonPolarized: true,
    },
    labelPlacement: {
      mode: "anchor",
      point: [50, 64],
      normal: [0, 1],
    },
    primitives: [
      {
        kind: "line",
        points: [
          [0, 44],
          [24, 44],
        ],
      },
      {
        kind: "line",
        points: [
          [24, 24],
          [50, 44],
          [24, 64],
          [24, 24],
        ],
        polygon: true,
      },
      {
        kind: "line",
        points: [
          [76, 24],
          [50, 44],
          [76, 64],
          [76, 24],
        ],
        polygon: true,
      },
      {
        kind: "line",
        points: [
          [76, 44],
          [100, 44],
        ],
      },
      {
        kind: "line",
        points: [
          [38, 4],
          [62, 4],
        ],
      },
      {
        kind: "arrow",
        points: [
          [50, 4],
          [50, 40],
        ],
      },
    ],
  },
  {
    id: "ball_valve",
    label: "Ball valve",
    width: 100,
    height: 40,
    ports: [
      [0, 20],
      [100, 20],
    ],
    dragPlacement: {
      mode: "inline",
      startAnchor: [0, 20],
      endAnchor: [100, 20],
      minSpan: 64,
      nonPolarized: true,
    },
    labelPlacement: {
      mode: "anchor",
      point: [50, 0],
      normal: [0, -1],
    },
    primitives: [
      {
        kind: "line",
        points: [
          [0, 20],
          [24, 20],
        ],
      },
      {
        kind: "line",
        points: [
          [24, 0],
          [50, 20],
          [24, 40],
          [24, 0],
        ],
        polygon: true,
      },
      {
        kind: "line",
        points: [
          [76, 0],
          [50, 20],
          [76, 40],
          [76, 0],
        ],
        polygon: true,
      },
      {
        kind: "ellipse",
        x: 40,
        y: 10,
        width: 20,
        height: 20,
      },
      {
        kind: "line",
        points: [
          [76, 20],
          [100, 20],
        ],
      },
    ],
  },
  {
    id: "solenoid_valve",
    label: "Solenoid valve",
    width: 100,
    height: 76,
    ports: [
      [0, 56],
      [100, 56],
      [50, 0],
    ],
    dragPlacement: {
      mode: "inline",
      startAnchor: [0, 56],
      endAnchor: [100, 56],
      startPortIndices: [0],
      endPortIndices: [1],
      minSpan: 64,
      nonPolarized: true,
    },
    labelPlacement: {
      mode: "anchor",
      point: [50, 76],
      normal: [0, 1],
    },
    primitives: [
      {
        kind: "rectangle",
        x: 36,
        y: 0,
        width: 28,
        height: 28,
      },
      {
        kind: "text",
        x: 45,
        y: 6,
        text: "S",
        fontSize: 15,
      },
      {
        kind: "line",
        points: [
          [50, 28],
          [50, 56],
        ],
      },
      {
        kind: "line",
        points: [
          [0, 56],
          [24, 56],
        ],
      },
      {
        kind: "line",
        points: [
          [24, 36],
          [50, 56],
          [24, 76],
          [24, 36],
        ],
        polygon: true,
      },
      {
        kind: "line",
        points: [
          [76, 36],
          [50, 56],
          [76, 76],
          [76, 36],
        ],
        polygon: true,
      },
      {
        kind: "line",
        points: [
          [76, 56],
          [100, 56],
        ],
      },
    ],
  },
  {
    id: "check_valve",
    label: "Check valve",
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
      minSpan: 60,
    },
    labelPlacement: {
      mode: "anchor",
      point: [50, 0],
      normal: [0, -1],
    },
    primitives: [
      {
        kind: "line",
        points: [
          [0, 22],
          [26, 22],
        ],
      },
      {
        kind: "line",
        points: [
          [26, 0],
          [26, 44],
        ],
      },
      {
        kind: "line",
        points: [
          [74, 0],
          [74, 44],
        ],
      },
      {
        kind: "ellipse",
        x: 22,
        y: 2,
        width: 8,
        height: 8,
        filled: true,
      },
      {
        kind: "arrow",
        points: [
          [26, 6],
          [74, 38],
        ],
      },
      {
        kind: "line",
        points: [
          [74, 22],
          [100, 22],
        ],
      },
    ],
  },
  {
    id: "pressure_regulator",
    label: "Pressure regulator",
    width: 100,
    height: 76,
    ports: [
      [0, 56],
      [100, 56],
    ],
    dragPlacement: {
      mode: "inline",
      startAnchor: [0, 56],
      endAnchor: [100, 56],
      minSpan: 96,
    },
    labelPlacement: {
      mode: "anchor",
      point: [50, 76],
      normal: [0, 1],
    },
    primitives: [
      {
        kind: "line",
        points: [
          [26, 24],
          [28, 15],
          [33, 7],
          [41, 2],
          [50, 0],
          [59, 2],
          [67, 7],
          [72, 15],
          [74, 24],
          [26, 24],
        ],
        polygon: true,
      },
      {
        kind: "line",
        points: [
          [50, 24],
          [50, 56],
        ],
      },
      {
        kind: "line",
        points: [
          [0, 56],
          [24, 56],
        ],
      },
      {
        kind: "line",
        points: [
          [24, 36],
          [50, 56],
          [24, 76],
          [24, 36],
        ],
        polygon: true,
      },
      {
        kind: "line",
        points: [
          [76, 36],
          [50, 56],
          [76, 76],
          [76, 36],
        ],
        polygon: true,
      },
      {
        kind: "line",
        points: [
          [76, 56],
          [100, 56],
        ],
      },
      {
        kind: "line",
        points: [
          [88, 56],
          [88, 18],
          [73, 18],
        ],
        strokeStyle: "dashed",
      },
    ],
  },
  {
    id: "relief_valve",
    label: "Relief valve (PRV)",
    width: 72,
    height: 84,
    ports: [
      [20, 84],
      [72, 42],
    ],
    dragPlacement: {
      mode: "rotate",
    },
    labelPlacement: {
      mode: "anchor",
      point: [44, 22],
      normal: [Math.SQRT1_2, -Math.SQRT1_2],
    },
    primitives: [
      {
        kind: "line",
        points: [
          [10, 0],
          [30, 0],
        ],
      },
      {
        kind: "line",
        points: [
          [20, 0],
          [20, 42],
        ],
      },
      {
        kind: "line",
        points: [
          [20, 28],
          [11, 24],
          [29, 19],
          [11, 14],
          [29, 9],
          [20, 4],
        ],
      },
      {
        kind: "line",
        points: [
          [0, 62],
          [20, 42],
          [40, 62],
          [0, 62],
        ],
        polygon: true,
      },
      {
        kind: "line",
        points: [
          [20, 62],
          [20, 84],
        ],
      },
      {
        kind: "line",
        points: [
          [44, 24],
          [20, 42],
          [44, 60],
          [44, 24],
        ],
        polygon: true,
      },
      {
        kind: "line",
        points: [
          [44, 42],
          [72, 42],
        ],
      },
    ],
  },
  {
    id: "burst_disc",
    label: "Burst disc",
    width: 96,
    height: 48,
    ports: [
      [0, 24],
      [96, 24],
    ],
    dragPlacement: {
      mode: "inline",
      startAnchor: [0, 24],
      endAnchor: [96, 24],
      minSpan: 52,
      nonPolarized: true,
    },
    labelPlacement: {
      mode: "anchor",
      point: [48, 0],
      normal: [0, -1],
    },
    primitives: [
      {
        kind: "line",
        points: [
          [0, 24],
          [28, 24],
        ],
      },
      {
        kind: "rectangle",
        x: 28,
        y: 0,
        width: 40,
        height: 48,
      },
      {
        kind: "line",
        points: [
          [28, 0],
          [48, 24],
          [28, 48],
        ],
      },
      {
        kind: "line",
        points: [
          [68, 0],
          [48, 24],
          [68, 48],
        ],
      },
      {
        kind: "line",
        points: [
          [48, 0],
          [48, 48],
        ],
        strokeStyle: "dashed",
      },
      {
        kind: "line",
        points: [
          [68, 24],
          [96, 24],
        ],
      },
    ],
  },
  {
    id: "filter",
    label: "Filter / strainer",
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
      minSpan: 64,
      nonPolarized: true,
    },
    labelPlacement: {
      mode: "anchor",
      point: [50, 0],
      normal: [0, -1],
    },
    primitives: [
      {
        kind: "line",
        points: [
          [0, 24],
          [24, 24],
        ],
      },
      {
        kind: "rectangle",
        x: 24,
        y: 0,
        width: 52,
        height: 48,
      },
      {
        kind: "line",
        points: [
          [50, 0],
          [50, 48],
        ],
        strokeStyle: "dashed",
      },
      {
        kind: "line",
        points: [
          [76, 24],
          [100, 24],
        ],
      },
    ],
  },
  {
    id: "pump",
    label: "Pump",
    width: 96,
    height: 64,
    ports: [
      [0, 32],
      [96, 0],
    ],
    dragPlacement: {
      mode: "rotate",
    },
    labelPlacement: {
      mode: "anchor",
      point: [48, 64],
      normal: [0, 1],
    },
    primitives: [
      {
        kind: "line",
        points: [
          [0, 32],
          [16, 32],
        ],
      },
      {
        kind: "ellipse",
        x: 16,
        y: 0,
        width: 64,
        height: 64,
      },
      {
        kind: "line",
        points: [
          [48, 0],
          [96, 0],
        ],
      },
      {
        kind: "line",
        points: [
          [34, 6],
          [80, 32],
          [34, 58],
          [34, 6],
        ],
        polygon: true,
      },
    ],
  },
  {
    id: "tank",
    label: "Pressure vessel / tank",
    width: 72,
    height: 120,
    ports: [
      [36, 0],
      [36, 120],
    ],
    dragPlacement: {
      mode: "inline",
      startAnchor: [36, 0],
      endAnchor: [36, 120],
      minSpan: 108,
      nonPolarized: true,
    },
    labelPlacement: {
      mode: "anchor",
      point: [36, 60],
    },
    primitives: [
      {
        kind: "line",
        points: [
          [36, 0],
          [36, 12],
        ],
      },
      {
        kind: "line",
        points: [
          [0, 28],
          [4, 20],
          [12, 15],
          [24, 12],
          [48, 12],
          [60, 15],
          [68, 20],
          [72, 28],
          [72, 92],
          [68, 100],
          [60, 105],
          [48, 108],
          [24, 108],
          [12, 105],
          [4, 100],
          [0, 92],
          [0, 28],
        ],
        polygon: true,
      },
      {
        kind: "line",
        points: [
          [0, 28],
          [72, 28],
        ],
      },
      {
        kind: "line",
        points: [
          [0, 92],
          [72, 92],
        ],
      },
      {
        kind: "line",
        points: [
          [36, 108],
          [36, 120],
        ],
      },
    ],
  },
  {
    id: "pressure_sensor",
    label: "Pressure transmitter (PT)",
    width: 56,
    height: 80,
    ports: [[28, 80]],
    dragPlacement: {
      mode: "stem",
      terminalAnchor: [28, 80],
      bodyAnchor: [28, 28],
      keepBodyUpright: true,
      bodyRadius: 28,
    },
    labelPlacement: {
      mode: "bubble_split",
      bubbleCenter: [28, 28],
      bubbleRadius: 28,
      variant: "standard",
    },
    primitives: [
      {
        kind: "ellipse",
        x: 0,
        y: 0,
        width: 56,
        height: 56,
      },
      {
        kind: "text",
        x: 28,
        y: 28,
        text: "PT",
        fontSize: 16,
        textAlign: "center",
        verticalAlign: "middle",
      },
      {
        kind: "line",
        points: [
          [28, 56],
          [28, 80],
        ],
      },
    ],
  },
  {
    id: "temp_sensor",
    label: "Temperature sensor (TT)",
    width: 56,
    height: 80,
    ports: [[28, 80]],
    dragPlacement: {
      mode: "stem",
      terminalAnchor: [28, 80],
      bodyAnchor: [28, 28],
      keepBodyUpright: true,
      bodyRadius: 28,
    },
    labelPlacement: {
      mode: "bubble_split",
      bubbleCenter: [28, 28],
      bubbleRadius: 28,
      variant: "standard",
    },
    primitives: [
      {
        kind: "ellipse",
        x: 0,
        y: 0,
        width: 56,
        height: 56,
      },
      {
        kind: "text",
        x: 28,
        y: 28,
        text: "TT",
        fontSize: 16,
        textAlign: "center",
        verticalAlign: "middle",
      },
      {
        kind: "line",
        points: [
          [28, 56],
          [28, 80],
        ],
      },
    ],
  },
  {
    id: "flow_meter",
    label: "Flow meter (FT)",
    width: 56,
    height: 80,
    ports: [[28, 80]],
    dragPlacement: {
      mode: "stem",
      terminalAnchor: [28, 80],
      bodyAnchor: [28, 28],
      keepBodyUpright: true,
      bodyRadius: 28,
    },
    labelPlacement: {
      mode: "bubble_split",
      bubbleCenter: [28, 28],
      bubbleRadius: 28,
      variant: "standard",
    },
    primitives: [
      {
        kind: "ellipse",
        x: 0,
        y: 0,
        width: 56,
        height: 56,
      },
      {
        kind: "text",
        x: 28,
        y: 28,
        text: "FT",
        fontSize: 16,
        textAlign: "center",
        verticalAlign: "middle",
      },
      {
        kind: "line",
        points: [
          [28, 56],
          [28, 80],
        ],
      },
    ],
  },
  {
    id: "thermocouple",
    label: "Thermocouple (TC)",
    width: 56,
    height: 80,
    ports: [[28, 80]],
    dragPlacement: {
      mode: "stem",
      terminalAnchor: [28, 80],
      bodyAnchor: [28, 28],
      keepBodyUpright: true,
      bodyRadius: 28,
    },
    labelPlacement: {
      mode: "bubble_split",
      bubbleCenter: [28, 28],
      bubbleRadius: 28,
      variant: "standard",
    },
    primitives: [
      {
        kind: "ellipse",
        x: 0,
        y: 0,
        width: 56,
        height: 56,
      },
      {
        kind: "text",
        x: 28,
        y: 28,
        text: "TC",
        fontSize: 16,
        textAlign: "center",
        verticalAlign: "middle",
      },
      {
        kind: "line",
        points: [
          [28, 56],
          [28, 80],
        ],
      },
    ],
  },
  {
    id: "load_cell",
    label: "Load cell (LC)",
    width: 56,
    height: 80,
    ports: [[28, 80]],
    dragPlacement: {
      mode: "stem",
      terminalAnchor: [28, 80],
      bodyAnchor: [28, 28],
      keepBodyUpright: true,
      bodyRadius: 28,
    },
    labelPlacement: {
      mode: "bubble_split",
      bubbleCenter: [28, 28],
      bubbleRadius: 28,
      variant: "standard",
    },
    primitives: [
      {
        kind: "ellipse",
        x: 0,
        y: 0,
        width: 56,
        height: 56,
      },
      {
        kind: "text",
        x: 28,
        y: 28,
        text: "LC",
        fontSize: 16,
        textAlign: "center",
        verticalAlign: "middle",
      },
      {
        kind: "line",
        points: [
          [28, 56],
          [28, 80],
        ],
      },
    ],
  },
  {
    id: "capacitive_fill_sensor",
    label: "Capacitive fill sensor (LT)",
    width: 56,
    height: 80,
    ports: [[28, 80]],
    dragPlacement: {
      mode: "stem",
      terminalAnchor: [28, 80],
      bodyAnchor: [28, 28],
      keepBodyUpright: true,
      bodyRadius: 28,
    },
    labelPlacement: {
      mode: "bubble_split",
      bubbleCenter: [28, 28],
      bubbleRadius: 28,
      variant: "capacitive",
    },
    primitives: [
      {
        kind: "ellipse",
        x: 0,
        y: 0,
        width: 56,
        height: 56,
      },
      {
        kind: "text",
        x: 28,
        y: 20,
        text: "LT",
        fontSize: 15,
        textAlign: "center",
        verticalAlign: "middle",
      },
      {
        kind: "line",
        points: [
          [16, 40],
          [25, 40],
        ],
      },
      {
        kind: "line",
        points: [
          [25, 34],
          [25, 46],
        ],
      },
      {
        kind: "line",
        points: [
          [31, 34],
          [31, 46],
        ],
      },
      {
        kind: "line",
        points: [
          [31, 40],
          [40, 40],
        ],
      },
      {
        kind: "line",
        points: [
          [28, 56],
          [28, 80],
        ],
      },
    ],
  },
  {
    id: "imu",
    label: "IMU",
    width: 56,
    height: 80,
    ports: [[28, 80]],
    dragPlacement: {
      mode: "stem",
      terminalAnchor: [28, 80],
      bodyAnchor: [28, 28],
      keepBodyUpright: true,
      bodyRadius: 28,
    },
    labelPlacement: {
      mode: "bubble_split",
      bubbleCenter: [28, 28],
      bubbleRadius: 28,
      variant: "standard",
    },
    primitives: [
      {
        kind: "rectangle",
        x: 0,
        y: 0,
        width: 56,
        height: 56,
      },
      {
        kind: "ellipse",
        x: 0,
        y: 0,
        width: 56,
        height: 56,
      },
      {
        kind: "text",
        x: 28,
        y: 28,
        text: "IMU",
        fontSize: 14,
        textAlign: "center",
        verticalAlign: "middle",
      },
      {
        kind: "line",
        points: [
          [28, 56],
          [28, 80],
        ],
      },
    ],
  },
  {
    id: "heat_exchanger",
    label: "Heat exchanger",
    width: 104,
    height: 60,
    ports: [
      [0, 30],
      [104, 30],
      [52, 0],
      [52, 60],
    ],
    dragPlacement: {
      mode: "inline",
      startAnchor: [0, 30],
      endAnchor: [104, 30],
      startPortIndices: [0],
      endPortIndices: [1],
      minSpan: 72,
      nonPolarized: true,
    },
    labelPlacement: {
      mode: "anchor",
      point: [52 + 30 * Math.SQRT1_2, 30 - 30 * Math.SQRT1_2],
      normal: [Math.SQRT1_2, -Math.SQRT1_2],
    },
    primitives: [
      {
        kind: "line",
        points: [
          [0, 30],
          [22, 30],
        ],
      },
      {
        kind: "ellipse",
        x: 22,
        y: 0,
        width: 60,
        height: 60,
      },
      {
        kind: "line",
        points: [
          [22, 30],
          [36, 30],
          [44, 16],
          [60, 44],
          [68, 30],
          [82, 30],
        ],
      },
      {
        kind: "line",
        points: [
          [82, 30],
          [104, 30],
        ],
      },
    ],
  },
];

export const PID_SYMBOL_DESIGNATORS: Record<PidSymbolId, string> = {
  manual_valve: "MV",
  needle_valve: "NV",
  ball_valve: "BV",
  solenoid_valve: "SV",
  check_valve: "CV",
  pressure_regulator: "PR",
  relief_valve: "PRV",
  burst_disc: "BD",
  filter: "F",
  pump: "P",
  tank: "TK",
  pressure_sensor: "PT",
  temp_sensor: "TT",
  flow_meter: "FT",
  thermocouple: "TC",
  load_cell: "LC",
  capacitive_fill_sensor: "LT",
  imu: "IMU",
  heat_exchanger: "HX",
};

export const formatPidBubbleTag = (designator: string): string => {
  const trimmed = designator.trim();
  const match = /-(\d+)$/.exec(trimmed);
  if (match) {
    return match[1].padStart(2, "0");
  }
  return trimmed;
};

export const getNextPidDesignator = (
  elements: readonly {
    type?: string;
    isDeleted?: boolean;
    text?: string;
    originalText?: string;
    customData?: Record<string, any>;
  }[],
  symbolId: PidSymbolId,
): string => {
  const prefix = PID_SYMBOL_DESIGNATORS[symbolId];
  const pattern = new RegExp(`^${prefix}-(\\d+)$`);
  const numericPattern = /^(\d+)$/;
  let maxNum = 0;

  for (const el of elements) {
    if (el.isDeleted || el.type !== "text") {
      continue;
    }
    const raw = (el.originalText ?? el.text ?? "").trim();
    const match = pattern.exec(raw);
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
      continue;
    }
    const eng = el.customData?.engineering;
    if (eng?.kind === "pid_label" && eng.symbolId === symbolId) {
      const numMatch = numericPattern.exec(raw);
      if (numMatch) {
        const parsed = Number.parseInt(numMatch[1], 10);
        if (Number.isFinite(parsed) && parsed > maxNum) {
          maxNum = parsed;
        }
      }
    }
  }

  return `${prefix}-${maxNum + 1}`;
};

export type PidSymbolCategoryId = "valves" | "safety" | "equipment" | "sensors";

export interface PidSymbolCategory {
  id: PidSymbolCategoryId;
  label: string;
}

export const PID_SYMBOL_CATEGORIES: readonly PidSymbolCategory[] = [
  { id: "valves", label: "Valves & flow control" },
  { id: "safety", label: "Safety & relief" },
  { id: "equipment", label: "Equipment & vessels" },
  { id: "sensors", label: "Sensors & instrumentation" },
];

export const PID_SYMBOL_CATEGORY_MAP: Record<PidSymbolId, PidSymbolCategoryId> =
  {
    manual_valve: "valves",
    needle_valve: "valves",
    ball_valve: "valves",
    solenoid_valve: "valves",
    check_valve: "valves",
    pressure_regulator: "valves",
    relief_valve: "safety",
    burst_disc: "safety",
    filter: "equipment",
    pump: "equipment",
    tank: "equipment",
    heat_exchanger: "equipment",
    pressure_sensor: "sensors",
    temp_sensor: "sensors",
    flow_meter: "sensors",
    thermocouple: "sensors",
    load_cell: "sensors",
    capacitive_fill_sensor: "sensors",
    imu: "sensors",
  };

export interface PidSymbolGroup extends PidSymbolCategory {
  symbols: readonly PidSymbolDefinition[];
}

export const getPidSymbolGroups = (): readonly PidSymbolGroup[] =>
  PID_SYMBOL_CATEGORIES.map((category) => ({
    ...category,
    symbols: PID_SYMBOLS.filter(
      (sym) => PID_SYMBOL_CATEGORY_MAP[sym.id] === category.id,
    ),
  })).filter((group) => group.symbols.length > 0);

export const getPidSymbolById = (id: string): PidSymbolDefinition | undefined =>
  PID_SYMBOLS.find((symbol) => symbol.id === id);
