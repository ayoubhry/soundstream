import { session } from 'electron';

import * as config from '@/config';
import { getEngineWindow } from '@/window-refs';

import { getActivityConfig } from './activity-store';
import { resetInnertubeClient } from './music-catalog';
import { getAuraProfile, updateAuraProfile } from './profile';
import { getSpotifyState } from './spotify';

import type {
  AuraProfileConfig,
  AuraProfilesStoreConfig,
  AuraSpotifyConfig,
  AuraStoredCookie,
  AuraUserProfile,
} from '@/config/defaults';

export interface AuraProfileSummary {
  id: string;
  displayName: string;
  subtitle: string;
  avatarDataUrl: string | null;
  avatarPresetId: string | null;
  trackCount: number;
  playlistCount: number;
  ytmConnected: boolean;
}

const DEFAULT_SPOTIFY_EMPTY: AuraSpotifyConfig = {
  clientId: '',
  accessToken: null,
  refreshToken: null,
  expiresAt: 0,
  userId: null,
  userName: null,
  userAvatar: null,
  playlists: [],
  lastSyncedAt: null,
};

function readRawStore(): AuraProfilesStoreConfig {
  const saved = config.get('auraProfiles') as
    | Partial<AuraProfilesStoreConfig>
    | undefined;
  return {
    activeProfileId: saved?.activeProfileId || '',
    profiles: Array.isArray(saved?.profiles) ? saved.profiles : [],
  };
}

function writeRawStore(store: AuraProfilesStoreConfig) {
  config.set('auraProfiles', store);
}

function getCurrentEqBass(): boolean {
  const eqCfg = config.get('plugins.equalizer') as
    | { enabled?: boolean; presets?: Record<string, boolean> }
    | undefined;
  return Boolean(eqCfg?.enabled !== false && eqCfg?.presets?.['bass-booster']);
}

function buildEmptyActivity() {
  return {
    recentHistory: [],
    favorites: [],
    playStats: {},
    localPlaylists: [],
    showRightPanel: true,
  };
}

export function ensureProfilesStore(): AuraProfilesStoreConfig {
  const store = readRawStore();
  if (store.profiles.length > 0) {
    const hasActive = store.profiles.some(
      (p) => p.id === store.activeProfileId,
    );
    if (!hasActive) {
      store.activeProfileId = store.profiles[0].id;
      writeRawStore(store);
    }
    return store;
  }

  // Seamless first-launch migration from single-profile config
  const legacyProfile = getAuraProfile();
  const legacyActivity = getActivityConfig();
  const legacySpotify = getSpotifyState();
  const firstId = legacyProfile.id || 'profile-1';

  const initial: AuraUserProfile = {
    id: firstId,
    displayName: legacyProfile.displayName || 'Ayoub',
    subtitle: legacyProfile.subtitle || 'Profil principal',
    avatarDataUrl: legacyProfile.avatarDataUrl ?? null,
    avatarPresetId: legacyProfile.avatarPresetId ?? 'obsidian',
    createdAt: Date.now(),
    activity: legacyActivity,
    spotify: legacySpotify,
    preferences: {
      bassBoostEnabled: getCurrentEqBass(),
      resumeOnStart: Boolean(config.get('options.resumeOnStart')),
      language: config.get('options.language') || 'fr',
      autoStartMiniPlayer: Boolean(
        (
          config.get('plugins.floating-mini-player') as
            | { openOnStartup?: boolean }
            | undefined
        )?.openOnStartup,
      ),
    },
  };

  const next: AuraProfilesStoreConfig = {
    activeProfileId: firstId,
    profiles: [initial],
  };
  writeRawStore(next);
  return next;
}

async function captureSessionYtmCookies(): Promise<AuraStoredCookie[]> {
  try {
    const cookies = await session.defaultSession.cookies.get({});
    return cookies
      .filter(
        (c) =>
          c.domain?.includes('youtube.com') || c.domain?.includes('google.com'),
      )
      .map((c) => ({
        name: c.name,
        value: c.value,
        domain: c.domain,
        path: c.path,
        secure: c.secure,
        httpOnly: c.httpOnly,
        expirationDate: c.expirationDate,
        sameSite: c.sameSite,
      }));
  } catch {
    return [];
  }
}

