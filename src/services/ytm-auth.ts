import { BrowserWindow, session } from 'electron';

import { APPLICATION_NAME } from '@/i18n';
import { getEngineWindow } from '@/window-refs';

import { resetInnertubeClient } from './music-catalog';

export interface YtmAuthStatus {
  connected: boolean;
  needsConsent: boolean;
}

const YTM_URL = 'https://music.\u0079\u006f\u0075\u0074\u0075\u0062\u0065.com/';
const GOOGLE_LOGIN_URL =
  'https://accounts.google.com/ServiceLogin?ltmpl=music&service=\u0079\u006f\u0075\u0074\u0075\u0062\u0065&continue=https%3A%2F%2Fmusic.\u0079\u006f\u0075\u0074\u0075\u0062\u0065.com%2F';

let authWin: BrowserWindow | null = null;

export async function getYtmAuthStatus(): Promise<YtmAuthStatus> {
  let connected = false;
  try {
    const cookies = await session.defaultSession.cookies.get({
      url: YTM_URL,
    });
    if (cookies.some((c) => c.name === '__Secure-3PSID' || c.name === 'SAPISID')) {
      connected = true;
    }
  } catch {
    return {
      connected: false,
      needsConsent: Boolean(
        getEngineWindow()?.webContents.getURL().includes('consent.'),
      ),
    };
  }

  const engine = getEngineWindow();
  const currentUrl =
    engine && !engine.isDestroyed() ? engine.webContents.getURL() : '';
  const needsConsent = currentUrl.includes('consent.');

  return { connected, needsConsent };
}

function openHostedYtmAuthWindow(
  targetUrl: string,
  title: string,
  parentWin: BrowserWindow | null,
  onComplete: () => void,
) {
  if (authWin && !authWin.isDestroyed()) {
    authWin.focus();
    return;
  }

  authWin = new BrowserWindow({
    width: 520,
    height: 680,
    title,
    ...(parentWin && !parentWin.isDestroyed()
      ? { parent: parentWin, modal: false }
      : {}),
    backgroundColor: '#150c20',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  authWin.setMenu(null);

  const checkDone = (navUrl: string) => {
    try {
      const parsed = new URL(navUrl);
      if (parsed.hostname === 'music.\u0079\u006f\u0075\u0074\u0075\u0062\u0065.com') {
        authWin?.close();
        const engine = getEngineWindow();
        if (engine && !engine.isDestroyed()) {
          engine.webContents.loadURL(YTM_URL).catch(() => {});
        }
        Promise.resolve(resetInnertubeClient()).finally(() => onComplete());
      }
    } catch {
      // Ignore malformed URLs
    }
  };

  authWin.webContents.on('did-navigate', (_e, navUrl) => checkDone(navUrl));
  authWin.webContents.on('did-navigate-in-page', (_e, navUrl) =>
    checkDone(navUrl),
  );
  authWin.on('closed', () => {
    authWin = null;
    resetInnertubeClient();
    onComplete();
  });

  authWin.loadURL(targetUrl).catch(() => {});
}

export function openYtmLoginWindow(
  parentWin: BrowserWindow | null,
  onComplete: () => void,
) {
  openHostedYtmAuthWindow(
    GOOGLE_LOGIN_URL,
    `Lier YouTube Music — ${APPLICATION_NAME}`,
    parentWin,
    onComplete,
  );
}

export function openYtmConsentWindow(
  parentWin: BrowserWindow | null,
  onComplete: () => void,
) {
  openHostedYtmAuthWindow(
    YTM_URL,
    `Validation lecteur audio — ${APPLICATION_NAME}`,
    parentWin,
    onComplete,
  );
}

export async function disconnectYtmAccount(): Promise<void> {
  const cookies = await session.defaultSession.cookies.get({});
  const removals: Promise<void>[] = [];
  for (const cookie of cookies) {
    if (
      cookie.domain?.includes('youtube.com') ||
      cookie.domain?.includes('google.com')
    ) {
      const protocol = cookie.secure ? 'https' : 'http';
      const host = cookie.domain.startsWith('.')
        ? cookie.domain.slice(1)
        : cookie.domain;
      removals.push(
        session.defaultSession.cookies
          .remove(`${protocol}://${host}${cookie.path}`, cookie.name)
          .catch(() => {}),
      );
    }
  }
  await Promise.all(removals);
  resetInnertubeClient();

  const engine = getEngineWindow();
  if (engine && !engine.isDestroyed()) {
    await engine.webContents.loadURL(YTM_URL).catch(() => {});
  }
}
