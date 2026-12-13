import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { FloatingStatusStack } from "./FloatingStatusStack";

const rect = (
  left: number,
  top: number,
  width: number,
  height: number,
): DOMRect =>
  ({
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
    toJSON: () => ({}),
  } as DOMRect);

const renderStack = (options: {
  withStatusBar: boolean;
  statusBarStyle?: React.CSSProperties;
  regionsWidth?: number;
  statusBarTop?: number;
}) => {
  const {
    withStatusBar,
    statusBarStyle,
    regionsWidth = 1400,
    statusBarTop = 744,
  } = options;

  const tree = (tick: number) => (
    <div className="exc-regions" data-tick={tick}>
      <footer className="exc-region-bottom">
        <div className="exc-region-bottom-left">
          <div className="exc-region-row" />
        </div>
        <div className="exc-region-bottom-center">
          {withStatusBar && (
            <div className="engineering-status-bar" style={statusBarStyle} />
          )}
        </div>
        <div className="exc-region-bottom-right">
          <div className="exc-region-row" />
        </div>
      </footer>
      <FloatingStatusStack>
        <div className="Toast">Warning message</div>
      </FloatingStatusStack>
    </div>
  );

  const utils = render(tree(0));
  const { container, rerender } = utils;

  const regions = container.querySelector<HTMLElement>(".exc-regions")!;
  const band = container.querySelector<HTMLElement>(".exc-region-bottom")!;
  const leftRow = container.querySelector<HTMLElement>(
    ".exc-region-bottom-left > *",
  )!;
  const rightRow = container.querySelector<HTMLElement>(
    ".exc-region-bottom-right > *",
  )!;
  const statusBar = container.querySelector<HTMLElement>(
    ".engineering-status-bar",
  );
  const stack = container.querySelector<HTMLElement>(".floating-status-stack")!;
  const toast = container.querySelector<HTMLElement>(".Toast")!;

  regions.getBoundingClientRect = () => rect(0, 0, regionsWidth, 800);
  band.getBoundingClientRect = () => rect(0, 748, regionsWidth, 36);
  leftRow.getBoundingClientRect = () => rect(16, 748, 180, 36);
  rightRow.getBoundingClientRect = () => rect(regionsWidth - 52, 748, 36, 36);
  if (statusBar) {
    statusBar.getBoundingClientRect = () =>
      rect(220, statusBarTop, 640, 784 - statusBarTop);
  }
  toast.getBoundingClientRect = () => rect(0, 0, 300, 40);

  // Trigger useLayoutEffect measurement against mocked rects
  rerender(tree(1));

  return { stack, ...utils };
};

describe("FloatingStatusStack", () => {
  it("lifts above visible bottom-center UI even on wide desktop viewports so only the canvas sits behind it", () => {
    const { stack } = renderStack({
      withStatusBar: true,
      regionsWidth: 1400,
      statusBarTop: 744,
    });

    // Should clear above min(bandBox.top=748, statusBarTop=744) + 8px gap => 800 - 744 + 8 = 64px
    expect(stack.style.getPropertyValue("--exc-status-inset")).toBe("0px");
    expect(stack.style.getPropertyValue("--exc-status-bottom")).toBe("64px");
  });

  it("keeps centering inside the footer band on wide viewports when bottom-center is empty or hidden", () => {
    const empty = renderStack({ withStatusBar: false, regionsWidth: 1400 });
    expect(empty.stack.style.getPropertyValue("--exc-status-inset")).toBe(
      "204px",
    );
    expect(empty.stack.style.getPropertyValue("--exc-status-bottom")).toBe(
      "16px",
    );

    const hidden = renderStack({
      withStatusBar: true,
      statusBarStyle: { visibility: "hidden" },
      regionsWidth: 1400,
    });
    expect(hidden.stack.style.getPropertyValue("--exc-status-inset")).toBe(
      "204px",
    );
    expect(hidden.stack.style.getPropertyValue("--exc-status-bottom")).toBe(
      "16px",
    );
  });

  it("still lifts above the footer band when viewport space between left and right controls is too narrow", () => {
    const { stack } = renderStack({ withStatusBar: false, regionsWidth: 680 });
    expect(stack.style.getPropertyValue("--exc-status-inset")).toBe("0px");
    expect(stack.style.getPropertyValue("--exc-status-bottom")).toBe("60px");
  });
});
