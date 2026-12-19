import os from 'node:os';
import path from 'node:path';

import {
  app,
  BrowserWindow,
  clipboard,
  ipcMain,
  nativeImage,
  shell,
} from 'electron';
import is from 'electron-is';
import { allPlugins } from 'virtual:plugins';

import * as config from '@/config';
import { APPLICATION_NAME, t } from '@/i18n';

import packageJson from '../../package.json';

import type { AboutInfo, AboutStrings } from './types';

let aboutWindow: BrowserWindow | null = null;
let ipcRegistered = false;

function getAboutStrings(): AboutStrings {
  return {
    windowTitle: t('main.menu.about-app', {
      applicationName: APPLICATION_NAME,
    }),
    tagline: t('main.about-window.tagline'),
    badgeDesktop: t('main.about-window.badge-desktop'),
    sectionHighlights: t('main.about-window.section-highlights'),
    highlightPluginsTitle: t('main.about-window.highlights.plugins-title'),
    highlightPluginsDesc: t('main.about-window.highlights.plugins-desc'),
    highlightMiniTitle: t('main.about-window.highlights.mini-title'),
    highlightMiniDesc: t('main.about-window.highlights.mini-desc'),
    highlightThemeTitle: t('main.about-window.highlights.theme-title'),
    highlightThemeDesc: t('main.about-window.highlights.theme-desc'),
    sectionSystem: t('main.about-window.section-system'),
    labelVersion: t('main.about-window.labels.version'),
    labelElectron: 'Electron',
    labelChromium: 'Chromium',
    labelNode: 'Node.js',
    labelOs: t('main.about-window.labels.os'),
    labelPlugins: t('main.about-window.labels.plugins'),
    pluginsActiveCount: t('main.about-window.plugins-active', {
      count: '{count}',
    }),
    credits: t('main.about-window.credits'),
    copyDetails: t('main.about-window.buttons.copy'),
    copied: t('main.about-window.buttons.copied'),
    openConfig: t('main.about-window.buttons.open-config'),
    close: t('main.about-window.buttons.close'),
  };
}

function getPlatformLabel(): string {
  if (is.windows()) {
    return `Windows (${os.arch()})`;
  }
  if (is.macOS()) {
    return `macOS ${os.release()} (${os.arch()})`;
  }
  return `${os.type()} ${os.release()} (${os.arch()})`;
}

async function buildAboutInfo(): Promise<AboutInfo> {
  const pluginsMap = await allPlugins();
  const activePlugins: string[] = [];

  for (const [id, plugin] of Object.entries(pluginsMap)) {
    if (await config.plugins.isEnabled(id)) {
      activePlugins.push(plugin?.name?.() ?? id);
    }
  }

  const iconPath = path.join(app.getAppPath(), 'assets', 'icon.png');
  const iconImage = nativeImage.createFromPath(iconPath);
  const iconDataUrl = iconImage.isEmpty() ? '' : iconImage.toDataURL();

  return {
    appName: APPLICATION_NAME,
    version: packageJson.version,
    electronVersion: process.versions.electron,
    chromeVersion: process.versions.chrome,
    nodeVersion: process.versions.node,
    platformLabel: getPlatformLabel(),
    configDir: app.getPath('userData'),
    activePluginCount: activePlugins.length,
    activePlugins,
    iconDataUrl,
    strings: getAboutStrings(),
  };
}

function registerAboutIpc() {
  if (ipcRegistered) return;
  ipcRegistered = true;

  ipcMain.handle('about:get-info', () => buildAboutInfo());

  ipcMain.on('about:copy-details', (_event, text: string) => {
    if (typeof text === 'string' && text.trim()) {
      clipboard.writeText(text);
    }
  });

  ipcMain.on('about:open-config-dir', () => {
    shell.openPath(app.getPath('userData'));
  });

  ipcMain.on('about:close', () => {
    if (aboutWindow && !aboutWindow.isDestroyed()) {
      aboutWindow.close();
    }
  });
}

export async function showAboutWindow(parentWin?: BrowserWindow | null) {
  registerAboutIpc();

  if (aboutWindow && !aboutWindow.isDestroyed()) {
    if (aboutWindow.isMinimized()) aboutWindow.restore();
    aboutWindow.show();
    aboutWindow.focus();
    return;
  }

  const iconPath = is.windows()
    ? path.join(app.getAppPath(), 'assets/generated/icons/win/icon.ico')
    : path.join(app.getAppPath(), 'assets/icon.png');

  const hasValidParent = Boolean(
    parentWin && !parentWin.isDestroyed() && parentWin.isVisible(),
  );

  const width = 540;
  const height = 648;

  let windowX: number | undefined;
  let windowY: number | undefined;
  if (hasValidParent && parentWin) {
    const bounds = parentWin.getBounds();
    windowX = Math.round(bounds.x + ((bounds.width - width) / 2));
    windowY = Math.round(bounds.y + ((bounds.height - height) / 2));
  }

  const win = new BrowserWindow({
    width,
    height,
    ...(windowX !== undefined && windowY !== undefined
      ? { x: windowX, y: windowY }
      : { center: true }),
    ...(hasValidParent && parentWin ? { parent: parentWin } : {}),
    title: t('main.menu.about-app', { applicationName: APPLICATION_NAME }),
    frame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: false,
    show: false,
    backgroundColor: '#160d20',
    icon: iconPath,
    webPreferences: {
      contextIsolation: true,
      sandbox: false,
      preload: path.join(__dirname, '..', 'about', 'about-preload.cjs'),
    },
  });

  win.setMenu(null);

  win.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'Escape') {
      event.preventDefault();
      win.close();
    }
  });

  win.on('closed', () => {
    aboutWindow = null;
  });

  aboutWindow = win;

  const aboutHtmlPath = path.join(__dirname, '..', 'about', 'index.html');
  await win.loadFile(aboutHtmlPath);
  if (!win.isDestroyed()) {
    win.show();
    win.focus();
  }
}
