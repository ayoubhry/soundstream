import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';

import type {
  AppFullState,
  AppMenuNode,
  AppPluginSummary,
  AppQueueItem,
  AuraAppApi,
  AuraCatalogShelf,
  AuraCollectionDetail,
  AuraHomeFeedData,
  AuraLocalPlaylist,
  AuraLyricsData,
  AuraProfileConfig,
  AuraProfileSummary,
  AuraSearchData,
  AuraShareConfig,
  AuraSpotifyConfig,
  AuraTrackCommentsResult,
  AuraTrackMetadata,
  AuraTrackRef,
  PlayerTickPayload,
  ShareResult,
} from './types';

function listen<T>(channel: string, cb: (payload: T) => void): () => void {
  const listener = (_event: IpcRendererEvent, payload: T) => cb(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

const api: AuraAppApi = {
  getState: () => ipcRenderer.invoke('app:get-state') as Promise<AppFullState>,
  getHome: (params?: string) =>
    ipcRenderer.invoke('app:get-home', params) as Promise<AuraHomeFeedData>,
  getExplore: () =>
    ipcRenderer.invoke('app:get-explore') as Promise<AuraCatalogShelf[]>,
  search: (query: string) =>
    ipcRenderer.invoke('app:search', query) as Promise<AuraSearchData>,
  getCollection: (id: string, kind?: 'playlist' | 'album' | 'artist') =>
    ipcRenderer.invoke(
      'app:get-collection',
      id,
      kind,
    ) as Promise<AuraCollectionDetail | null>,
  getLyrics: (videoId: string, title: string, artist: string) =>
    ipcRenderer.invoke(
      'app:get-lyrics',
      videoId,
      title,
      artist,
    ) as Promise<AuraLyricsData>,
  getTrackMetadata: (videoId: string) =>
    ipcRenderer.invoke(
      'app:get-track-metadata',
      videoId,
    ) as Promise<AuraTrackMetadata>,
  getTrackComments: (videoId: string) =>
    ipcRenderer.invoke(
      'app:get-track-comments',
      videoId,
    ) as Promise<AuraTrackCommentsResult>,
  getTrackRelated: (videoId: string) =>
    ipcRenderer.invoke('app:get-track-related', videoId) as Promise<
      AuraCatalogShelf[]
    >,
  startRadioMix: (videoId: string, radioPlaylistId?: string) =>
    ipcRenderer.invoke(
      'app:start-radio-mix',
      videoId,
      radioPlaylistId,
    ) as Promise<boolean>,
  moveQueueItem: (fromIndex: number, toIndex: number) => {
    ipcRenderer.send('app:move-queue-item', fromIndex, toIndex);
  },
  setVideoMode: (enabled: boolean) => {
    ipcRenderer.send('app:set-video-mode', enabled);
  },
  sendVideoAnswer: (answer: RTCSessionDescriptionInit) => {
    ipcRenderer.send('app:video-rtc-answer', answer);
  },
  sendVideoIceToEngine: (candidate: RTCIceCandidateInit) => {
    ipcRenderer.send('app:video-rtc-ice', candidate);
  },
  playTrack: (track: AuraTrackRef, playlistId?: string) =>
    ipcRenderer.invoke('app:play-track', track, playlistId) as Promise<boolean>,
  control: (action: string, payload?: number | string) => {
    ipcRenderer.send('app:control', action, payload);
  },
  toggleFavorite: (track: AuraTrackRef) =>
    ipcRenderer.invoke('app:toggle-favorite', track) as Promise<{
      isFavorite: boolean;
    }>,
  clearHistory: () =>
    ipcRenderer.invoke('app:clear-history') as Promise<boolean>,
  toggleRightPanel: () =>
    ipcRenderer.invoke('app:toggle-right-panel') as Promise<boolean>,
  openDownloadsDir: () => ipcRenderer.send('app:open-downloads-dir'),
  revealFile: (filePath: string) =>
    ipcRenderer.send('app:reveal-file', filePath),
  downloadSong: (url: string) => ipcRenderer.invoke('download-song', url),
  updateProfile: (patch: Partial<AuraProfileConfig>) =>
    ipcRenderer.invoke(
      'app:update-profile',
      patch,
    ) as Promise<AuraProfileConfig>,
  pickAvatar: () =>
    ipcRenderer.invoke('app:pick-avatar') as Promise<AuraProfileConfig | null>,
  pickAvatarDataUrl: () =>
    ipcRenderer.invoke('app:pick-avatar-data-url') as Promise<string | null>,
  switchProfile: (profileId: string) =>
    ipcRenderer.invoke('app:switch-profile', profileId) as Promise<boolean>,
  createProfile: (payload) =>
    ipcRenderer.invoke(
      'app:create-profile',
      payload,
    ) as Promise<AuraProfileSummary>,
  updateProfileById: (id, patch) =>
    ipcRenderer.invoke(
      'app:update-profile-by-id',
      id,
      patch,
    ) as Promise<boolean>,
  deleteProfile: (id: string) =>
    ipcRenderer.invoke('app:delete-profile', id) as Promise<boolean>,
  createLocalPlaylist: (title, initialTrack) =>
    ipcRenderer.invoke(
      'app:create-local-playlist',
      title,
      initialTrack,
    ) as Promise<AuraLocalPlaylist>,
  addTrackToPlaylist: (playlistId, track) =>
    ipcRenderer.invoke(
      'app:add-track-to-playlist',
      playlistId,
      track,
    ) as Promise<boolean>,
  deleteLocalPlaylist: (playlistId) =>
    ipcRenderer.invoke(
      'app:delete-local-playlist',
      playlistId,
    ) as Promise<boolean>,
  ytmLogin: () => ipcRenderer.send('app:ytm-login'),
  ytmConsent: () => ipcRenderer.send('app:ytm-consent'),
  ytmDisconnect: () =>
    ipcRenderer.invoke('app:ytm-disconnect') as Promise<boolean>,
  spotifySetClientId: (clientId: string) =>
    ipcRenderer.invoke(
      'app:spotify-set-client-id',
      clientId,
    ) as Promise<AuraSpotifyConfig>,
  spotifyConnect: (clientId: string) =>
    ipcRenderer.invoke(
      'app:spotify-connect',
      clientId,
    ) as Promise<AuraSpotifyConfig>,
  spotifySync: () =>
    ipcRenderer.invoke('app:spotify-sync') as Promise<AuraSpotifyConfig>,
  spotifyDisconnect: () =>
    ipcRenderer.invoke('app:spotify-disconnect') as Promise<AuraSpotifyConfig>,
  spotifyPlaylistTracks: (playlistId: string) =>
    ipcRenderer.invoke('app:spotify-playlist-tracks', playlistId) as Promise<
      AuraTrackRef[]
    >,
  share: (params) =>
    ipcRenderer.invoke('app:share', params) as Promise<ShareResult>,
  copyText: (text: string) =>
    ipcRenderer.invoke('app:copy-text', text) as Promise<boolean>,
  updateShareConfig: (patch: Partial<AuraShareConfig>) =>
    ipcRenderer.invoke(
      'app:update-share-config',
      patch,
    ) as Promise<AuraShareConfig>,
  toggleBassBooster: () =>
    ipcRenderer.invoke('app:toggle-bass-booster') as Promise<boolean>,
  getPlugins: () =>
    ipcRenderer.invoke('app:get-plugins') as Promise<AppPluginSummary[]>,
  setPluginEnabled: (id: string, enabled: boolean) =>
    ipcRenderer.invoke(
      'app:set-plugin-enabled',
      id,
      enabled,
    ) as Promise<boolean>,
  getMenus: () => ipcRenderer.invoke('app:get-menus') as Promise<AppMenuNode[]>,
  triggerMenu: (commandId: number) =>
    ipcRenderer.invoke('app:trigger-menu', commandId) as Promise<boolean>,
  pickDownloadFolder: () =>
    ipcRenderer.invoke('app:pick-download-folder') as Promise<string | null>,
  updateOptions: (opts) =>
    ipcRenderer.invoke('app:update-options', opts) as Promise<boolean>,
  openAbout: () => ipcRenderer.send('app:open-about'),
  restartApp: () => ipcRenderer.send('app:restart'),
  toggleMiniPlayer: () => ipcRenderer.send('app:toggle-mini-player'),
  openExternal: (url: string) => ipcRenderer.send('app:open-external', url),
  onState: (cb) => listen<AppFullState>('app:state', cb),
  onPlayerTick: (cb) => listen<PlayerTickPayload>('app:player-tick', cb),
  onQueue: (cb) => listen<AppQueueItem[]>('app:queue', cb),
  onToast: (cb) => listen<string>('app:toast', cb),
  onDeepLinkPlaylist: (cb) =>
    listen<{ id: string; source: string }>('app:deep-link-playlist', cb),
  onVideoOffer: (cb) =>
    listen<RTCSessionDescriptionInit>('app:video-rtc-offer', cb),
  onVideoIceFromEngine: (cb) =>
    listen<RTCIceCandidateInit>('app:video-rtc-ice', cb),
  onVideoStatus: (cb) =>
    listen<{
      active: boolean;
      width: number;
      height: number;
      reason?: string;
    }>('app:video-rtc-status', cb),
};

contextBridge.exposeInMainWorld('auraApp', api);
