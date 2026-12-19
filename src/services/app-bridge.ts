import fs from 'node:fs';

import {
  app,
  type BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  Menu,
  shell,
} from 'electron';
import { allPlugins } from 'virtual:plugins';

import { showAboutWindow } from '@/about/main';
import * as config from '@/config';
import { restart } from '@/providers/app-controls';
import { changeProtocolHandler } from '@/providers/protocol-handler';
import { getSongControls } from '@/providers/song-controls';
import {
  registerCallback,
  type SongInfo,
  SongInfoEvent,
} from '@/providers/song-info';
import {
  LikeType,
  type ItemPlaylistPanelVideoRenderer,
  type VolumeState,
} from '@/types/datahost-get-state';
import { getAppWindow, getEngineWindow } from '@/window-refs';

import {
  addTrackToLocalPlaylist,
  clearHistory,
  createLocalPlaylist,
  deleteLocalPlaylist,
  getActivityConfig,
  getDownloadsFolder,
  getLocalPlaylists,
  getRepeatTracks,
  getTotalPlayCount,
  recordPlayedTrack,
  scanDownloadedAudio,
  setRightPanelVisible,
  toggleFavoriteTrack,
  type AuraDownloadItem,
} from './activity-store';
import {
  findPlayableTrack,
  getCollectionDetail,
  getExploreFeed,
  getHomeFeed,
  getTrackComments,
  getTrackLyrics,
  getTrackMetadata,
  getTrackRelated,
  getYtmLibraryPlaylists,
  searchCatalog,
} from './music-catalog';
import {
  getAuraProfile,
  pickAuraAvatar,
  pickAuraAvatarDataUrl,
  updateAuraProfile,
} from './profile';
import {
  createUserProfile,
  deleteUserProfileById,
  ensureProfilesStore,
  listProfileSummaries,
  saveActiveProfileSnapshot,
  switchActiveProfile,
  updateUserProfileById,
  type AuraProfileSummary,
} from './profiles-store';
import {
  connectSpotifyWithPkce,
  disconnectSpotify,
  getSpotifyPlaylistTracks,
  getSpotifyState,
  setSpotifyClientId,
  SPOTIFY_REDIRECT_URI,
  syncSpotifyPlaylists,
} from './spotify';
import {
  disconnectYtmAccount,
  getYtmAuthStatus,
  openYtmConsentWindow,
  openYtmLoginWindow,
  type YtmAuthStatus,
} from './ytm-auth';

import type {
  AuraLocalPlaylist,
  AuraProfileConfig,
  AuraShareConfig,
  AuraSpotifyConfig,
  AuraTrackPlayStat,
  AuraTrackRef,
} from '@/config/defaults';
import type { QueueResponse } from '@/types/music-player-desktop-internal';

export interface AppNowPlayingState {
  videoId: string;
  playlistId: string;
  title: string;
  artist: string;
  album: string | null;
  thumbnail: string | null;
  isPaused: boolean;
  duration: number;
  elapsed: number;
  likeStatus: LikeType;
  volume: number;
  isMuted: boolean;
  isFavorite: boolean;
  url: string;
}

export interface AppQueueItem {
  index: number;
  videoId: string;
  title: string;
  artist: string;
  duration: string;
  thumbnail: string | null;
  selected: boolean;
  isExplicit: boolean;
  metaText: string;
}

export interface AppPluginSummary {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  restartNeeded: boolean;
}

export interface AppMenuNode {
  label: string;
  type: 'normal' | 'separator' | 'checkbox' | 'radio' | 'submenu';
  checked?: boolean;
  commandId?: number;
  submenu?: AppMenuNode[];
}

export interface AppFullState {
  activeProfileId: string;
  profiles: AuraProfileSummary[];
  profile: AuraProfileConfig;
  spotify: AuraSpotifyConfig;
  ytm: YtmAuthStatus;
  ytmPlaylists: Array<{
    id: string;
    title: string;
    subtitle: string;
    thumbnail: string | null;
  }>;
  localPlaylists: AuraLocalPlaylist[];
  share: AuraShareConfig;
  queueSource: string;
  shuffleEnabled: boolean;
  repeatMode: 'NONE' | 'ALL' | 'ONE';
  nowPlaying: AppNowPlayingState | null;
  recentHistory: AuraTrackRef[];
  repeatTracks: AuraTrackPlayStat[];
  totalPlays: number;
  favorites: AuraTrackRef[];
  downloads: AuraDownloadItem[];
  downloadsDir: string;
  showRightPanel: boolean;
  bassBoostEnabled: boolean;
  spotifyRedirectUri: string;
  appOptions: {
    tray: boolean;
    startAtLogin: boolean;
    resumeOnStart: boolean;
    language: string;
    autoStartMiniPlayer: boolean;
  };
}

