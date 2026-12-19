import type { BrowserWindow } from 'electron';

let appWindow: BrowserWindow | null = null;
let engineWindow: BrowserWindow | null = null;

export function setAppWindow(win: BrowserWindow | null) {
  appWindow = win;
}

export function getAppWindow(): BrowserWindow | null {
  return appWindow && !appWindow.isDestroyed() ? appWindow : null;
}

export function setEngineWindow(win: BrowserWindow | null) {
  engineWindow = win;
}

export function getEngineWindow(): BrowserWindow | null {
  return engineWindow && !engineWindow.isDestroyed() ? engineWindow : null;
}
