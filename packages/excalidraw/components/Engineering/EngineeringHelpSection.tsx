import React from "react";

import "./Engineering.scss";

export interface EngineeringHelpItem {
  title: string;
  description: string;
  hints?: readonly string[];
}

export interface EngineeringHelpGroup {
  id: string;
  caption: string;
  items: readonly EngineeringHelpItem[];
}

export const ENGINEERING_HELP_GROUPS: readonly EngineeringHelpGroup[] = [
  {
    id: "drafting-grids-scale",
    caption: "Drafting, Grids & Scale",
    items: [
      {
        title: "Default sloppiness (Sketchy / Clean CAD)",
        description:
          "Switch between Sketchy and Clean CAD in the Engineering sidebar (top-right panel) or the bottom status bar. Sets crisp CAD rendering without altering stroke width.",
      },
      {
        title: "Engineering grids",
        description:
          "Choose Blank, Cartesian, Isometric, or Polar in the Engineering sidebar or the bottom status bar. Select Blank to turn off the grid. Use the Grid snapping checkbox in the sidebar or the magnet button next to Grid in the bottom bar to override grid snapping on or off independently of the visible grid.",
      },
      {
        title: "Scale calibration & readout",
        description:
          "Canvas defaults to an estimated physical screen scale (Metric mm or Imperial in by region when hosted on Cloudflare). Click the bottom scale pill or open Scale & Units in the sidebar to change units (px, mm, cm, m, in, mil, ft), toggle the on-canvas scale bar, or drag a known span with Calibrate scale. The bottom status bar also shows a live (X, Y) cursor coordinate readout in the active drawing units.",
      },
      {
        title: "Engineering strokes & ticks",
        description:
          "Choose Center or Phantom stroke styles and architectural tick arrowheads in the left properties panel.",
      },
    ],
  },
  {
    id: "dimensions-snapping",
    caption: "Dimensions & Snapping",
    items: [
      {
        title: "Linear dimension",
        hints: ["Shift"],
        description:
          "Drag to place a dimension; hold Shift to lock to 15° increments (Ctrl/Cmd disables snapping). Snaps to nearby object edges/corners and updates automatically when the target moves, resizes, or rotates.",
      },
      {
        title: "Edit calibrated length",
        hints: ["Double-click", "Enter"],
        description:
          "Double-click an unbound, calibrated linear dimension to enter a new real-world length and press Enter or click away to resize it. Dimensions connected to an object follow the object's size instead; uncalibrated dimensions prompt you to calibrate scale first.",
      },
      {
        title: "Angular & radial dimensions",
        hints: ["Double-click", "Shift 10°"],
        description:
          "Click vertex, 1st ray, then 2nd ray for angles (hold Shift for 10° increments), or drag out radius callouts (hold Alt for diameter). Double-click an angular dimension to type an exact angle (° or rad) and press Enter or click away. Switch between Smaller and Larger angles in the left panel or Stats to measure reflex (> 180°) angles, and configure offset, tolerance, arc radius, or label override.",
      },
      {
        title: "Wire / Pipe tool",
        hints: ["W", "Shift+W"],
        description:
          "Press W (when nothing is selected) or Shift+W anytime to activate. Draws schematics with arrow-style left-panel options (defaulting to sharp 90° elbow corners, toggleable between Sharp and Rounded for wires/pipes and elbow arrows), snaps to symbol ports and shapes by default, and renders junction dots automatically at wire/pipe T-junctions and 3+ branch nodes.",
      },
    ],
  },
  {
    id: "schematic-symbols-markers",
    caption: "Schematic Symbols & Markers",
    items: [
      {
        title: "Electrical & P&ID symbols",
        hints: ["Click / Drag", "Shift+R"],
        description:
          "Open Engineering Tools in the top toolbar and pick an Electrical or P&ID symbol. The ghost preview anchors at pin 1 / the inlet port (snapping to nearby ports); press Shift+R to rotate around that anchor in 90° steps before clicking to place, or click-and-drag (Falstad-style) to rotate and extend leads or stems (hold Alt to place multiple).",
      },
      {
        title: "Snap ports & standards",
        description:
          "Symbols include invisible connection ports for snapping wires, pipes, and arrows, and joining symbols port-to-port automatically links them with a wire so they stay connected when moved. Switch Electrical symbols between ANSI and IEC in the palette header; place Aerospace CG and CP markers directly from the Engineering Tools menu.",
      },
      {
        title: "Pin, Grid/List & P&ID labels",
        description:
          "Use the top-right palette controls to Pin symbol palettes beside the top toolbar, switch between Grid and List views (icons with names on wide screens), or toggle automatic ISO 10628 designator labels on newly placed P&ID symbols (split sensor bubbles with horizontal divider lines, interior vessel tags, and oriented valve/equipment labels).",
      },
      {
        title: "Component value suffixes",
        hints: ["Double-click"],
        description:
          "Double-clicking an IEC resistor or inductor body pre-populates Ω or H when entering component values.",
      },
    ],
  },
  {
    id: "annotations-math-compat",
    caption: "Annotations, Math & Compatibility",
    items: [
      {
        title: "Leader callout",
        description:
          "Place a bent leader arrow; a text box is automatically added to the flat shelf and focused for typing.",
      },
      {
        title: "Numbered balloons",
        hints: ["Esc"],
        description:
          "Stays active across consecutive placements until you press Esc. Set prefix, starting number, and style in the Engineering sidebar; numbering automatically tracks deletions and renames.",
      },
      {
        title: "LaTeX & inline symbols",
        description:
          "Insert editable SVG LaTeX equations from Engineering Tools, or click Greek, Math, Electrical, and Mech / GD&T symbols in the text properties panel.",
      },
      {
        title: "Mermaid P&ID diagrams",
        hints: ["%% pid", "#mermaid="],
        description:
          "Add %% pid to a Mermaid flowchart to translate ISO designators (TK-01, SV-01, PT-01) or explicit symbol IDs (v1[solenoid_valve: Main]) into grouped P&ID symbols with ports, ISO 10628 labels, and wire pipes. Open diagrams directly via #mermaid= or #mermaidUrl= URL hashes.",
      },
      {
        title: "Local-only .excalidraw files",
        description:
          "Runs entirely in your browser. Saved .excalidraw files open cleanly in stock Excalidraw (baking fork-only elements into standard primitives) while restoring live engineering metadata when reopened in eng-excalidraw.",
      },
    ],
  },
];

export const EngineeringHelpSection = () => (
  <div className="engineering-help" data-testid="engineering-help-section">
    <h3>How to use eng-excalidraw</h3>
    <div className="HelpDialog__islands-container">
      {ENGINEERING_HELP_GROUPS.map((group) => (
        <div key={group.id} className="HelpDialog__island">
          <h4 className="HelpDialog__island-title">{group.caption}</h4>
          <div className="HelpDialog__island-content">
            {group.items.map((item) => (
              <div key={item.title} className="engineering-help__item">
                <div className="engineering-help__item-header">
                  <span className="engineering-help__item-title">
                    {item.title}
                  </span>
                  {item.hints && item.hints.length > 0 && (
                    <div className="HelpDialog__key-container">
                      {item.hints.map((hint) => (
                        <kbd key={hint} className="HelpDialog__key">
                          {hint}
                        </kbd>
                      ))}
                    </div>
                  )}
                </div>
                <p className="engineering-help__item-desc">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  </div>
);
