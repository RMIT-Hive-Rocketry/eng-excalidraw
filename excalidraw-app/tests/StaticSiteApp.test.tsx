import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@excalidraw/excalidraw/tests/test-utils";

import ExcalidrawApp from "../App";

describe("Static-site deployment configuration", () => {
  it("removes live collaboration, backend/cloud export, Excalidraw+ promos, and hosted AI while preserving local exports and Mermaid", async () => {
    const { container } = await render(<ExcalidrawApp />);

    // No live collaboration trigger, Excalidraw+ banner/links, or EncryptedIcon
    expect(screen.queryByTestId("collab-button")).toBeNull();
    expect(screen.queryByText(/Live collaboration/i)).toBeNull();
    expect(screen.queryByText(/Excalidraw\+/i)).toBeNull();
    expect(screen.queryByText(/Sign up/i)).toBeNull();
    expect(
      container.querySelector('a[href*="plus.excalidraw.com"]'),
    ).toBeNull();
    expect(container.querySelector(".encrypted-icon")).toBeNull();

    // Main menu preserves local Open, Save to..., and Export image... without collab or Excalidraw+
    fireEvent.click(screen.getByTestId("main-menu-trigger"));
    expect(screen.getByTestId("load-button")).toBeTruthy();
    expect(screen.getByTestId("json-export-button")).toBeTruthy();
    expect(screen.getByTestId("image-export-button")).toBeTruthy();
    expect(screen.queryByTestId("collab-button")).toBeNull();
    expect(screen.queryByText(/Live collaboration/i)).toBeNull();
    expect(screen.queryByText(/Excalidraw\+/i)).toBeNull();
    expect(screen.queryByText(/Sign up/i)).toBeNull();

    // Save/Export dialog shows only local "Save to disk", never "Shareable link" or "Excalidraw+"
    fireEvent.click(screen.getByTestId("json-export-button"));
    expect(screen.getByText(/Save to disk/i)).toBeTruthy();
    expect(screen.queryByText(/Shareable link/i)).toBeNull();
    expect(screen.queryByText(/Excalidraw\+/i)).toBeNull();
    fireEvent.keyDown(document, { key: "Escape" });

    // Library sidebar renders cleanly without Excalidraw+ Comments/Presentation promo tabs
    const sidebarTrigger = container.querySelector(
      ".default-sidebar-trigger",
    ) as HTMLElement | null;
    expect(sidebarTrigger).not.toBeNull();
    fireEvent.click(sidebarTrigger!);
    await waitFor(() => {
      expect(
        container.querySelector('[data-testid="sidebar-trigger-comments"]'),
      ).toBeNull();
      expect(
        container.querySelector('[data-testid="sidebar-trigger-presentation"]'),
      ).toBeNull();
      expect(screen.queryByText(/Make comments with Excalidraw\+/i)).toBeNull();
      expect(
        screen.queryByText(/Create presentation with Excalidraw\+/i),
      ).toBeNull();
    });

    // Extra tools dropdown hides AI endpoints while keeping client-side Mermaid to Excalidraw
    const extraToolsTrigger = container.querySelector(
      ".App-toolbar__extra-tools-trigger",
    ) as HTMLElement | null;
    expect(extraToolsTrigger).not.toBeNull();
    fireEvent.click(extraToolsTrigger!);
    expect(screen.queryByTestId("toolbar-magicframe")).toBeNull();
    expect(screen.queryByText(/Text to diagram/i)).toBeNull();
    expect(screen.getByText(/Mermaid to Excalidraw/i)).toBeTruthy();
  });
});