let bridgeInitialized = false;
let currentSong: SongInfo | null = null;
let currentLike: LikeType = LikeType.Indifferent;
let currentVolume = 100;
let currentMuted = false;
let currentQueue: AppQueueItem[] = [];
let currentQueueSource = 'Musique';
let currentShuffleEnabled = false;
let currentRepeatMode: 'NONE' | 'ALL' | 'ONE' = 'NONE';
let ytmPlaylistsCache: Array<{
  id: string;
  title: string;
  subtitle: string;
  thumbnail: string | null;
}> = [];
let ytmStatusCache: YtmAuthStatus = { connected: false, needsConsent: false };
let lastRecordedVideoId = '';

function getShareConfig(): AuraShareConfig {
  const saved = config.get('auraShare') as Partial<AuraShareConfig> | undefined;
  return {
    pagesBaseUrl:
      saved?.pagesBaseUrl?.trim() || 'https://ayoub.github.io/Soundstream/',
    githubRepo: saved?.githubRepo?.trim() || 'ayoub/Soundstream',
  };
}

function parseQueueResponse(queue?: QueueResponse): AppQueueItem[] {
  if (!queue?.items || !Array.isArray(queue.items)) return [];
  const list: AppQueueItem[] = [];

  for (let i = 0; i < queue.items.length; i++) {
    const raw = queue.items[i];
    const r: ItemPlaylistPanelVideoRenderer | undefined =
      raw?.playlistPanelVideoRenderer ??
      raw?.playlistPanelVideoWrapperRenderer?.primaryRenderer
        ?.playlistPanelVideoRenderer;
    if (!r) continue;

    const title =
      r.title?.runs
        ?.map((x) => x.text)
        .join('')
        .trim() || 'Sans titre';
    const artist =
      r.shortBylineText?.runs
        ?.map((x) => x.text)
        .join('')
        .trim() ||
      r.longBylineText?.runs
        ?.map((x) => x.text)
        .join('')
        .trim() ||
      '';
    const duration =
      r.lengthText?.runs
        ?.map((x) => x.text)
        .join('')
        .trim() || '';
    const thumbs = r.thumbnail?.thumbnails ?? [];
    const thumbnail = thumbs[thumbs.length - 1]?.url ?? thumbs[0]?.url ?? null;
    const rawWithBadges = r as ItemPlaylistPanelVideoRenderer & {
      badges?: Array<{
        musicInlineBadgeRenderer?: { icon?: { iconType?: string } };
      }>;
    };
    const isExplicit = Boolean(
      rawWithBadges.badges?.some((b) =>
        String(b?.musicInlineBadgeRenderer?.icon?.iconType || '')
          .toUpperCase()
          .includes('EXPLICIT'),
      ),
    );
    const longRuns =
      r.longBylineText?.runs
        ?.map((x) => x.text)
        .join('')
        .trim() || '';
    const viewMatch = longRuns.match(/\d[\d\s,.kKmM]*\s*de\s*vues?/i);
    const metaText = viewMatch ? viewMatch[0] : duration;

    list.push({
      index: i,
      videoId: r.videoId ?? '',
      title,
      artist,
      duration,
      thumbnail,
      selected: Boolean(r.selected),
      isExplicit,
      metaText,
    });
  }
  return list;
}

function buildNowPlaying(): AppNowPlayingState | null {
  if (!currentSong || (!currentSong.title && !currentSong.videoId)) {
    return null;
  }

  const activity = getActivityConfig();
  const isFavorite = activity.favorites.some(
    (f) => f.id === currentSong!.videoId,
  );

  return {
    videoId: currentSong.videoId || '',
    playlistId: currentSong.playlistId || '',
    title: currentSong.title || '',
    artist: currentSong.artist || '',
    album: currentSong.album ?? null,
    thumbnail: currentSong.imageSrc ?? null,
    isPaused: Boolean(currentSong.isPaused),
    duration: currentSong.songDuration || 0,
    elapsed: currentSong.elapsedSeconds || 0,
    likeStatus: currentLike,
    volume: currentVolume,
    isMuted: currentMuted,
    isFavorite,
    url:
      currentSong.url ||
      `https://music.\u0079\u006f\u0075\u0074\u0075\u0062\u0065.com/watch?v=${currentSong.videoId}`,
  };
}

