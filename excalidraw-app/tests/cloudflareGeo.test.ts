import { describe, expect, it, vi } from "vitest";
import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import { DEFAULT_DRAWING_SCALE } from "@excalidraw/engineering";

import { STORAGE_KEYS } from "../app_constants";
import {
  applyCloudflareDefaultScale,
  CLOUDFLARE_TRACE_URL,
  detectCloudflareCountry,
  hasSavedEngineeringScale,
} from "../data/cloudflareGeo";

const createMemoryStorage = (initial: Record<string, string> = {}): Storage => {
  const store = new Map(Object.entries(initial));
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
};

describe("cloudflareGeo", () => {
  it("detects country code from /cdn-cgi/trace and ignores HTML or HTTP errors", async () => {
    const validFetch = vi.fn(
      async () =>
        new Response("fl=123\nip=1.2.3.4\nloc=US\ncolo=LAX\n", {
          status: 200,
          headers: { "content-type": "text/plain" },
        }),
    ) as unknown as typeof fetch;

    expect(await detectCloudflareCountry(validFetch)).toBe("US");
    expect(validFetch).toHaveBeenCalledWith(
      CLOUDFLARE_TRACE_URL,
      expect.objectContaining({ cache: "no-store" }),
    );

    const htmlFallbackFetch = vi.fn(
      async () =>
        new Response("<html><body>404</body></html>", {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
    ) as unknown as typeof fetch;
    expect(await detectCloudflareCountry(htmlFallbackFetch)).toBeNull();

    const notFoundFetch = vi.fn(
      async () => new Response("Not Found", { status: 404 }),
    ) as unknown as typeof fetch;
    expect(await detectCloudflareCountry(notFoundFetch)).toBeNull();

    const failingFetch = vi.fn(async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    expect(await detectCloudflareCountry(failingFetch)).toBeNull();
  });

  it("checks saved engineeringScale preference safely", () => {
    expect(hasSavedEngineeringScale(createMemoryStorage())).toBe(false);
    expect(
      hasSavedEngineeringScale(
        createMemoryStorage({
          [STORAGE_KEYS.LOCAL_STORAGE_APP_STATE]: JSON.stringify({
            theme: "light",
          }),
        }),
      ),
    ).toBe(false);
    expect(
      hasSavedEngineeringScale(
        createMemoryStorage({
          [STORAGE_KEYS.LOCAL_STORAGE_APP_STATE]: JSON.stringify({
            engineeringScale: { pixelsPerUnit: 5, unit: "cm" },
          }),
        }),
      ),
    ).toBe(true);
    expect(
      hasSavedEngineeringScale(
        createMemoryStorage({
          [STORAGE_KEYS.LOCAL_STORAGE_APP_STATE]: "{invalid-json",
        }),
      ),
    ).toBe(false);
  });

  it("applies imperial default scale for US visitors and leaves metric untouched for metric countries", async () => {
    const updateScene = vi.fn();
    const api = {
      getAppState: () => ({ engineeringScale: { ...DEFAULT_DRAWING_SCALE } }),
      updateScene,
    } as any;

    const usFetch = vi.fn(
      async () => new Response("loc=US\n", { status: 200 }),
    ) as unknown as typeof fetch;

    const resultUS = await applyCloudflareDefaultScale({
      excalidrawAPI: api,
      doc: undefined,
      storage: createMemoryStorage(),
      fetchImpl: usFetch,
    });
    expect(resultUS).toBe("imperial");
    expect(updateScene).toHaveBeenCalledWith({
      appState: {
        engineeringScale: {
          pixelsPerUnit: 100,
          unit: "in",
          precision: 2,
          showScaleBar: false,
        },
      },
      captureUpdate: CaptureUpdateAction.NEVER,
    });

    updateScene.mockClear();
    const auFetch = vi.fn(
      async () => new Response("loc=AU\n", { status: 200 }),
    ) as unknown as typeof fetch;
    const resultAU = await applyCloudflareDefaultScale({
      excalidrawAPI: api,
      doc: undefined,
      storage: createMemoryStorage(),
      fetchImpl: auFetch,
    });
    expect(resultAU).toBe("metric");
    expect(updateScene).not.toHaveBeenCalled();
  });

  it("never overwrites a saved preference or an in-flight user scale edit", async () => {
    const updateScene = vi.fn();
    const fetchSpy = vi.fn(
      async () => new Response("loc=US\n", { status: 200 }),
    ) as unknown as typeof fetch;

    const resultSaved = await applyCloudflareDefaultScale({
      excalidrawAPI: {
        getAppState: () => ({ engineeringScale: { ...DEFAULT_DRAWING_SCALE } }),
        updateScene,
      } as any,
      storage: createMemoryStorage({
        [STORAGE_KEYS.LOCAL_STORAGE_APP_STATE]: JSON.stringify({
          engineeringScale: { pixelsPerUnit: 1, unit: "px", precision: 2 },
        }),
      }),
      fetchImpl: fetchSpy,
    });
    expect(resultSaved).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(updateScene).not.toHaveBeenCalled();

    let callCount = 0;
    const resultInFlightEdit = await applyCloudflareDefaultScale({
      excalidrawAPI: {
        getAppState: () => ({
          engineeringScale:
            callCount++ === 0
              ? { ...DEFAULT_DRAWING_SCALE }
              : {
                  pixelsPerUnit: 10,
                  unit: "cm",
                  precision: 1,
                  showScaleBar: false,
                },
        }),
        updateScene,
      } as any,
      storage: createMemoryStorage(),
      fetchImpl: fetchSpy,
    });
    expect(resultInFlightEdit).toBeNull();
    expect(updateScene).not.toHaveBeenCalled();
  });
});
