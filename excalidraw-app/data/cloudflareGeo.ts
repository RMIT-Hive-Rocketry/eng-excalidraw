import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import {
  getDrawingScaleSignature,
  getEstimatedScreenDrawingScale,
  getMeasurementSystemForCountry,
  parseCloudflareTraceCountry,
  type MeasurementSystem,
} from "@excalidraw/engineering";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { STORAGE_KEYS } from "../app_constants";

export const CLOUDFLARE_TRACE_URL = "/cdn-cgi/trace";
const DEFAULT_GEO_TIMEOUT_MS = 1500;

export const hasSavedEngineeringScale = (storage?: Storage): boolean => {
  try {
    const targetStorage =
      storage ??
      (typeof localStorage !== "undefined" ? localStorage : undefined);
    const rawState = targetStorage?.getItem(
      STORAGE_KEYS.LOCAL_STORAGE_APP_STATE,
    );
    if (!rawState) {
      return false;
    }
    const parsed = JSON.parse(rawState);
    return Boolean(
      parsed &&
        typeof parsed === "object" &&
        parsed.engineeringScale &&
        typeof parsed.engineeringScale === "object",
    );
  } catch {
    return false;
  }
};

export const detectCloudflareCountry = async (
  fetchImpl?: typeof fetch,
  timeoutMs = DEFAULT_GEO_TIMEOUT_MS,
): Promise<string | null> => {
  if (
    !fetchImpl &&
    typeof window !== "undefined" &&
    window.location?.protocol !== "http:" &&
    window.location?.protocol !== "https:"
  ) {
    return null;
  }
  const doFetch =
    fetchImpl ?? (typeof fetch === "function" ? fetch.bind(globalThis) : null);
  if (!doFetch) {
    return null;
  }

  const controller =
    typeof AbortController !== "undefined" ? new AbortController() : undefined;
  const timeoutId = controller
    ? setTimeout(() => controller.abort(), timeoutMs)
    : undefined;

  try {
    const response = await doFetch(CLOUDFLARE_TRACE_URL, {
      cache: "no-store",
      signal: controller?.signal,
    });
    if (!response.ok) {
      return null;
    }
    const contentType = response.headers?.get("content-type") ?? "";
    if (contentType.toLowerCase().includes("text/html")) {
      // Dev servers and SPA 404 fallbacks serve index.html for unknown routes
      return null;
    }
    const text = await response.text();
    return parseCloudflareTraceCountry(text);
  } catch {
    return null;
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
};

export const applyCloudflareDefaultScale = async ({
  excalidrawAPI,
  doc,
  storage,
  fetchImpl,
  isCancelled,
}: {
  excalidrawAPI: Pick<ExcalidrawImperativeAPI, "getAppState" | "updateScene">;
  doc?: Document;
  storage?: Storage;
  fetchImpl?: typeof fetch;
  isCancelled?: () => boolean;
}): Promise<MeasurementSystem | null> => {
  if (hasSavedEngineeringScale(storage)) {
    return null;
  }

  const initialSig = getDrawingScaleSignature(
    excalidrawAPI.getAppState().engineeringScale,
  );
  const country = await detectCloudflareCountry(fetchImpl);
  if (!country || isCancelled?.()) {
    return null;
  }

  const system = getMeasurementSystemForCountry(country);
  const currentSig = getDrawingScaleSignature(
    excalidrawAPI.getAppState().engineeringScale,
  );
  if (currentSig !== initialSig) {
    return null;
  }

  if (system === "imperial") {
    excalidrawAPI.updateScene({
      appState: {
        engineeringScale: getEstimatedScreenDrawingScale(doc, "imperial"),
      },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
  }

  return system;
};
