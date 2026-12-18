import React from "react";

import "./Engineering.scss";

const FlowArrow = () => (
  <svg
    className="engineering-export-compat__arrow-svg"
    viewBox="0 0 36 16"
    aria-hidden="true"
  >
    <line
      x1="2"
      y1="8"
      x2="28"
      y2="8"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
    />
    <polyline
      points="23,3 30,8 23,13"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const SharedSquareSvg = ({ ariaLabel }: { ariaLabel: string }) => (
  <svg
    className="engineering-export-compat__svg"
    viewBox="0 0 180 84"
    role="img"
    aria-label={ariaLabel}
  >
    <rect
      x="40"
      y="14"
      width="100"
      height="56"
      rx="8"
      fill="var(--color-surface-primary-container)"
      fillOpacity="0.45"
      stroke="currentColor"
      strokeWidth="2"
    />
    <text
      x="90"
      y="46"
      textAnchor="middle"
      fontSize="13"
      fontWeight="600"
      fill="currentColor"
    >
      Motor
    </text>
  </svg>
);

const LiveDimensionSvg = () => (
  <svg
    className="engineering-export-compat__svg"
    viewBox="0 0 180 84"
    role="img"
    aria-label="Live linear dimension in eng-excalidraw"
  >
    {/* Object reference edge */}
    <line
      x1="34"
      y1="56"
      x2="146"
      y2="56"
      stroke="currentColor"
      strokeOpacity="0.3"
      strokeWidth="1.5"
      strokeDasharray="3 3"
    />
    {/* Witness / extension lines */}
    <line
      x1="38"
      y1="56"
      x2="38"
      y2="24"
      stroke="var(--color-primary)"
      strokeWidth="1.5"
    />
    <line
      x1="142"
      y1="56"
      x2="142"
      y2="24"
      stroke="var(--color-primary)"
      strokeWidth="1.5"
    />
    {/* Double-headed dimension arrow */}
    <line
      x1="40"
      y1="32"
      x2="140"
      y2="32"
      stroke="var(--color-primary)"
      strokeWidth="2"
    />
    <polyline
      points="46,28 39,32 46,36"
      fill="none"
      stroke="var(--color-primary)"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <polyline
      points="134,28 141,32 134,36"
      fill="none"
      stroke="var(--color-primary)"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Live calibrated label */}
    <text
      x="90"
      y="21"
      textAnchor="middle"
      fontSize="11.5"
      fontWeight="700"
      fill="var(--color-primary)"
    >
      42.0 mm
    </text>
    {/* Parametric endpoint handles */}
    <circle
      cx="38"
      cy="56"
      r="4"
      fill="var(--island-bg-color)"
      stroke="var(--color-primary)"
      strokeWidth="2"
    />
    <circle
      cx="142"
      cy="56"
      r="4"
      fill="var(--island-bg-color)"
      stroke="var(--color-primary)"
      strokeWidth="2"
    />
  </svg>
);

const BakedDimensionSvg = () => (
  <svg
    className="engineering-export-compat__svg"
    viewBox="0 0 180 84"
    role="img"
    aria-label="Baked grouped primitives in standard Excalidraw"
  >
    {/* Dashed group bounding box showing decomposed primitives */}
    <rect
      x="20"
      y="7"
      width="140"
      height="55"
      rx="5"
      fill="none"
      stroke="currentColor"
      strokeOpacity="0.45"
      strokeWidth="1.25"
      strokeDasharray="4 3"
    />
    {/* 2 witness line primitives */}
    <line
      x1="38"
      y1="54"
      x2="38"
      y2="24"
      stroke="currentColor"
      strokeWidth="1.5"
    />
    <line
      x1="142"
      y1="54"
      x2="142"
      y2="24"
      stroke="currentColor"
      strokeWidth="1.5"
    />
    {/* Standard arrow primitive */}
    <line
      x1="40"
      y1="32"
      x2="140"
      y2="32"
      stroke="currentColor"
      strokeWidth="1.75"
    />
    <polyline
      points="46,28 39,32 46,36"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <polyline
      points="134,28 141,32 134,36"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Standard text primitive */}
    <text
      x="90"
      y="21"
      textAnchor="middle"
      fontSize="11.5"
      fontWeight="600"
      fill="currentColor"
    >
      42.0 mm
    </text>
    {/* Decomposition caption inside diagram */}
    <text
      x="90"
      y="75"
      textAnchor="middle"
      fontSize="9"
      fontWeight="500"
      fill="currentColor"
      fillOpacity="0.72"
    >
      Group: 2 lines + arrow + text
    </text>
  </svg>
);

