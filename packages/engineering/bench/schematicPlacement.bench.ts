import { bench, describe } from "vitest";

import { ELECTRICAL_SYMBOLS } from "../src/electricalSymbols";
import { PID_SYMBOLS } from "../src/pidSymbols";
import {
  applyPidLabelToLayout,
  computeAnchoredSchematicLayout,
  computeClickSchematicLayout,
  computeDraggedSchematicLayout,
  computeSchematicLayoutBounds,
} from "../src/schematicPlacement";

const resistor = ELECTRICAL_SYMBOLS.find((s) => s.id === "resistor")!;
const valve = PID_SYMBOLS.find((s) => s.id === "solenoid_valve")!;

describe("schematicPlacement", () => {
  bench("computeClickSchematicLayout (all electrical + P&ID symbols)", () => {
    for (const sym of ELECTRICAL_SYMBOLS) {
      computeClickSchematicLayout(sym, 100, 100, 0);
    }
    for (const sym of PID_SYMBOLS) {
      computeClickSchematicLayout(sym, 200, 200, Math.PI / 2);
    }
  });

  bench("computeDraggedSchematicLayout (50 drag angles)", () => {
    for (let i = 0; i < 50; i++) {
      const angle = (i / 50) * Math.PI * 2;
      computeDraggedSchematicLayout(
        resistor,
        [100, 100],
        [100 + Math.cos(angle) * 140, 100 + Math.sin(angle) * 140],
        20,
      );
    }
  });

  bench("computeAnchoredSchematicLayout + bounds + pid label", () => {
    const layout = computeAnchoredSchematicLayout(valve, [200, 200], 0);
    const labeled = applyPidLabelToLayout(layout, "SV-01");
    computeSchematicLayoutBounds(labeled);
  });
});