async function restoreSessionYtmCookies(
  cookiesToRestore: AuraStoredCookie[],
): Promise<void> {
  // Remove existing auth cookies while keeping consent SOCS/CONSENT if target has none
  const keepConsentFallback = cookiesToRestore.length === 0;
  const existing = await session.defaultSession.cookies.get({});

  for (const c of existing) {
    if (
      !(c.domain?.includes('youtube.com') || c.domain?.includes('google.com'))
    ) {
      continue;
    }
    if (keepConsentFallback && (c.name === 'SOCS' || c.name === 'CONSENT')) {
      continue;
    }
    const protocol = c.secure ? 'https' : 'http';
    const host = c.domain.startsWith('.') ? c.domain.slice(1) : c.domain;
    await session.defaultSession.cookies
      .remove(`${protocol}://${host}${c.path || '/'}`, c.name)
      .catch(() => {});
  }

  for (const c of cookiesToRestore) {
    const host = (c.domain || '.youtube.com').replace(/^\./, '');
    const protocol = c.secure ? 'https' : 'http';
    await session.defaultSession.cookies
      .set({
        url: `${protocol}://${host}${c.path || '/'}`,
        name: c.name,
        value: c.value,
        domain: c.domain,
        path: c.path || '/',
        secure: Boolean(c.secure),
        httpOnly: Boolean(c.httpOnly),
        expirationDate: c.expirationDate,
        sameSite: c.sameSite,
      })
      .catch(() => {});
  }
}

export async function saveActiveProfileSnapshot(
  includeCookies = false,
): Promise<AuraProfilesStoreConfig> {
  const store = ensureProfilesStore();
  const idx = store.profiles.findIndex((p) => p.id === store.activeProfileId);
  if (idx === -1) return store;

  const liveProfile = getAuraProfile();
  const liveActivity = getActivityConfig();
  const liveSpotify = getSpotifyState();
  const current = store.profiles[idx];

  const ytmCookies = includeCookies
    ? await captureSessionYtmCookies()
    : current.ytmCookies;

  const updated: AuraUserProfile = {
    ...current,
    displayName: liveProfile.displayName || current.displayName,
    subtitle: liveProfile.subtitle ?? current.subtitle,
    avatarDataUrl: liveProfile.avatarDataUrl ?? null,
    avatarPresetId:
      liveProfile.avatarPresetId ?? current.avatarPresetId ?? null,
    activity: liveActivity,
    spotify: liveSpotify,
    ytmCookies,
    preferences: {
      bassBoostEnabled: getCurrentEqBass(),
      resumeOnStart: Boolean(config.get('options.resumeOnStart')),
      language: config.get('options.language') || 'fr',
      autoStartMiniPlayer: Boolean(
        (
          config.get('plugins.floating-mini-player') as
            | { openOnStartup?: boolean }
            | undefined
        )?.openOnStartup,
      ),
    },
  };

  const nextProfiles = [...store.profiles];
  nextProfiles[idx] = updated;
  const nextStore: AuraProfilesStoreConfig = {
    ...store,
    profiles: nextProfiles,
  };
  writeRawStore(nextStore);
  return nextStore;
}

export function listProfileSummaries(): AuraProfileSummary[] {
  const store = ensureProfilesStore();
  const liveActivity = getActivityConfig();
  const liveProfile = getAuraProfile();

  return store.profiles.map((p) => {
    const isActive = p.id === store.activeProfileId;
    const act = isActive ? liveActivity : p.activity;
    const sp = isActive ? getSpotifyState() : p.spotify;
    const hasYtmCookie = Boolean(
      p.ytmCookies?.some(
        (c) => c.name === '__Secure-3PSID' || c.name === 'SAPISID',
      ),
    );
    return {
      id: p.id,
      displayName: isActive ? liveProfile.displayName : p.displayName,
      subtitle:
        (isActive ? liveProfile.subtitle : p.subtitle) || 'Profil local',
      avatarDataUrl: isActive ? liveProfile.avatarDataUrl : p.avatarDataUrl,
      avatarPresetId:
        (isActive ? liveProfile.avatarPresetId : p.avatarPresetId) ??
        'obsidian',
      trackCount: act.recentHistory?.length ?? 0,
      playlistCount:
        (act.localPlaylists?.length ?? 0) + (sp.playlists?.length ?? 0),
      ytmConnected: hasYtmCookie,
    };
  });
}