function buildFullState(): AppFullState {
  const store = ensureProfilesStore();
  const activity = getActivityConfig();
  const eqCfg = config.get('plugins.equalizer') as
    | { enabled?: boolean; presets?: Record<string, boolean> }
    | undefined;
  const miniCfg = config.get('plugins.floating-mini-player') as
    | { openOnStartup?: boolean }
    | undefined;

  return {
    activeProfileId: store.activeProfileId,
    profiles: listProfileSummaries(),
    profile: getAuraProfile(),
    spotify: getSpotifyState(),
    ytm: ytmStatusCache,
    ytmPlaylists: ytmPlaylistsCache,
    localPlaylists: getLocalPlaylists(),
    share: getShareConfig(),
    queueSource: currentQueueSource,
    shuffleEnabled: currentShuffleEnabled,
    repeatMode: currentRepeatMode,
    nowPlaying: buildNowPlaying(),
    recentHistory: activity.recentHistory,
    repeatTracks: getRepeatTracks(20),
    totalPlays: getTotalPlayCount(),
    favorites: activity.favorites,
    downloads: scanDownloadedAudio(),
    downloadsDir: getDownloadsFolder(),
    showRightPanel: activity.showRightPanel,
    bassBoostEnabled: Boolean(
      eqCfg?.enabled !== false && eqCfg?.presets?.['bass-booster'],
    ),
    spotifyRedirectUri: SPOTIFY_REDIRECT_URI,
    appOptions: {
      tray: Boolean(config.get('options.tray')),
      startAtLogin: Boolean(config.get('options.startAtLogin')),
      resumeOnStart: Boolean(config.get('options.resumeOnStart')),
      language: config.get('options.language') || 'fr',
      autoStartMiniPlayer: Boolean(miniCfg?.openOnStartup),
    },
  };
}

function pushFullState() {
  const ui = getAppWindow();
  if (ui && !ui.isDestroyed()) {
    ui.webContents.send('app:state', buildFullState());
  }
}

function sendToast(message: string) {
  const ui = getAppWindow();
  if (ui && !ui.isDestroyed()) {
    ui.webContents.send('app:toast', message);
  }
}

async function refreshYtmStatusAndPlaylists() {
  ytmStatusCache = await getYtmAuthStatus();
  if (ytmStatusCache.connected) {
    ytmPlaylistsCache = await getYtmLibraryPlaylists();
  } else {
    ytmPlaylistsCache = [];
  }
  pushFullState();
}

export async function playVideoInEngine(
  videoId: string,
  playlistId?: string,
  meta?: Partial<AuraTrackRef>,
) {
  const engine = getEngineWindow();
  if (!engine || engine.isDestroyed()) return;

  ytmStatusCache = await getYtmAuthStatus();
  if (ytmStatusCache.needsConsent) {
    pushFullState();
    sendToast(
      'Validation du lecteur audio requise (voir Paramètres -> Comptes).',
    );
    return;
  }

  const target = new URL(
    'https://music.\u0079\u006f\u0075\u0074\u0075\u0062\u0065.com/watch',
  );
  target.searchParams.set('v', videoId);
  const cleanList = playlistId
    ? playlistId.startsWith('VL')
      ? playlistId.slice(2)
      : playlistId
    : `RDAMVM${videoId}`;
  target.searchParams.set('list', cleanList);

  if (meta?.title) {
    lastRecordedVideoId = videoId;
    recordPlayedTrack({
      id: videoId,
      title: meta.title,
      artist: meta.artist || '',
      album: meta.album ?? null,
      thumbnail: meta.thumbnail ?? null,
      durationSeconds: meta.durationSeconds,
      source: meta.source ?? 'ytm',
    });
    saveActiveProfileSnapshot(false).catch(() => {});
    pushFullState();
  }

  engine.webContents.loadURL(target.toString()).catch(() => {});
}

