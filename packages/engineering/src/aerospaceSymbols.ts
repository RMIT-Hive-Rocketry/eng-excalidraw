import type {
  SchematicSymbolDefinition,
  SchematicSymbolPrimitive,
} from "./types";

export type AerospaceMarkerId = "cg_marker" | "cp_marker";

export type AerospaceMarkerPrimitive = SchematicSymbolPrimitive;

export type AerospaceMarkerDefinition =
  SchematicSymbolDefinition<AerospaceMarkerId>;

export const AEROSPACE_MARKERS: readonly AerospaceMarkerDefinition[] = [
  {
    id: "cg_marker",
    label: "Center of gravity (CG)",
    width: 48,
    height: 48,
    ports: [[24, 24]],
    primitives: [
      {
        kind: "ellipse",
        x: 8,
        y: 8,
        width: 32,
        height: 32,
      },
      {
        kind: "line",
        points: [
          [24, 24],
          [24, 8],
          [28.1, 8.5],
          [32, 10.1],
          [35.3, 12.7],
          [37.9, 16],
          [39.5, 19.9],
          [40, 24],
          [24, 24],
        ],
        polygon: true,
        filled: true,
      },
      {
        kind: "line",
        points: [
          [24, 24],
          [24, 40],
          [19.9, 39.5],
          [16, 37.9],
          [12.7, 35.3],
          [10.1, 32],
          [8.5, 28.1],
          [8, 24],
          [24, 24],
        ],
        polygon: true,
        filled: true,
      },
      {
        kind: "line",
        points: [
          [2, 24],
          [46, 24],
        ],
      },
      {
        kind: "line",
        points: [
          [24, 2],
          [24, 46],
        ],
      },
      {
        kind: "text",
        x: 24,
        y: 58,
        text: "CG",
        fontSize: 13,
        textAlign: "center",
        verticalAlign: "middle",
      },
    ],
  },
  {
    id: "cp_marker",
    label: "Center of pressure (CP)",
    width: 48,
    height: 48,
    ports: [[24, 24]],
    primitives: [
      {
        kind: "ellipse",
        x: 8,
        y: 8,
        width: 32,
        height: 32,
      },
      {
        kind: "ellipse",
        x: 19,
        y: 19,
        width: 10,
        height: 10,
        filled: true,
      },
      {
        kind: "line",
        points: [
          [2, 24],
          [10, 24],
        ],
      },
      {
        kind: "line",
        points: [
          [38, 24],
          [46, 24],
        ],
      },
      {
        kind: "line",
        points: [
          [24, 2],
          [24, 10],
        ],
      },
      {
        kind: "line",
        points: [
          [24, 38],
          [24, 46],
        ],
      },
      {
        kind: "text",
        x: 24,
        y: 58,
        text: "CP",
        fontSize: 13,
        textAlign: "center",
        verticalAlign: "middle",
      },
    ],
  },
];

export const getAerospaceMarkerById = (
  id: string,
): AerospaceMarkerDefinition | undefined =>
  AEROSPACE_MARKERS.find((marker) => marker.id === id);