export async function switchActiveProfile(
  targetProfileId: string,
): Promise<boolean> {
  const store = await saveActiveProfileSnapshot(true);
  if (store.activeProfileId === targetProfileId) {
    return true;
  }

  const target = store.profiles.find((p) => p.id === targetProfileId);
  if (!target) return false;

  // Apply active profile metadata & isolated stores
  const nextLegacyProfile: AuraProfileConfig = {
    id: target.id,
    displayName: target.displayName,
    subtitle: target.subtitle ?? 'Profil local',
    badge: '',
    avatarDataUrl: target.avatarDataUrl ?? null,
    avatarPresetId: target.avatarPresetId ?? 'obsidian',
    accentColor: '#f5f5f7',
    secondaryColor: '#9a9aa6',
  };

  config.set('auraProfile', nextLegacyProfile);
  config.set('auraActivity', {
    ...buildEmptyActivity(),
    ...(target.activity ?? {}),
  });
  config.set('auraSpotify', {
    ...DEFAULT_SPOTIFY_EMPTY,
    ...(target.spotify ?? {}),
  });

  if (target.preferences) {
    if (typeof target.preferences.resumeOnStart === 'boolean') {
      config.set('options.resumeOnStart', target.preferences.resumeOnStart);
    }
    if (typeof target.preferences.bassBoostEnabled === 'boolean') {
      const eqCfg =
        (config.get('plugins.equalizer') as {
          presets?: Record<string, boolean>;
        }) ?? {};
      config.setPartial('plugins.equalizer', {
        enabled: true,
        presets: {
          ...(eqCfg.presets ?? {}),
          'bass-booster': target.preferences.bassBoostEnabled,
        },
      });
    }
  }

  writeRawStore({
    ...store,
    activeProfileId: target.id,
  });

  await restoreSessionYtmCookies(target.ytmCookies ?? []);
  resetInnertubeClient();

  const engine = getEngineWindow();
  if (engine && !engine.isDestroyed()) {
    engine.webContents
      .loadURL('https://music.\u0079\u006f\u0075\u0074\u0075\u0062\u0065.com/')
      .catch(() => {});
  }

  return true;
}

export async function createUserProfile(input: {
  displayName: string;
  subtitle?: string;
  avatarDataUrl?: string | null;
  avatarPresetId?: string | null;
  bassBoostEnabled?: boolean;
}): Promise<AuraProfileSummary> {
  const store = await saveActiveProfileSnapshot(true);
  const id = `profile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
  const cleanName = input.displayName.trim().slice(0, 32) || 'Nouveau profil';

  const nextProfile: AuraUserProfile = {
    id,
    displayName: cleanName,
    subtitle: input.subtitle?.trim().slice(0, 48) || 'Profil Soundstream',
    avatarDataUrl: input.avatarDataUrl ?? null,
    avatarPresetId: input.avatarPresetId ?? 'slate',
    createdAt: Date.now(),
    activity: buildEmptyActivity(),
    spotify: { ...DEFAULT_SPOTIFY_EMPTY },
    ytmCookies: [],
    preferences: {
      bassBoostEnabled: Boolean(input.bassBoostEnabled),
      resumeOnStart: true,
      language: config.get('options.language') || 'fr',
      autoStartMiniPlayer: false,
    },
  };

  writeRawStore({
    ...store,
    profiles: [...store.profiles, nextProfile],
  });

  return {
    id: nextProfile.id,
    displayName: nextProfile.displayName,
    subtitle: nextProfile.subtitle || 'Profil Soundstream',
    avatarDataUrl: nextProfile.avatarDataUrl,
    avatarPresetId: nextProfile.avatarPresetId ?? 'slate',
    trackCount: 0,
    playlistCount: 0,
    ytmConnected: false,
  };
}

export async function updateUserProfileById(
  id: string,
  patch: {
    displayName?: string;
    subtitle?: string;
    avatarDataUrl?: string | null;
    avatarPresetId?: string | null;
  },
): Promise<boolean> {
  const store = await saveActiveProfileSnapshot(false);
  const idx = store.profiles.findIndex((p) => p.id === id);
  if (idx === -1) return false;

  const existing = store.profiles[idx];
  const updated: AuraUserProfile = {
    ...existing,
    displayName:
      typeof patch.displayName === 'string' && patch.displayName.trim()
        ? patch.displayName.trim().slice(0, 32)
        : existing.displayName,
    subtitle:
      typeof patch.subtitle === 'string'
        ? patch.subtitle.trim().slice(0, 48)
        : existing.subtitle,
    avatarDataUrl:
      patch.avatarDataUrl !== undefined
        ? patch.avatarDataUrl
        : existing.avatarDataUrl,
    avatarPresetId:
      patch.avatarPresetId !== undefined
        ? patch.avatarPresetId
        : existing.avatarPresetId,
  };

  const nextProfiles = [...store.profiles];
  nextProfiles[idx] = updated;
  writeRawStore({
    ...store,
    profiles: nextProfiles,
  });

  if (store.activeProfileId === id) {
    updateAuraProfile({
      id,
      displayName: updated.displayName,
      subtitle: updated.subtitle,
      avatarDataUrl: updated.avatarDataUrl,
      avatarPresetId: updated.avatarPresetId,
      badge: '',
    });
  }
  return true;
}

export async function deleteUserProfileById(id: string): Promise<boolean> {
  const store = await saveActiveProfileSnapshot(false);
  if (store.profiles.length <= 1) {
    return false;
  }
  const filtered = store.profiles.filter((p) => p.id !== id);
  if (filtered.length === store.profiles.length) return false;

  const wasActive = store.activeProfileId === id;
  writeRawStore({
    ...store,
    profiles: filtered,
  });

  if (wasActive) {
    await switchActiveProfile(filtered[0].id);
  }
  return true;
}
