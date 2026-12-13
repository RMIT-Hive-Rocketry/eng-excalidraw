import { useI18n } from "@excalidraw/excalidraw/i18n";
import { WelcomeScreen } from "@excalidraw/excalidraw/index";
import React from "react";

import { EngExcalidrawLogo } from "./EngExcalidrawLogo";

export const AppWelcomeScreen: React.FC = React.memo(() => {
  const { t } = useI18n();

  return (
    <WelcomeScreen>
      <WelcomeScreen.Hints.MenuHint>
        {t("welcomeScreen.app.menuHint")}
      </WelcomeScreen.Hints.MenuHint>
      <WelcomeScreen.Hints.SidebarHint>
        {t("welcomeScreen.app.sidebarHint")}
      </WelcomeScreen.Hints.SidebarHint>
      <WelcomeScreen.Hints.ToolbarHint />
      <WelcomeScreen.Hints.HelpHint />
      <WelcomeScreen.Center>
        <WelcomeScreen.Center.Logo>
          <EngExcalidrawLogo withText />
        </WelcomeScreen.Center.Logo>
        <WelcomeScreen.Center.Heading>
          <>
            Made by RMIT Hive for student rocketry
            <br />
            <br />
            {t("welcomeScreen.app.center_heading")}
            <br />
            {t("welcomeScreen.app.center_heading_line2")}
            <br />
            {t("welcomeScreen.app.center_heading_line3")}
            <br />
            <br />
            Conceptual diagramming tool only — not a recommended or certified
            CAD tool.
          </>
        </WelcomeScreen.Center.Heading>
        <WelcomeScreen.Center.Menu>
          <WelcomeScreen.Center.MenuItemLoadScene />
          <WelcomeScreen.Center.MenuItemHelp />
        </WelcomeScreen.Center.Menu>
      </WelcomeScreen.Center>
    </WelcomeScreen>
  );
});
