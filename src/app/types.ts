import type {
  AuraLocalPlaylist,
  AuraProfileConfig,
  AuraShareConfig,
  AuraSpotifyConfig,
  AuraTrackPlayStat,
  AuraTrackRef,
} from '@/config/defaults';
import type {
  AppFullState,
  AppMenuNode,
  AppPluginSummary,
  AppQueueItem,
} from '@/services/app-bridge';
import type {
  AuraCatalogShelf,
  AuraCollectionDetail,
  AuraCommentItem,
  AuraHomeFeedData,
  AuraLyricsData,
  AuraSearchData,
  AuraTrackCommentsResult,
  AuraTrackMetadata,
} from '@/services/music-catalog';
import type { AuraProfileSummary } from '@/services/profiles-store';

export type {
  AppFullState,
  AppMenuNode,
  AppPluginSummary,
  AppQueueItem,
  AuraCatalogShelf,
  AuraCollectionDetail,
  AuraCommentItem,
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
  AuraTrackPlayStat,
  AuraTrackRef,
};

export interface PlayerTickPayload {
  elapsed: number;
  duration: number;
  isPaused: boolean;
}

export interface ShareResult {
  webUrl: string;
  protocolUrl: string;
}

export interface AuraAppApi {
  getState: () => Promise<AppFullState>;
  getHome: (params?: string) => Promise<AuraHomeFeedData>;
  getExplore: () => Promise<AuraCatalogShelf[]>;
  search: (query: string) => Promise<AuraSearchData>;
  getCollection: (
    id: string,
    kind?: 'playlist' | 'album' | 'artist',
  ) => Promise<AuraCollectionDetail | null>;
  getLyrics: (
    videoId: string,
    title: string,
    artist: string,
  ) => Promise<AuraLyricsData>;
  getTrackMetadata: (videoId: string) => Promise<AuraTrackMetadata>;
  getTrackComments: (videoId: string) => Promise<AuraTrackCommentsResult>;
  getTrackRelated: (videoId: string) => Promise<AuraCatalogShelf[]>;
  startRadioMix: (
    videoId: string,
    radioPlaylistId?: string,
  ) => Promise<boolean>;
  moveQueueItem: (fromIndex: number, toIndex: number) => void;
  setVideoMode: (enabled: boolean) => void;
  sendVideoAnswer: (answer: RTCSessionDescriptionInit) => void;
  sendVideoIceToEngine: (candidate: RTCIceCandidateInit) => void;
  playTrack: (track: AuraTrackRef, playlistId?: string) => Promise<boolean>;
  control: (action: string, payload?: number | string) => void;
  toggleFavorite: (track: AuraTrackRef) => Promise<{ isFavorite: boolean }>;
  clearHistory: () => Promise<boolean>;
  toggleRightPanel: () => Promise<boolean>;
  openDownloadsDir: () => void;
  revealFile: (filePath: string) => void;
  downloadSong: (url: string) => Promise<unknown>;
  updateProfile: (
    patch: Partial<AuraProfileConfig>,
  ) => Promise<AuraProfileConfig>;
  pickAvatar: () => Promise<AuraProfileConfig | null>;
  pickAvatarDataUrl: () => Promise<string | null>;
  switchProfile: (profileId: string) => Promise<boolean>;
  createProfile: (payload: {
    displayName: string;
    subtitle?: string;
    avatarDataUrl?: string | null;
    avatarPresetId?: string | null;
    bassBoostEnabled?: boolean;
  }) => Promise<AuraProfileSummary>;
  updateProfileById: (
    id: string,
    patch: {
      displayName?: string;
      subtitle?: string;
      avatarDataUrl?: string | null;
      avatarPresetId?: string | null;
    },
  ) => Promise<boolean>;
  deleteProfile: (id: string) => Promise<boolean>;
  createLocalPlaylist: (
    title: string,
    initialTrack?: AuraTrackRef,
  ) => Promise<AuraLocalPlaylist>;
  addTrackToPlaylist: (
    playlistId: string,
    track: AuraTrackRef,
  ) => Promise<boolean>;
  deleteLocalPlaylist: (playlistId: string) => Promise<boolean>;
  ytmLogin: () => void;
  ytmConsent: () => void;
  ytmDisconnect: () => Promise<boolean>;
  spotifySetClientId: (clientId: string) => Promise<AuraSpotifyConfig>;
  spotifyConnect: (clientId: string) => Promise<AuraSpotifyConfig>;
  spotifySync: () => Promise<AuraSpotifyConfig>;
  spotifyDisconnect: () => Promise<AuraSpotifyConfig>;
  spotifyPlaylistTracks: (playlistId: string) => Promise<AuraTrackRef[]>;
  share: (params: {
    type: 'track' | 'playlist' | 'app';
    id?: string;
    title?: string;
    artist?: string;
    source?: string;
  }) => Promise<ShareResult>;
  copyText: (text: string) => Promise<boolean>;
  updateShareConfig: (
    patch: Partial<AuraShareConfig>,
  ) => Promise<AuraShareConfig>;
  toggleBassBooster: () => Promise<boolean>;
  getPlugins: () => Promise<AppPluginSummary[]>;
  setPluginEnabled: (id: string, enabled: boolean) => Promise<boolean>;
  getMenus: () => Promise<AppMenuNode[]>;
  triggerMenu: (commandId: number) => Promise<boolean>;
  pickDownloadFolder: () => Promise<string | null>;
  updateOptions: (
    opts: Partial<{
      tray: boolean;
      startAtLogin: boolean;
      resumeOnStart: boolean;
      language: string;
      autoStartMiniPlayer: boolean;
    }>,
  ) => Promise<boolean>;
  openAbout: () => void;
  restartApp: () => void;
  toggleMiniPlayer: () => void;
  openExternal: (url: string) => void;
  onState: (cb: (state: AppFullState) => void) => () => void;
  onPlayerTick: (cb: (tick: PlayerTickPayload) => void) => () => void;
  onQueue: (cb: (items: AppQueueItem[]) => void) => () => void;
  onToast: (cb: (message: string) => void) => () => void;
  onDeepLinkPlaylist: (
    cb: (payload: { id: string; source: string }) => void,
  ) => () => void;
  onVideoOffer: (cb: (offer: RTCSessionDescriptionInit) => void) => () => void;
  onVideoIceFromEngine: (
    cb: (candidate: RTCIceCandidateInit) => void,
  ) => () => void;
  onVideoStatus: (
    cb: (status: {
      active: boolean;
      width: number;
      height: number;
      reason?: string;
    }) => void,
  ) => () => void;
}

declare global {
  interface Window {
    auraApp: AuraAppApi;
  }
}