export const ExportCompatDiagram = () => {
  return (
    <section
      className="engineering-export-compat"
      data-testid="engineering-export-compat"
      aria-label="Excalidraw file compatibility"
    >
      <div className="engineering-export-compat__header">
        <h3 className="engineering-export-compat__heading">
          Excalidraw file compatibility
        </h3>
        <p className="engineering-export-compat__subtitle">
          Saved <code>.excalidraw</code> files open in standard Excalidraw.
          Engineering-only objects bake into native primitives and restore as
          live objects when reopened in <strong>eng-excalidraw</strong>.
        </p>
      </div>

      <div className="engineering-export-compat__rows">
        <div className="engineering-export-compat__row">
          <div className="engineering-export-compat__row-head">
            <span className="engineering-export-compat__badge engineering-export-compat__badge--shared">
              Works in both
            </span>
            <span className="engineering-export-compat__row-title">
              Standard elements
            </span>
          </div>

          <div className="engineering-export-compat__flow">
            <div className="engineering-export-compat__tile">
              <span className="engineering-export-compat__tile-env">
                eng-excalidraw
              </span>
              <SharedSquareSvg ariaLabel="Square with text in eng-excalidraw" />
              <span className="engineering-export-compat__tile-caption">
                Rectangle + text
              </span>
            </div>

            <div className="engineering-export-compat__transition">
              <FlowArrow />
              <span className="engineering-export-compat__transition-label">
                Saved as-is
              </span>
            </div>

            <div className="engineering-export-compat__tile">
              <span className="engineering-export-compat__tile-env">
                Standard Excalidraw
              </span>
              <SharedSquareSvg ariaLabel="Square with text in standard Excalidraw" />
              <span className="engineering-export-compat__tile-caption">
                Identical &amp; editable
              </span>
            </div>
          </div>

          <p className="engineering-export-compat__row-note">
            Shapes, text, arrows, symbols, callouts, and balloons stay natively
            editable in both.
          </p>
        </div>

        <div className="engineering-export-compat__row">
          <div className="engineering-export-compat__row-head">
            <span className="engineering-export-compat__badge engineering-export-compat__badge--eng">
              eng-excalidraw only
            </span>
            <span className="engineering-export-compat__row-title">
              Parametric &amp; engineering objects
            </span>
          </div>

          <div className="engineering-export-compat__flow">
            <div className="engineering-export-compat__tile">
              <span className="engineering-export-compat__tile-env">
                eng-excalidraw
              </span>
              <LiveDimensionSvg />
              <span className="engineering-export-compat__tile-caption">
                1 live dimension
              </span>
            </div>

            <div className="engineering-export-compat__transition">
              <FlowArrow />
              <span className="engineering-export-compat__transition-label">
                Baked on export
              </span>
              <span className="engineering-export-compat__transition-sub">
                ↺ Restored on reopen
              </span>
            </div>

            <div className="engineering-export-compat__tile">
              <span className="engineering-export-compat__tile-env">
                Standard Excalidraw
              </span>
              <BakedDimensionSvg />
              <span className="engineering-export-compat__tile-caption">
                Grouped lines, arrow &amp; text
              </span>
            </div>
          </div>

          <p className="engineering-export-compat__row-note">
            Dimensions, center/phantom strokes, and arch ticks bake into
            standard primitives so they render cleanly in regular Excalidraw,
            while preserving live metadata for reopening here.
          </p>
        </div>
      </div>

      <p
        className="engineering-export-compat__caveat"
        data-testid="engineering-export-compat-caveat"
      >
        <strong>Round-trip note:</strong> Reopening a saved{" "}
        <code>.excalidraw</code> file directly in{" "}
        <strong>eng-excalidraw</strong> is lossless. If you edit and re-save it
        in standard Excalidraw, changes to baked engineering objects won&apos;t
        sync back (reopening restores the original live snapshot unless the
        baked group is ungrouped or deleted), and drawing-level engineering
        settings (scale, grid mode, and balloon counter/style) will be dropped.
      </p>
    </section>
  );
};
