import { getDefaultAppState } from "@excalidraw/excalidraw/appState";
import { newElement } from "@excalidraw/element";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AppState } from "@excalidraw/excalidraw/types";

import { SAVE_TO_LOCAL_STORAGE_TIMEOUT, STORAGE_KEYS } from "../app_constants";
import { LocalData } from "../data/LocalData";

const makeTestElement = (id: string) =>
  newElement({
    type: "rectangle",
    x: 10,
    y: 20,
    width: 100,
    height: 60,
    customData: { tag: id },
  });

const makeAppState = (): AppState => ({
  ...getDefaultAppState(),
  width: 1200,
  height: 800,
  offsetTop: 0,
  offsetLeft: 0,
});

const flushMicrotasks = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

const setupSpies = () => ({
  saveFilesSpy: vi.spyOn(LocalData.fileStorage, "saveFiles").mockResolvedValue({
    savedFiles: new Map(),
    erroredFiles: new Map(),
  }),
  setTimeoutSpy: vi.spyOn(window, "setTimeout"),
  clearTimeoutSpy: vi.spyOn(window, "clearTimeout"),
});

describe("LocalData deadline-based save debounce", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    LocalData.flushSave();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("avoids resetting timers on rapid LocalData.save calls while saving the latest state once activity stops", async () => {
    const { saveFilesSpy, setTimeoutSpy, clearTimeoutSpy } = setupSpies();
    const appState = makeAppState();
    const callbacks = Array.from({ length: 5 }, () => vi.fn());
    const elementsList = Array.from({ length: 5 }, (_, i) => [
      makeTestElement(`snap-${i}`),
    ]);

    // t = 0..150ms: 4 rapid edits -> only 1 timer scheduled, 0 clearTimeouts
    for (let i = 0; i < 4; i++) {
      LocalData.save(elementsList[i], appState, {}, callbacks[i]);
      if (i < 3) {
        vi.advanceTimersByTime(50);
      }
    }

    expect(setTimeoutSpy).toHaveBeenCalledTimes(1);
    expect(clearTimeoutSpy).not.toHaveBeenCalled();
    expect(saveFilesSpy).not.toHaveBeenCalled();
    expect(
      window.localStorage.getItem(STORAGE_KEYS.LOCAL_STORAGE_ELEMENTS),
    ).toBeNull();

    // First timer fires at t = 300ms while deadline is t = 450ms -> reschedules
    // for remaining 150ms without calling clearTimeout or writing stale data.
    vi.advanceTimersByTime(SAVE_TO_LOCAL_STORAGE_TIMEOUT - 150);
    expect(setTimeoutSpy).toHaveBeenCalledTimes(2);
    expect(clearTimeoutSpy).not.toHaveBeenCalled();
    expect(saveFilesSpy).not.toHaveBeenCalled();

    // Another edit at t = 350ms pushes deadline to t = 650ms without touching timers
    vi.advanceTimersByTime(50);
    LocalData.save(elementsList[4], appState, {}, callbacks[4]);
    expect(setTimeoutSpy).toHaveBeenCalledTimes(2);
    expect(clearTimeoutSpy).not.toHaveBeenCalled();

    // At t = 450ms timer wakes, sees remaining = 200ms -> reschedules to t = 650ms
    vi.advanceTimersByTime(100);
    expect(setTimeoutSpy).toHaveBeenCalledTimes(3);
    expect(saveFilesSpy).not.toHaveBeenCalled();

    // At t = 650ms deadline has elapsed -> persists only the latest (5th) state
    vi.advanceTimersByTime(200);
    await flushMicrotasks();

    expect(clearTimeoutSpy).not.toHaveBeenCalled();
    expect(saveFilesSpy).toHaveBeenCalledTimes(1);
    expect(saveFilesSpy).toHaveBeenCalledWith({
      elements: elementsList[4],
      files: {},
    });

    const storedElements = JSON.parse(
      window.localStorage.getItem(STORAGE_KEYS.LOCAL_STORAGE_ELEMENTS) || "[]",
    );
    expect(storedElements).toHaveLength(1);
    expect(storedElements[0].id).toBe(elementsList[4][0].id);

    for (let i = 0; i < 4; i++) {
      expect(callbacks[i]).not.toHaveBeenCalled();
    }
    expect(callbacks[4]).toHaveBeenCalledTimes(1);

    // Subsequent flushSave() must be a no-op since latestArgs was cleared
    LocalData.flushSave();
    await flushMicrotasks();
    expect(saveFilesSpy).toHaveBeenCalledTimes(1);
  });

  it("immediately saves latest state on flushSave() and clears pending timer and args", async () => {
    const { saveFilesSpy, setTimeoutSpy, clearTimeoutSpy } = setupSpies();
    const appState = makeAppState();
    const firstEl = [makeTestElement("first")];
    const latestEl = [makeTestElement("latest")];
    const firstCb = vi.fn();
    const latestCb = vi.fn();

    LocalData.save(firstEl, appState, {}, firstCb);
    vi.advanceTimersByTime(50);
    LocalData.save(latestEl, appState, {}, latestCb);

    expect(setTimeoutSpy).toHaveBeenCalledTimes(1);
    expect(clearTimeoutSpy).not.toHaveBeenCalled();

    LocalData.flushSave();
    await flushMicrotasks();

    expect(clearTimeoutSpy).toHaveBeenCalledTimes(1);
    expect(saveFilesSpy).toHaveBeenCalledTimes(1);
    expect(saveFilesSpy).toHaveBeenCalledWith({
      elements: latestEl,
      files: {},
    });

    const storedElements = JSON.parse(
      window.localStorage.getItem(STORAGE_KEYS.LOCAL_STORAGE_ELEMENTS) || "[]",
    );
    expect(storedElements).toHaveLength(1);
    expect(storedElements[0].id).toBe(latestEl[0].id);
    expect(firstCb).not.toHaveBeenCalled();
    expect(latestCb).toHaveBeenCalledTimes(1);

    // Advancing past the original deadline and flushing again must not re-save
    vi.advanceTimersByTime(SAVE_TO_LOCAL_STORAGE_TIMEOUT * 2);
    LocalData.flushSave();
    await flushMicrotasks();
    expect(saveFilesSpy).toHaveBeenCalledTimes(1);
  });
});
