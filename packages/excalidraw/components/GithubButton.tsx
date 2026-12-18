import { GithubIcon } from "./icons";
import { Tooltip } from "./Tooltip";

export const GITHUB_REPO_URL =
  "https://github.com/RMIT-Hive-Rocketry/eng-excalidraw";

export const GithubButton = () => (
  <Tooltip label="GitHub" delay position="top" className="github-icon-wrapper">
    <a
      className="github-icon"
      href={GITHUB_REPO_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="GitHub"
    >
      {GithubIcon}
    </a>
  </Tooltip>
);
