export interface AboutStrings {
  windowTitle: string;
  tagline: string;
  badgeDesktop: string;
  sectionHighlights: string;
  highlightPluginsTitle: string;
  highlightPluginsDesc: string;
  highlightMiniTitle: string;
  highlightMiniDesc: string;
  highlightThemeTitle: string;
  highlightThemeDesc: string;
  sectionSystem: string;
  labelVersion: string;
  labelElectron: string;
  labelChromium: string;
  labelNode: string;
  labelOs: string;
  labelPlugins: string;
  pluginsActiveCount: string;
  credits: string;
  copyDetails: string;
  copied: string;
  openConfig: string;
  close: string;
}

export interface AboutInfo {
  appName: string;
  version: string;
  electronVersion: string;
  chromeVersion: string;
  nodeVersion: string;
  platformLabel: string;
  configDir: string;
  activePluginCount: number;
  activePlugins: string[];
  iconDataUrl: string;
  strings: AboutStrings;
}

export interface AboutApi {
  getInfo: () => Promise<AboutInfo>;
  copyDetails: (text: string) => void;
  openConfigDir: () => void;
  closeWindow: () => void;
}

declare global {
  interface Window {
    aboutApi: AboutApi;
  }
}
