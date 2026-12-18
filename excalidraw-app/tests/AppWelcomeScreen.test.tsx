import { Excalidraw } from "@excalidraw/excalidraw";
import {
  fireEvent,
  render,
  waitFor,
} from "@excalidraw/excalidraw/tests/test-utils";

import { AppWelcomeScreen } from "../components/AppWelcomeScreen";

const renderWelcomeScreen = () =>
  render(
    <Excalidraw>
      <AppWelcomeScreen />
    </Excalidraw>,
  );

describe("AppWelcomeScreen", () => {
  it("renders the eng-excalidraw brand with its rocket-hex logo", async () => {
    const { container } = await renderWelcomeScreen();

    const logoContainer = container.querySelector(
      ".welcome-screen-center__logo",
    );
    expect(logoContainer).not.toBeNull();
    expect(logoContainer?.textContent).toContain("eng-excalidraw");

    const svgIcon = logoContainer?.querySelector("svg.EngExcalidrawLogo-icon");
    expect(svgIcon).not.toBeNull();
    const paths = svgIcon?.querySelectorAll("path") ?? [];
    expect(paths.length).toBeGreaterThanOrEqual(18);
    paths.forEach((pathEl) => {
      expect(pathEl.getAttribute("d")?.trim().length).toBeGreaterThan(0);
    });
  });

  it("shows the attribution, local-storage and non-CAD splash copy in order", async () => {
    const { container } = await renderWelcomeScreen();

    const heading = container.querySelector(".welcome-screen-center__heading");
    expect(heading).not.toBeNull();
    const headingText = heading?.textContent ?? "";
    expect(headingText).toContain("Made by RMIT Hive for student rocketry");
    expect(headingText).toContain(
      "Your drawings are saved in your browser's storage.",
    );
    expect(
      headingText.indexOf("Made by RMIT Hive for student rocketry"),
    ).toBeLessThan(
      headingText.indexOf("Your drawings are saved in your browser's storage."),
    );
    expect(headingText).toContain(
      "Conceptual diagramming tool only — not a recommended or certified CAD tool.",
    );
  });

  it("hints at the settings sidebar until the sidebar is opened", async () => {
    const { container } = await renderWelcomeScreen();

    const topRightRegion = container.querySelector(".exc-region-top-right");
    expect(topRightRegion).not.toBeNull();
    expect(
      topRightRegion?.querySelector(".default-sidebar-trigger"),
    ).not.toBeNull();

    const sidebarHint = topRightRegion?.querySelector(
      ".welcome-screen-decor-hint--sidebar",
    );
    expect(sidebarHint).not.toBeNull();
    expect(sidebarHint?.textContent).toContain("Edit settings");
    expect(sidebarHint?.querySelector("svg")).not.toBeNull();

    const sidebarButton = topRightRegion?.querySelector(
      ".sidebar-trigger__label-element",
    );
    expect(sidebarButton).not.toBeNull();
    fireEvent.click(sidebarButton!);

    await waitFor(() => {
      expect(
        container.querySelector(".welcome-screen-decor-hint--sidebar"),
      ).toBeNull();
    });
  });
});
