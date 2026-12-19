import { app, type BrowserWindow, dialog, nativeImage } from 'electron';

import * as config from '@/config';

import type { AuraProfileConfig } from '@/config/defaults';

const DEFAULT_PROFILE: AuraProfileConfig = {
  id: 'profile-1',
  displayName: 'Ayoub',
  subtitle: 'Profil local',
  badge: '',
  avatarDataUrl: null,
  avatarPresetId: 'obsidian',
  accentColor: '#f5f5f7',
  secondaryColor: '#9a9aa6',
};

export function getAuraProfile(): AuraProfileConfig {
  const saved = config.get('auraProfile') as
    | Partial<AuraProfileConfig>
    | undefined;
  return {
    ...DEFAULT_PROFILE,
    ...(saved ?? {}),
  };
}

export function updateAuraProfile(
  patch: Partial<AuraProfileConfig>,
): AuraProfileConfig {
  const current = getAuraProfile();
  const next: AuraProfileConfig = {
    ...current,
    ...patch,
    displayName:
      typeof patch.displayName === 'string' && patch.displayName.trim()
        ? patch.displayName.trim().slice(0, 36)
        : current.displayName,
    badge:
      typeof patch.badge === 'string' && patch.badge.trim()
        ? patch.badge.trim().slice(0, 28)
        : current.badge,
  };
  config.set('auraProfile', next);
  return next;
}

export async function pickAuraAvatarDataUrl(
  parentWin: BrowserWindow | null,
): Promise<string | null> {
  const options: Electron.OpenDialogOptions = {
    title: 'Choisir une photo de profil Soundstream',
    defaultPath: app.getPath('pictures'),
    properties: ['openFile'],
    filters: [
      {
        name: 'Images',
        extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'],
      },
    ],
  };

  const result =
    parentWin && !parentWin.isDestroyed()
      ? await dialog.showOpenDialog(parentWin, options)
      : await dialog.showOpenDialog(options);

  if (result.canceled || !result.filePaths[0]) {
    return null;
  }

  try {
    const img = nativeImage.createFromPath(result.filePaths[0]);
    if (img.isEmpty()) return null;
    const resized = img.resize({ width: 224, height: 224, quality: 'good' });
    return resized.toDataURL();
  } catch {
    return null;
  }
}

export async function pickAuraAvatar(
  parentWin: BrowserWindow | null,
): Promise<AuraProfileConfig | null> {
  const dataUrl = await pickAuraAvatarDataUrl(parentWin);
  if (!dataUrl) return null;
  return updateAuraProfile({ avatarDataUrl: dataUrl, avatarPresetId: null });
}
