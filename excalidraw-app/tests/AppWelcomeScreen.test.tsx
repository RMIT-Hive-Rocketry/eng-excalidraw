import { Excalidraw } from "@excalidraw/excalidraw";
import { render, screen } from "@excalidraw/excalidraw/tests/test-utils";

import { AppWelcomeScreen } from "../components/AppWelcomeScreen";

describe("AppWelcomeScreen", () => {
  it("renders the Excalidraw-styled rocket-hex icon and eng-excalidraw splash text without cloud/collab links", async () => {
    const { container } = await render(
      <Excalidraw>
        <AppWelcomeScreen />
      </Excalidraw>,
    );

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

    expect(screen.queryByText(/Live collaboration/i)).toBeNull();
    expect(screen.queryByText(/Sign up/i)).toBeNull();
    expect(screen.queryByText(/Excalidraw\+/i)).toBeNull();
  });
});
