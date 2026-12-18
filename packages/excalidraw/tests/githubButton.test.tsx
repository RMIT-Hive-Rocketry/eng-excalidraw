import React from "react";
import { describe, expect, it } from "vitest";

import { Excalidraw } from "../index";
import { GITHUB_REPO_URL } from "../components/GithubButton";

import { render } from "./test-utils";

describe("GithubButton", () => {
  it("renders a GitHub repository link in the bottom-right wrapper above the help button", async () => {
    const { container } = await render(<Excalidraw />);

    const regions = container.querySelector(".exc-regions");
    expect(regions?.classList.contains("exc-regions--github")).toBe(true);

    const bottomRight = container.querySelector(".exc-region-bottom-right");
    expect(bottomRight).not.toBeNull();

    const githubLink =
      bottomRight?.querySelector<HTMLAnchorElement>(".github-icon");
    const helpButton = bottomRight?.querySelector(".help-icon");
    expect(githubLink).not.toBeNull();
    expect(helpButton).not.toBeNull();

    expect(githubLink?.tagName).toBe("A");
    expect(githubLink?.getAttribute("href")).toBe(GITHUB_REPO_URL);
    expect(githubLink?.getAttribute("target")).toBe("_blank");
    expect(githubLink?.getAttribute("rel")).toBe("noopener noreferrer");
    expect(githubLink?.getAttribute("aria-label")).toBe("GitHub");
    expect(githubLink?.querySelector("svg")).not.toBeNull();

    const githubWrapper = githubLink?.closest(".github-icon-wrapper");
    expect(githubWrapper).not.toBeNull();
    expect(githubWrapper?.parentElement).toBe(
      helpButton?.closest(".excalidraw-tooltip-wrapper")?.parentElement,
    );
  });

  it("hides the GitHub link and region modifier when default UI is disabled", async () => {
    const { container } = await render(<Excalidraw ui={false} />);

    expect(container.querySelector(".github-icon")).toBeNull();
    expect(
      container
        .querySelector(".exc-regions")
        ?.classList.contains("exc-regions--github"),
    ).toBe(false);
  });
});
