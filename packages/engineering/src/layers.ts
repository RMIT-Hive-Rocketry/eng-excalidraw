import { clamp } from "@excalidraw/math";

import type { EngineeringLayer } from "./types";

export const DEFAULT_LAYER_ID = "default";

export const DEFAULT_ENGINEERING_LAYERS: readonly EngineeringLayer[] = [
  {
    id: "base",
    name: "Base Media",
    color: "#64748b",
    visible: true,
    locked: false,
    opacity: 1,
    dimmed: false,
  },
  {
    id: DEFAULT_LAYER_ID,
    name: "General",
    color: "#1e1e1e",
    visible: true,
    locked: false,
    opacity: 1,
    dimmed: false,
  },
  {
    id: "mechanical",
    name: "Mechanical",
    color: "#2563eb",
    visible: true,
    locked: false,
    opacity: 1,
    dimmed: false,
  },
  {
    id: "electrical",
    name: "Electrical",
    color: "#d97706",
    visible: true,
    locked: false,
    opacity: 1,
    dimmed: false,
  },
  {
    id: "aero",
    name: "Aero / Thermal",
    color: "#0891b2",
    visible: true,
    locked: false,
    opacity: 1,
    dimmed: false,
  },
  {
    id: "redline",
    name: "Redlines",
    color: "#dc2626",
    visible: true,
    locked: false,
    opacity: 1,
    dimmed: false,
  },
];

const layerMapCache = new WeakMap<
  readonly EngineeringLayer[],
  Map<string, EngineeringLayer>
>();

export const getLayerMap = (
  layers: readonly EngineeringLayer[] | undefined,
): Map<string, EngineeringLayer> => {
  const list =
    layers && layers.length > 0 ? layers : DEFAULT_ENGINEERING_LAYERS;
  let cached = layerMapCache.get(list);
  if (!cached) {
    cached = new Map(list.map((layer) => [layer.id, layer]));
    layerMapCache.set(list, cached);
  }
  return cached;
};

type LayerAwareElement = {
  id?: string;
  customData?: Record<string, any>;
  containerId?: string | null;
  locked?: boolean;
};

export const getElementLayerId = (element: LayerAwareElement): string => {
  const id = element.customData?.engineeringLayerId;
  return typeof id === "string" && id.length > 0 ? id : DEFAULT_LAYER_ID;
};

export const resolveElementLayer = (
  element: LayerAwareElement,
  layerMap: ReadonlyMap<string, EngineeringLayer>,
  elementsMap?: ReadonlyMap<string, LayerAwareElement>,
): EngineeringLayer | undefined => {
  if (element.containerId && elementsMap) {
    const container = elementsMap.get(element.containerId);
    if (container) {
      const containerLayerId = getElementLayerId(container);
      return layerMap.get(containerLayerId) ?? layerMap.get(DEFAULT_LAYER_ID);
    }
  }
  const layerId = getElementLayerId(element);
  return layerMap.get(layerId) ?? layerMap.get(DEFAULT_LAYER_ID);
};

export const isElementVisibleInLayers = (
  element: LayerAwareElement,
  layerMap: ReadonlyMap<string, EngineeringLayer>,
  elementsMap?: ReadonlyMap<string, LayerAwareElement>,
): boolean => {
  const layer = resolveElementLayer(element, layerMap, elementsMap);
  return layer ? layer.visible : true;
};

export const isElementLockedByLayer = (
  element: LayerAwareElement,
  layerMap: ReadonlyMap<string, EngineeringLayer>,
  elementsMap?: ReadonlyMap<string, LayerAwareElement>,
): boolean => {
  const layer = resolveElementLayer(element, layerMap, elementsMap);
  return layer ? layer.locked : false;
};

export const isEffectivelyLocked = (
  element: LayerAwareElement,
  layerMap: ReadonlyMap<string, EngineeringLayer>,
  elementsMap?: ReadonlyMap<string, LayerAwareElement>,
): boolean =>
  Boolean(element.locked) ||
  isElementLockedByLayer(element, layerMap, elementsMap);

export const getElementLayerRenderModifier = (
  element: LayerAwareElement,
  layerMap: ReadonlyMap<string, EngineeringLayer>,
  elementsMap?: ReadonlyMap<string, LayerAwareElement>,
): { opacity: number; dimmed: boolean } => {
  const layer = resolveElementLayer(element, layerMap, elementsMap);
  if (!layer) {
    return { opacity: 1, dimmed: false };
  }
  const baseOpacity = clamp(
    Number.isFinite(layer.opacity) ? layer.opacity : 1,
    0,
    1,
  );
  return {
    opacity: baseOpacity * (layer.dimmed ? 0.45 : 1),
    dimmed: Boolean(layer.dimmed),
  };
};

export const getLayersRenderSignature = (
  layers: readonly EngineeringLayer[] | undefined,
): string => {
  if (!layers || layers.length === 0) {
    return "";
  }
  return layers
    .map(
      (l) =>
        `${l.id}:${l.visible ? 1 : 0}:${Math.round(
          clamp(l.opacity, 0, 1) * 100,
        )}:${l.dimmed ? 1 : 0}`,
    )
    .join("|");
};

export const sanitizeEngineeringLayers = (raw: unknown): EngineeringLayer[] => {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_ENGINEERING_LAYERS.map((l) => ({ ...l }));
  }
  const seen = new Set<string>();
  const sanitized: EngineeringLayer[] = [];

  for (const item of raw) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const candidate = item as Record<string, unknown>;
    const id = typeof candidate.id === "string" ? candidate.id.trim() : "";
    const name =
      typeof candidate.name === "string" && candidate.name.trim()
        ? candidate.name.trim().slice(0, 64)
        : id;
    if (!id || seen.has(id)) {
      continue;
    }
    seen.add(id);
    sanitized.push({
      id,
      name,
      color:
        typeof candidate.color === "string" && candidate.color.trim()
          ? candidate.color.trim()
          : "#1e1e1e",
      visible:
        typeof candidate.visible === "boolean" ? candidate.visible : true,
      locked: typeof candidate.locked === "boolean" ? candidate.locked : false,
      opacity:
        typeof candidate.opacity === "number" &&
        Number.isFinite(candidate.opacity)
          ? clamp(candidate.opacity, 0, 1)
          : 1,
      dimmed: typeof candidate.dimmed === "boolean" ? candidate.dimmed : false,
    });
  }

  if (!seen.has(DEFAULT_LAYER_ID)) {
    const defaultLayer = DEFAULT_ENGINEERING_LAYERS.find(
      (l) => l.id === DEFAULT_LAYER_ID,
    )!;
    sanitized.unshift({ ...defaultLayer });
  }

  return sanitized;
};