export async function handleDeepLinkUrl(rawUrl: string) {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    const pathArg = parsed.pathname.replace(/^\/+/, '');
    const ui = getAppWindow();

    if (ui) {
      if (ui.isMinimized()) ui.restore();
      if (!ui.isVisible()) ui.show();
      ui.focus();
    }

    if (host === 'track' && pathArg) {
      const title = parsed.searchParams.get('title') ?? undefined;
      const artist = parsed.searchParams.get('artist') ?? undefined;
      await playVideoInEngine(pathArg, undefined, { title, artist });
      sendToast(title ? `Lecture : ${title}` : 'Ouverture du titre partagé...');
      return;
    }

    if (host === 'playlist' && pathArg) {
      const source = parsed.searchParams.get('source') ?? 'ytm';
      if (ui && !ui.isDestroyed()) {
        ui.webContents.send('app:deep-link-playlist', {
          id: pathArg,
          source,
        });
      }
      sendToast('Ouverture de la playlist partagée...');
      return;
    }

    const engine = getEngineWindow();
    if (engine) {
      const controls = getSongControls(engine) as Record<
        string,
        (...a: unknown[]) => void
      >;
      if (host && typeof controls[host] === 'function') {
        const arg = pathArg ? [pathArg] : [];
        controls[host](...arg);
      }
    }
  } catch {
    // Ignore malformed protocol URL
  }
}

function serializeMenuItems(items: Electron.MenuItem[]): AppMenuNode[] {
  return items
    .filter((it) => it.visible)
    .map((item) => {
      if (item.type === 'separator') {
        return { label: '', type: 'separator' as const };
      }
      if (item.submenu) {
        return {
          label: item.label,
          type: 'submenu' as const,
          submenu: serializeMenuItems(item.submenu.items),
        };
      }
      return {
        label: item.label,
        type: (item.type === 'checkbox'
          ? 'checkbox'
          : item.type === 'radio'
            ? 'radio'
            : 'normal') as AppMenuNode['type'],
        checked: item.checked,
        commandId: item.commandId,
      };
    });
}

function findMenuItemByCommandId(commandId: number): Electron.MenuItem | null {
  const menu = Menu.getApplicationMenu();
  const stack = [...(menu?.items ?? [])];
  while (stack.length > 0) {
    const item = stack.shift();
    if (!item) continue;
    if (item.submenu) {
      stack.push(...item.submenu.items);
    }
    if (item.commandId === commandId) {
      return item;
    }
  }
  return null;
}

export function buildShareLink(params: {
  type: 'track' | 'playlist' | 'app';
  id?: string;
  title?: string;
  artist?: string;
  source?: string;
}): { webUrl: string; protocolUrl: string } {
  const shareCfg = getShareConfig();
  const base = shareCfg.pagesBaseUrl.endsWith('/')
    ? shareCfg.pagesBaseUrl
    : `${shareCfg.pagesBaseUrl}/`;

  if (params.type === 'app' || !params.id) {
    return {
      webUrl: base,
      protocolUrl: 'soundstream://open',
    };
  }

  const web = new URL(base);
  web.searchParams.set('type', params.type);
  web.searchParams.set('id', params.id);
  if (params.title) web.searchParams.set('title', params.title);
  if (params.artist) web.searchParams.set('artist', params.artist);
  if (params.source) web.searchParams.set('source', params.source);

  const proto = new URL(
    `soundstream://${params.type}/${encodeURIComponent(params.id)}`,
  );
  if (params.title) proto.searchParams.set('title', params.title);
  if (params.artist) proto.searchParams.set('artist', params.artist);
  if (params.source) proto.searchParams.set('source', params.source);

  return {
    webUrl: web.toString(),
    protocolUrl: proto.toString(),
  };
}

