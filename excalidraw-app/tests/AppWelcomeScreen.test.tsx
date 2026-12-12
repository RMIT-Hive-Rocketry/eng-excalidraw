import { Excalidraw } from "@excalidraw/excalidraw";
import { render } from "@excalidraw/excalidraw/tests/test-utils";

import { AppWelcomeScreen } from "../components/AppWelcomeScreen";

describe("AppWelcomeScreen", () => {
  it("renders the Excalidraw-styled rocket-hex icon and eng-excalidraw splash text", async () => {
    const { container } = await render(
      <Excalidraw>
        <AppWelcomeScreen
          onCollabDialogOpen={() => {}}
          isCollabEnabled={false}
        />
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
  });
});
