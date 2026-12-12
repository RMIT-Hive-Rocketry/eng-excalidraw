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

    expect(screen.queryByText(/Live collaboration/i)).toBeNull();
    expect(screen.queryByText(/Sign up/i)).toBeNull();
    expect(screen.queryByText(/Excalidraw\+/i)).toBeNull();
  });
});