export function initAppBridge() {
  if (bridgeInitialized) return;
  bridgeInitialized = true;

  // Route soundstream:// links cleanly
  changeProtocolHandler((cmd: string, ...args: string[]) => {
    const joined = args.length > 0 ? `${cmd}/${args.join('/')}` : cmd;
    handleDeepLinkUrl(`soundstream://${joined}`);
  });

  // Track real-time song updates from hidden engine
  registerCallback((songInfo, event) => {
    currentSong = songInfo;

    if (
      songInfo.videoId &&
      songInfo.title &&
      (event === SongInfoEvent.VideoSrcChanged ||
        songInfo.videoId !== lastRecordedVideoId)
    ) {
      lastRecordedVideoId = songInfo.videoId;
      recordPlayedTrack({
        id: songInfo.videoId,
        title: songInfo.title,
        artist: songInfo.artist || 'Soundstream',
        album: songInfo.album ?? null,
        thumbnail: songInfo.imageSrc ?? null,
        durationSeconds: songInfo.songDuration || undefined,
        source: 'ytm',
      });
    }

    if (event === SongInfoEvent.TimeChanged) {
      const ui = getAppWindow();
      if (ui && !ui.isDestroyed()) {
        ui.webContents.send('app:player-tick', {
          elapsed: songInfo.elapsedSeconds ?? 0,
          duration: songInfo.songDuration ?? 0,
          isPaused: Boolean(songInfo.isPaused),
        });
      }
      return;
    }

    pushFullState();
  });

  ipcMain.on('peard:like-changed', (_e, like: LikeType) => {
    currentLike = like;
    pushFullState();
  });

  ipcMain.on('peard:volume-changed', (_e, vol: VolumeState) => {
    currentVolume = vol.state;
    currentMuted = vol.isMuted;
    pushFullState();
  });

  ipcMain.on('peard:get-queue-response', (_e, queue: QueueResponse) => {
    currentQueue = parseQueueResponse(queue);
    const ui = getAppWindow();
    if (ui && !ui.isDestroyed()) {
      ui.webContents.send('app:queue', currentQueue);
    }
  });

  ipcMain.on(
    'peard:player-modes-state',
    (
      _e,
      modes: { shuffleEnabled?: boolean; repeatMode?: 'NONE' | 'ALL' | 'ONE' },
    ) => {
      if (typeof modes?.shuffleEnabled === 'boolean') {
        currentShuffleEnabled = modes.shuffleEnabled;
      }
      if (
        modes?.repeatMode === 'NONE' ||
        modes?.repeatMode === 'ALL' ||
        modes?.repeatMode === 'ONE'
      ) {
        currentRepeatMode = modes.repeatMode;
      }
      pushFullState();
    },
  );

  ipcMain.on('peard:player-api-loaded', () => {
    const engine = getEngineWindow();
    if (engine && !engine.isDestroyed()) {
      engine.webContents.send('peard:setup-time-changed-listener');
      getSongControls(engine).requestQueueInformation();
    }
    refreshYtmStatusAndPlaylists();
  });

  // Initial state & catalog endpoints
  ipcMain.handle('app:get-state', async () => {
    await refreshYtmStatusAndPlaylists();
    return buildFullState();
  });

  ipcMain.handle('app:get-home', (_e, params?: string) => getHomeFeed(params));
  ipcMain.handle('app:get-explore', () => getExploreFeed());
  ipcMain.handle('app:search', (_e, query: string) => searchCatalog(query));
  ipcMain.handle(
    'app:get-collection',
    (_e, id: string, kind?: 'playlist' | 'album' | 'artist') =>
      getCollectionDetail(id, kind),
  );
  ipcMain.handle(
    'app:get-lyrics',
    (_e, videoId: string, title: string, artist: string) =>
      getTrackLyrics(videoId, title, artist),
  );
  ipcMain.handle('app:get-track-metadata', (_e, videoId: string) =>
    getTrackMetadata(videoId),
  );
  ipcMain.handle('app:get-track-comments', (_e, videoId: string) =>
    getTrackComments(videoId),
  );
  ipcMain.handle('app:get-track-related', (_e, videoId: string) =>
    getTrackRelated(videoId),
  );
  ipcMain.handle(
    'app:start-radio-mix',
    async (_e, videoId: string, radioPlaylistId?: string) => {
      if (!videoId) return false;
      const listId = radioPlaylistId || `RDAMVM${videoId}`;
      currentQueueSource = 'Mix Radio';
      await playVideoInEngine(videoId, listId);
      return true;
    },
  );
  ipcMain.on(
    'app:move-queue-item',
    (_e, fromIndex: number, toIndex: number) => {
      const engine = getEngineWindow();
      if (!engine || engine.isDestroyed()) return;
      getSongControls(engine).moveSongInQueue(fromIndex, toIndex);
    },
  );

  // Synced video mode WebRTC loopback signaling
  ipcMain.on('app:set-video-mode', (_e, enabled: boolean) => {
    const engine = getEngineWindow();
    if (!engine || engine.isDestroyed()) return;
    if (enabled) {
      engine.setOpacity(0);
      engine.setIgnoreMouseEvents(true);
      engine.setPosition(-32000, -32000);
      engine.showInactive();
      engine.webContents.send('peard:video-rtc-request');
    } else {
      engine.webContents.send('peard:video-rtc-stop');
      engine.hide();
    }
  });

  ipcMain.on('video-rtc:offer', (_e, offer: unknown) => {
    const ui = getAppWindow();
    if (ui && !ui.isDestroyed()) {
      ui.webContents.send('app:video-rtc-offer', offer);
    }
  });

  ipcMain.on('video-rtc:status', (_e, status: unknown) => {
    const ui = getAppWindow();
    if (ui && !ui.isDestroyed()) {
      ui.webContents.send('app:video-rtc-status', status);
    }
  });

  ipcMain.on('video-rtc:ice-from-engine', (_e, candidate: unknown) => {
    const ui = getAppWindow();
    if (ui && !ui.isDestroyed()) {
      ui.webContents.send('app:video-rtc-ice', candidate);
    }
  });

  ipcMain.on('app:video-rtc-answer', (_e, answer: unknown) => {
    const engine = getEngineWindow();
    if (engine && !engine.isDestroyed()) {
      engine.webContents.send('peard:video-rtc-answer', answer);
    }
  });

  ipcMain.on('app:video-rtc-ice', (_e, candidate: unknown) => {
    const engine = getEngineWindow();
    if (engine && !engine.isDestroyed()) {
      engine.webContents.send('peard:video-rtc-ice', candidate);
    }
  });

  // Playback control from UI
  ipcMain.handle(
    'app:play-track',
    async (_e, track: AuraTrackRef, playlistId?: string) => {
      if (track.source === 'spotify' || track.id.startsWith('sp:')) {
        sendToast(`Recherche audio : ${track.title}...`);
        const matched = await findPlayableTrack(track.title, track.artist);
        if (!matched) {
          sendToast(`Impossible de trouver « ${track.title} » en lecture.`);
          return false;
        }
        await playVideoInEngine(matched.id, undefined, {
          ...matched,
          thumbnail: track.thumbnail ?? matched.thumbnail,
          source: 'spotify',
        });
        return true;
      }
      await playVideoInEngine(track.id, playlistId, track);
      return true;
    },
  );

  ipcMain.on('app:control', (_e, action: string, payload?: number | string) => {
    const engine = getEngineWindow();
    if (!engine || engine.isDestroyed()) return;
    const controls = getSongControls(engine);

    switch (action) {
      case 'playPause':
        controls.playPause();
        break;
      case 'next':
        controls.next();
        break;
      case 'previous': {
        const selectedIdx = currentQueue.findIndex((q) => q.selected);
        const elapsed = currentSong?.elapsedSeconds ?? 0;
        const hist = getActivityConfig().recentHistory;
        if (selectedIdx <= 0 && elapsed <= 3 && hist.length > 1) {
          const prevTrack = hist[1];
          if (prevTrack?.id && prevTrack.id !== currentSong?.videoId) {
            playVideoInEngine(prevTrack.id, undefined, prevTrack).catch(
              () => {},
            );
            break;
          }
        }
        controls.previous();
        break;
      }
      case 'like':
        controls.like();
        break;
      case 'dislike':
        controls.dislike();
        break;
      case 'shuffle':
        controls.shuffle();
        break;
      case 'repeat':
        controls.switchRepeat(1);
        break;
      case 'seekTo':
        if (typeof payload === 'number') controls.seekTo(payload);
        break;
      case 'setVolume':
        if (typeof payload === 'number') controls.setVolume(payload);
        break;
      case 'toggleMute':
        controls.muteUnmute();
        break;
      case 'setQueueIndex':
        if (typeof payload === 'number') controls.setQueueIndex(payload);
        break;
      case 'requestQueue':
        controls.requestQueueInformation();
        break;
    }
  });

  // Favorites, History & Downloads
  ipcMain.handle('app:toggle-favorite', (_e, track: AuraTrackRef) => {
    const res = toggleFavoriteTrack(track);
    saveActiveProfileSnapshot(false).catch(() => {});
    pushFullState();
    return res;
  });

  ipcMain.handle('app:clear-history', () => {
    clearHistory();
    saveActiveProfileSnapshot(false).catch(() => {});
    pushFullState();
    return true;
  });

  ipcMain.handle('app:toggle-right-panel', () => {
    const current = getActivityConfig();
    const next = setRightPanelVisible(!current.showRightPanel);
    pushFullState();
    return next.showRightPanel;
  });

  ipcMain.on('app:open-downloads-dir', () => {
    shell.openPath(getDownloadsFolder());
  });

  ipcMain.on('app:reveal-file', (_e, filePath: string) => {
    if (typeof filePath === 'string' && fs.existsSync(filePath)) {
      shell.showItemInFolder(filePath);
    } else {
      shell.openPath(getDownloadsFolder());
    }
  });

  // Profile & Multi-Profile management
  ipcMain.handle(
    'app:update-profile',
    async (_e, patch: Partial<AuraProfileConfig>) => {
      const updated = updateAuraProfile(patch);
      await saveActiveProfileSnapshot(false);
      pushFullState();
      return updated;
    },
  );

  ipcMain.handle('app:pick-avatar', async () => {
    const updated = await pickAuraAvatar(getAppWindow());
    if (updated) {
      await saveActiveProfileSnapshot(false);
      pushFullState();
    }
    return updated;
  });

  ipcMain.handle('app:pick-avatar-data-url', async () =>
    pickAuraAvatarDataUrl(getAppWindow()),
  );

  ipcMain.handle('app:switch-profile', async (_e, profileId: string) => {
    const ok = await switchActiveProfile(profileId);
    if (ok) {
      await refreshYtmStatusAndPlaylists();
      pushFullState();
    }
    return ok;
  });

  ipcMain.handle(
    'app:create-profile',
    async (
      _e,
      payload: {
        displayName: string;
        subtitle?: string;
        avatarDataUrl?: string | null;
        avatarPresetId?: string | null;
        bassBoostEnabled?: boolean;
      },
    ) => {
      const created = await createUserProfile(payload);
      pushFullState();
      return created;
    },
  );

  ipcMain.handle(
    'app:update-profile-by-id',
    async (
      _e,
      id: string,
      patch: {
        displayName?: string;
        subtitle?: string;
        avatarDataUrl?: string | null;
        avatarPresetId?: string | null;
      },
    ) => {
      const ok = await updateUserProfileById(id, patch);
      pushFullState();
      return ok;
    },
  );

  ipcMain.handle('app:delete-profile', async (_e, id: string) => {
    const ok = await deleteUserProfileById(id);
    if (ok) {
      await refreshYtmStatusAndPlaylists();
      pushFullState();
    }
    return ok;
  });

  // Local Playlists CRUD
  ipcMain.handle(
    'app:create-local-playlist',
    async (_e, title: string, initialTrack?: AuraTrackRef) => {
      const created = createLocalPlaylist(title, initialTrack);
      await saveActiveProfileSnapshot(false);
      pushFullState();
      return created;
    },
  );

  ipcMain.handle(
    'app:add-track-to-playlist',
    async (_e, playlistId: string, track: AuraTrackRef) => {
      const added = addTrackToLocalPlaylist(playlistId, track);
      await saveActiveProfileSnapshot(false);
      pushFullState();
      return added;
    },
  );

  ipcMain.handle(
    'app:delete-local-playlist',
    async (_e, playlistId: string) => {
      const removed = deleteLocalPlaylist(playlistId);
      await saveActiveProfileSnapshot(false);
      pushFullState();
      return removed;
    },
  );

  // Connected accounts: YTM & Spotify
  ipcMain.on('app:ytm-login', () => {
    openYtmLoginWindow(getAppWindow(), () => {
      refreshYtmStatusAndPlaylists();
    });
  });

  ipcMain.on('app:ytm-consent', () => {
    openYtmConsentWindow(getAppWindow(), () => {
      refreshYtmStatusAndPlaylists();
    });
  });

  ipcMain.handle('app:ytm-disconnect', async () => {
    await disconnectYtmAccount();
    await refreshYtmStatusAndPlaylists();
    return true;
  });

  ipcMain.handle('app:spotify-set-client-id', (_e, clientId: string) => {
    const next = setSpotifyClientId(clientId);
    pushFullState();
    return next;
  });

  ipcMain.handle('app:spotify-connect', async (_e, clientId: string) => {
    const next = await connectSpotifyWithPkce(clientId, getAppWindow());
    pushFullState();
    return next;
  });

  ipcMain.handle('app:spotify-sync', async () => {
    const next = await syncSpotifyPlaylists();
    pushFullState();
    return next;
  });

  ipcMain.handle('app:spotify-disconnect', () => {
    const next = disconnectSpotify();
    pushFullState();
    return next;
  });

  ipcMain.handle('app:spotify-playlist-tracks', (_e, playlistId: string) =>
    getSpotifyPlaylistTracks(playlistId),
  );

  // Share & GitHub Pages
  ipcMain.handle(
    'app:share',
    (
      _e,
      params: {
        type: 'track' | 'playlist' | 'app';
        id?: string;
        title?: string;
        artist?: string;
        source?: string;
      },
    ) => {
      const links = buildShareLink(params);
      clipboard.writeText(links.webUrl);
      sendToast('Lien de partage Soundstream copié !');
      return links;
    },
  );

  ipcMain.handle('app:copy-text', (_e, text: string) => {
    clipboard.writeText(text);
    return true;
  });

  ipcMain.handle(
    'app:update-share-config',
    (_e, patch: Partial<AuraShareConfig>) => {
      const next: AuraShareConfig = {
        ...getShareConfig(),
        ...patch,
      };
      config.set('auraShare', next);
      pushFullState();
      return next;
    },
  );

  // Equalizer, Downloader, Plugins & App Options
  ipcMain.handle('app:toggle-bass-booster', () => {
    const eqCfg =
      (config.get('plugins.equalizer') as {
        enabled?: boolean;
        presets?: Record<string, boolean>;
      }) ?? {};
    const current = Boolean(eqCfg.presets?.['bass-booster']);
    config.setPartial('plugins.equalizer', {
      enabled: true,
      presets: {
        ...(eqCfg.presets ?? {}),
        'bass-booster': !current,
      },
    });
    pushFullState();
    return !current;
  });

  ipcMain.handle('app:get-plugins', async () => {
    const defs = await allPlugins();
    const list: AppPluginSummary[] = [];
    for (const [id, def] of Object.entries(defs)) {
      if (id === 'in-app-menu' || id === 'navigation') continue;
      list.push({
        id,
        name: def.name?.() ?? id,
        description: def.description?.() ?? '',
        enabled: await config.plugins.isEnabled(id),
        restartNeeded: Boolean(def.restartNeeded),
      });
    }
    list.sort((a, b) => a.name.localeCompare(b.name));
    return list;
  });

  ipcMain.handle(
    'app:set-plugin-enabled',
    (_e, id: string, enabled: boolean) => {
      if (enabled) {
        config.plugins.enable(id);
      } else {
        config.plugins.disable(id);
      }
      pushFullState();
      return true;
    },
  );

  ipcMain.handle('app:get-menus', () => {
    const menu = Menu.getApplicationMenu();
    return menu ? serializeMenuItems(menu.items) : [];
  });

  ipcMain.handle('app:trigger-menu', (_e, commandId: number) => {
    const item = findMenuItemByCommandId(commandId);
    const engine = getEngineWindow();
    if (item && engine) {
      (
        item.click as (
          menuItem: Electron.MenuItem | undefined,
          win: BrowserWindow | null,
          wc: Electron.WebContents,
        ) => void
      )(undefined, getAppWindow() ?? engine, engine.webContents);
    }
    return true;
  });

  ipcMain.handle('app:pick-download-folder', async () => {
    const ui = getAppWindow();
    const opts: Electron.OpenDialogOptions = {
      title: 'Choisir le dossier de téléchargement MP3',
      defaultPath: getDownloadsFolder(),
      properties: ['openDirectory', 'createDirectory'],
    };
    const res = ui
      ? await dialog.showOpenDialog(ui, opts)
      : await dialog.showOpenDialog(opts);
    if (!res.canceled && res.filePaths[0]) {
      config.setPartial('plugins.downloader', {
        downloadFolder: res.filePaths[0],
      });
      pushFullState();
      return res.filePaths[0];
    }
    return null;
  });

  ipcMain.handle(
    'app:update-options',
    (
      _e,
      opts: Partial<{
        tray: boolean;
        startAtLogin: boolean;
        resumeOnStart: boolean;
        language: string;
        autoStartMiniPlayer: boolean;
      }>,
    ) => {
      if (typeof opts.tray === 'boolean') config.set('options.tray', opts.tray);
      if (typeof opts.startAtLogin === 'boolean') {
        config.set('options.startAtLogin', opts.startAtLogin);
        app.setLoginItemSettings({ openAtLogin: opts.startAtLogin });
      }
      if (typeof opts.resumeOnStart === 'boolean') {
        config.set('options.resumeOnStart', opts.resumeOnStart);
      }
      if (typeof opts.language === 'string') {
        config.set('options.language', opts.language);
      }
      if (typeof opts.autoStartMiniPlayer === 'boolean') {
        config.setPartial('plugins.floating-mini-player', {
          openOnStartup: opts.autoStartMiniPlayer,
        });
      }
      pushFullState();
      return true;
    },
  );

  ipcMain.on('app:open-about', () => {
    showAboutWindow(getAppWindow());
  });

  ipcMain.on('app:restart', () => {
    restart();
  });

  ipcMain.on('app:toggle-mini-player', () => {
    ipcMain.emit('peard:toggle-floating-mini-player');
  });

  ipcMain.on('app:open-external', (_e, url: string) => {
    if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
  });
}
