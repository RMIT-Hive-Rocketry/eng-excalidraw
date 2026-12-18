import React from "react";
import { act, fireEvent, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { KEYS } from "@excalidraw/common";
import { getBoundTextElement, isTextElement } from "@excalidraw/element";

import {
  ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY,
  ENGINEERING_PINNED_PALETTES_STORAGE_KEY,
  ENGINEERING_PINNED_PALETTE_VIEW_MODES_STORAGE_KEY,
  ENGINEERING_SYMBOL_REPEAT_HINT_SEEN_STORAGE_KEY,
  ENGINEERING_SYMBOL_ROTATE_HINT_SEEN_STORAGE_KEY,
} from "../components/App.engineering";
import { ENGINEERING_TOOLS_SEEN_STORAGE_KEY } from "../components/Engineering/EngineeringToolsDropdown";
import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { Pointer } from "./helpers/ui";
import { render } from "./test-utils";

const { h } = window;
const mouse = new Pointer("mouse");

const openTextEditor = async () =>
  waitFor(() => {
    const editor = document.querySelector(
      ".excalidraw-wysiwyg",
    ) as HTMLTextAreaElement | null;
    expect(editor).toBeTruthy();
    return editor!;
  });

const commitTextEditor = async (editor: HTMLTextAreaElement, value: string) => {
  fireEvent.input(editor, { target: { value } });
  fireEvent.keyDown(editor, { key: KEYS.ESCAPE });
  await waitFor(() => {
    expect(document.querySelector(".excalidraw-wysiwyg")).toBeNull();
  });
};

describe("engineering symbol labels", () => {
  beforeEach(() => {
    window.localStorage.removeItem(ENGINEERING_TOOLS_SEEN_STORAGE_KEY);
    window.localStorage.removeItem(ENGINEERING_PINNED_PALETTES_STORAGE_KEY);
    window.localStorage.removeItem(
      ENGINEERING_PINNED_PALETTE_VIEW_MODES_STORAGE_KEY,
    );
    window.localStorage.removeItem(ENGINEERING_ELECTRICAL_STANDARD_STORAGE_KEY);
    window.localStorage.removeItem(
      ENGINEERING_SYMBOL_ROTATE_HINT_SEEN_STORAGE_KEY,
    );
    window.localStorage.removeItem(
      ENGINEERING_SYMBOL_REPEAT_HINT_SEEN_STORAGE_KEY,
    );
  });

  it.each([
    { id: "pressure_sensor", label: "PT" },
    { id: "temp_sensor", label: "TT" },
    { id: "flow_meter", label: "FT" },
    { id: "thermocouple", label: "TC" },
    { id: "load_cell", label: "LC" },
  ] as const)(
    "centers the $label instrument label inside its bubble circle",
    async ({ id, label }) => {
      await render(<Excalidraw />);
      API.setAppState({ width: 1200, height: 800 });

      act(() => {
        h.app.engineering.insertPidSymbol(id, [200, 200]);
      });

      const elements = h.app.scene.getNonDeletedElements();
      const circle = elements.find(
        (el) =>
          el.type === "ellipse" &&
          el.customData?.engineering?.kind !== "symbol_port",
      );
      const labelEl = elements.find(
        (el) => isTextElement(el) && el.text === label,
      );
      expect(circle).toBeTruthy();
      expect(labelEl && isTextElement(labelEl)).toBe(true);
      if (circle && labelEl && isTextElement(labelEl)) {
        expect(labelEl.textAlign).toBe("center");
        expect(labelEl.verticalAlign).toBe("middle");
        expect(labelEl.x + labelEl.width / 2).toBeCloseTo(
          circle.x + circle.width / 2,
          1,
        );
        expect(labelEl.y + labelEl.height / 2).toBeCloseTo(
          circle.y + circle.height / 2,
          1,
        );
      }
    },
  );

  it.each([
    { id: "needle_valve", designator: "NV-1" },
    { id: "capacitive_fill_sensor", designator: "01" },
    { id: "imu", designator: "01" },
    { id: "load_cell", designator: "01" },
  ] as const)(
    "tags a placed $id with the ISO 10628 designator $designator",
    async ({ id, designator }) => {
      await render(<Excalidraw />);
      API.setAppState({ width: 1200, height: 800 });
      act(() => {
        h.app.engineering.setPidLabelsEnabled(true);
      });

      act(() => {
        h.app.engineering.insertPidSymbol(id, [400, 220]);
      });

      const labelEl = h.app.scene
        .getNonDeletedElements()
        .find((el) => el.customData?.engineering?.kind === "pid_label");
      expect(labelEl && isTextElement(labelEl)).toBe(true);
      if (labelEl && isTextElement(labelEl)) {
        expect(labelEl.text).toBe(designator);
      }
    },
  );

  it("places the IEC resistor body as a 24px tall rectangle", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    act(() => {
      h.app.engineering.setElectricalStandard("iec");
      h.app.engineering.insertElectricalSymbol("resistor", [200, 200]);
    });

    const resistorRect = h.app.scene
      .getNonDeletedElements()
      .find((el) => el.type === "rectangle");
    expect(resistorRect?.height).toBe(24);
  });

  it("pre-populates the IEC resistor label editor with an Ω suffix", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.setElectricalStandard("iec");
      h.app.engineering.insertElectricalSymbol("resistor", [200, 200]);
    });

    mouse.doubleClickAt(200, 200);

    expect((await openTextEditor()).value).toBe("Ω");
  });

  it("puts the caret before the Ω suffix when editing an IEC resistor", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.setElectricalStandard("iec");
      h.app.engineering.insertElectricalSymbol("resistor", [200, 200]);
    });

    mouse.doubleClickAt(200, 200);

    const editor = await openTextEditor();
    await waitFor(() => {
      expect(editor.selectionStart).toBe(0);
      expect(editor.selectionEnd).toBe(0);
    });
  });

  it("binds the typed resistance value to the IEC resistor body", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.setElectricalStandard("iec");
      h.app.engineering.insertElectricalSymbol("resistor", [200, 200]);
    });
    const resistorRect = h.app.scene
      .getNonDeletedElements()
      .find((el) => el.type === "rectangle")!;

    mouse.doubleClickAt(200, 200);
    await commitTextEditor(await openTextEditor(), "10kΩ");

    expect(
      getBoundTextElement(resistorRect, h.app.scene.getNonDeletedElementsMap())
        ?.originalText,
    ).toBe("10kΩ");
  });

  it("keeps the IEC resistor body 24px tall after labelling it", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.setElectricalStandard("iec");
      h.app.engineering.insertElectricalSymbol("resistor", [200, 200]);
    });
    const resistorRect = h.app.scene
      .getNonDeletedElements()
      .find((el) => el.type === "rectangle")!;

    mouse.doubleClickAt(200, 200);
    await commitTextEditor(await openTextEditor(), "10kΩ");

    expect(resistorRect.height).toBe(24);
  });

  it("re-opens an existing IEC resistor label without duplicating the Ω suffix", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.setElectricalStandard("iec");
      h.app.engineering.insertElectricalSymbol("resistor", [200, 200]);
    });
    mouse.doubleClickAt(200, 200);
    await commitTextEditor(await openTextEditor(), "10kΩ");

    mouse.doubleClickAt(200, 200);

    expect((await openTextEditor()).value).toBe("10kΩ");
  });

  it("places the IEC inductor body as a 20px tall rectangle", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });

    act(() => {
      h.app.engineering.setElectricalStandard("iec");
      h.app.engineering.insertElectricalSymbol("inductor", [440, 200]);
    });

    const inductorRect = h.app.scene
      .getNonDeletedElements()
      .find((el) => el.type === "rectangle");
    expect(inductorRect?.height).toBe(20);
  });

  it("pre-populates the IEC inductor label editor with an H suffix", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.setElectricalStandard("iec");
      h.app.engineering.insertElectricalSymbol("inductor", [440, 200]);
    });

    mouse.doubleClickAt(440, 200);

    const editor = await openTextEditor();
    expect(editor.value).toBe("H");
    await waitFor(() => {
      expect(editor.selectionStart).toBe(0);
      expect(editor.selectionEnd).toBe(0);
    });
  });

  it("edits the IEC inductor label in white at 12px or smaller", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.setElectricalStandard("iec");
      h.app.engineering.insertElectricalSymbol("inductor", [440, 200]);
    });

    mouse.doubleClickAt(440, 200);
    await openTextEditor();

    expect(h.app.state.editingTextElement?.strokeColor).toBe("#ffffff");
    expect(h.app.state.editingTextElement?.fontSize).toBeLessThanOrEqual(12);
  });

  it("binds the typed inductance value in white to the IEC inductor body", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.setElectricalStandard("iec");
      h.app.engineering.insertElectricalSymbol("inductor", [440, 200]);
    });
    const inductorRect = h.app.scene
      .getNonDeletedElements()
      .find((el) => el.type === "rectangle")!;

    mouse.doubleClickAt(440, 200);
    await commitTextEditor(await openTextEditor(), "10mH");

    const boundText = getBoundTextElement(
      inductorRect,
      h.app.scene.getNonDeletedElementsMap(),
    );
    expect(boundText?.originalText).toBe("10mH");
    expect(boundText?.strokeColor).toBe("#ffffff");
  });

  it("keeps the IEC inductor body 20px tall after labelling it", async () => {
    await render(<Excalidraw />);
    API.setAppState({ width: 1200, height: 800 });
    act(() => {
      h.app.engineering.setElectricalStandard("iec");
      h.app.engineering.insertElectricalSymbol("inductor", [440, 200]);
    });
    const inductorRect = h.app.scene
      .getNonDeletedElements()
      .find((el) => el.type === "rectangle")!;

    mouse.doubleClickAt(440, 200);
    await commitTextEditor(await openTextEditor(), "10mH");

    expect(inductorRect.height).toBe(20);
  });
});
