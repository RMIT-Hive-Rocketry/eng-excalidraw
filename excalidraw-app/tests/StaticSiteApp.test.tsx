import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@excalidraw/excalidraw/tests/test-utils";

import ExcalidrawApp from "../App";

describe("Static-site deployment configuration", () => {
  it("hides live collaboration and Excalidraw+ promos from the editor chrome", async () => {
    const { container } = await render(<ExcalidrawApp />);

    expect(screen.queryByTestId("collab-button")).toBeNull();
    expect(screen.queryByText(/Live collaboration/i)).toBeNull();
    expect(screen.queryByText(/Excalidraw\+/i)).toBeNull();
    expect(screen.queryByText(/Sign up/i)).toBeNull();
    expect(
      container.querySelector('a[href*="plus.excalidraw.com"]'),
    ).toBeNull();
    expect(container.querySelector(".encrypted-icon")).toBeNull();
  });

  it("offers only local Open, Save to... and Export image... in the main menu", async () => {
    await render(<ExcalidrawApp />);

    fireEvent.click(screen.getByTestId("main-menu-trigger"));

    expect(screen.getByTestId("load-button")).toBeTruthy();
    expect(screen.getByTestId("json-export-button")).toBeTruthy();
    expect(screen.getByTestId("image-export-button")).toBeTruthy();
    expect(screen.queryByTestId("collab-button")).toBeNull();
    expect(screen.queryByText(/Live collaboration/i)).toBeNull();
    expect(screen.queryByText(/Excalidraw\+/i)).toBeNull();
    expect(screen.queryByText(/Sign up/i)).toBeNull();
  });

  it("offers only Save to disk in the save dialog, never a shareable link", async () => {
    await render(<ExcalidrawApp />);

    fireEvent.click(screen.getByTestId("main-menu-trigger"));
    fireEvent.click(screen.getByTestId("json-export-button"));

    expect(screen.getByText(/Save to disk/i)).toBeTruthy();
    expect(screen.queryByText(/Shareable link/i)).toBeNull();
    expect(screen.queryByText(/Excalidraw\+/i)).toBeNull();
  });

  it("renders the sidebar without Excalidraw+ comment or presentation tabs", async () => {
    const { container } = await render(<ExcalidrawApp />);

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
  });

  it("hides hosted AI tools while keeping client-side Mermaid to Excalidraw", async () => {
    const { container } = await render(<ExcalidrawApp />);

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
