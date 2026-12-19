export interface WindowSizeConfig {
  width: number;
  height: number;
}

export interface WindowPositionConfig {
  x: number;
  y: number;
}

export interface AuraProfileConfig {
  id?: string;
  displayName: string;
  subtitle?: string;
  badge: string;
  avatarDataUrl: string | null;
  avatarPresetId?: string | null;
  accentColor: string;
  secondaryColor: string;
}

export interface AuraTrackPlayStat {
  track: AuraTrackRef;
  count: number;
  lastPlayedAt: number;
}

export interface AuraLocalPlaylist {
  id: string;
  title: string;
  description?: string;
  thumbnail: string | null;
  tracks: AuraTrackRef[];
  createdAt: number;
}

export interface AuraStoredCookie {
  name: string;
  value: string;
  domain?: string;
  path?: string;
  secure?: boolean;
  httpOnly?: boolean;
  expirationDate?: number;
  sameSite?: 'unspecified' | 'no_restriction' | 'lax' | 'strict';
}

export interface AuraSpotifyPlaylist {
  id: string;
  name: string;
  description: string;
  image: string | null;
  owner: string;
  trackCount: number;
}

export interface AuraSpotifyConfig {
  clientId: string;
  accessToken: string | null;
  refreshToken: string | null;
  expiresAt: number;
  userId: string | null;
  userName: string | null;
  userAvatar: string | null;
  playlists: AuraSpotifyPlaylist[];
  lastSyncedAt: number | null;
}

export interface AuraTrackRef {
  id: string;
  title: string;
  artist: string;
  album?: string | null;
  thumbnail: string | null;
  durationSeconds?: number;
  source?: 'ytm' | 'spotify';
  playedAt?: number;
}

export interface AuraActivityConfig {
  recentHistory: AuraTrackRef[];
  favorites: AuraTrackRef[];
  playStats?: Record<string, AuraTrackPlayStat>;
  localPlaylists?: AuraLocalPlaylist[];
  showRightPanel: boolean;
}

export interface AuraUserProfile {
  id: string;
  displayName: string;
  subtitle?: string;
  avatarDataUrl: string | null;
  avatarPresetId?: string | null;
  createdAt: number;
  activity: AuraActivityConfig;
  spotify: AuraSpotifyConfig;
  ytmCookies?: AuraStoredCookie[];
  preferences?: {
    bassBoostEnabled?: boolean;
    resumeOnStart?: boolean;
    language?: string;
    autoStartMiniPlayer?: boolean;
  };
}

export interface AuraProfilesStoreConfig {
  activeProfileId: string;
  profiles: AuraUserProfile[];
}

export interface AuraShareConfig {
  pagesBaseUrl: string;
  githubRepo: string;
}

export interface DefaultConfig {
  'window-size': WindowSizeConfig;
  'window-maximized': boolean;
  'window-position': WindowPositionConfig;
  'url': string;
  'auraProfile': AuraProfileConfig;
  'auraProfiles': AuraProfilesStoreConfig;
  'auraSpotify': AuraSpotifyConfig;
  'auraActivity': AuraActivityConfig;
  'auraShare': AuraShareConfig;
  'options': {
    language?: string;
    tray: boolean;
    appVisible: boolean;
    autoUpdates: boolean;
    alwaysOnTop: boolean;
    hideMenu: boolean;
    hideMenuWarned: boolean;
    startAtLogin: boolean;
    disableHardwareAcceleration: boolean;
    removeUpgradeButton: boolean;
    restartOnConfigChanges: boolean;
    trayClickPlayPause: boolean;
    autoResetAppCache: boolean;
    resumeOnStart: boolean;
    likeButtons: string;
    swapLikeButtonsOrder: boolean;
    proxy: string;
    startingPage: string;
    overrideUserAgent: boolean;
    usePodcastParticipantAsArtist: boolean;
    themes: string[];
    customWindowTitle?: string;
  };
  'plugins': Record<string, unknown>;
}

export const defaultConfig: DefaultConfig = {
  'window-size': {
    width: 1280,
    height: 780,
  },
  'window-maximized': false,
  'window-position': {
    x: -1,
    y: -1,
  },
  'url': 'https://music.\u0079\u006f\u0075\u0074\u0075\u0062\u0065.com',
  'auraProfile': {
    id: 'profile-1',
    displayName: 'Ayoub',
    subtitle: 'Profil local',
    badge: '',
    avatarDataUrl: null,
    avatarPresetId: 'obsidian',
    accentColor: '#f5f5f7',
    secondaryColor: '#9a9aa6',
  },
  'auraProfiles': {
    activeProfileId: '',
    profiles: [],
  },
  'auraSpotify': {
    clientId: '',
    accessToken: null,
    refreshToken: null,
    expiresAt: 0,
    userId: null,
    userName: null,
    userAvatar: null,
    playlists: [],
    lastSyncedAt: null,
  },
  'auraActivity': {
    recentHistory: [],
    favorites: [],
    showRightPanel: true,
  },
  'auraShare': {
    pagesBaseUrl: 'https://ayoub.github.io/Soundstream/',
    githubRepo: 'ayoub/Soundstream',
  },
  'options': {
    tray: true,
    appVisible: true,
    autoUpdates: false,
    alwaysOnTop: false,
    hideMenu: false,
    hideMenuWarned: false,
    startAtLogin: false,
    disableHardwareAcceleration: false,
    removeUpgradeButton: true,
    restartOnConfigChanges: false,
    trayClickPlayPause: false,
    autoResetAppCache: false,
    resumeOnStart: true,
    likeButtons: '',
    swapLikeButtonsOrder: false,
    proxy: '',
    startingPage: '',
    overrideUserAgent: false,
    usePodcastParticipantAsArtist: false,
    themes: [],
  },
  'plugins': {},
};
