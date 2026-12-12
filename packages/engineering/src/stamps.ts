export interface EngineeringStampPreset {
  id: string;
  label: string;
  strokeColor: string;
  backgroundColor: string;
}

export const ENGINEERING_STAMP_PRESETS: readonly EngineeringStampPreset[] = [
  {
    id: "REDLINE",
    label: "REDLINE",
    strokeColor: "#e03131",
    backgroundColor: "#fff5f5",
  },
  {
    id: "HOLD",
    label: "HOLD",
    strokeColor: "#d9480f",
    backgroundColor: "#fff4e6",
  },
  {
    id: "REVIEW",
    label: "FOR REVIEW",
    strokeColor: "#1971c2",
    backgroundColor: "#e7f5ff",
  },
  {
    id: "NCR",
    label: "NCR",
    strokeColor: "#c92a2a",
    backgroundColor: "#ffe3e3",
  },
  {
    id: "AS-BUILT",
    label: "AS-BUILT",
    strokeColor: "#2b8a3e",
    backgroundColor: "#ebfbee",
  },
  {
    id: "APPROVED",
    label: "APPROVED",
    strokeColor: "#087f5b",
    backgroundColor: "#e6fcf5",
  },
  {
    id: "DRAFT",
    label: "DRAFT / WIP",
    strokeColor: "#5c5f66",
    backgroundColor: "#f1f3f5",
  },
];

export const getStampPresetById = (
  id: string | undefined,
): EngineeringStampPreset =>
  ENGINEERING_STAMP_PRESETS.find((preset) => preset.id === id) ??
  ENGINEERING_STAMP_PRESETS[0];
