import {
  createEffect,
  createMemo,
  createSignal,
  For,
  type JSX,
  onCleanup,
  onMount,
  Show,
  untrack,
} from 'solid-js';

import { extractDominantDarkTint } from './artworkColor';
import { ProfileAvatarImg } from './AvatarPresets';
import { FloatingPlayer, type FullscreenTab } from './FloatingPlayer';
import { FullscreenPlayer } from './FullscreenPlayer';
import {
  AccountsModal,
  PlaylistModal,
  ProfileModal,
  SettingsModal,
} from './Modals';
import { ProfileLauncher } from './ProfileLauncher';
import { ProfilePage } from './ProfilePage';

import type {
  AppFullState,
  AppPluginSummary,
  AppQueueItem,
  AuraCatalogShelf,
  AuraCollectionDetail,
  AuraHomeFeedData,
  AuraLyricsData,
  AuraSearchData,
  AuraTrackCommentsResult,
  AuraTrackMetadata,
  AuraTrackRef,
} from './types';

type MainView =
  | 'home'
  | 'explore'
  | 'search'
  | 'collection'
  | 'lyrics'
  | 'library'
  | 'queue'
  | 'profile';

type ModalKind = null | 'profile' | 'accounts' | 'settings' | 'playlist';

const INITIAL_STATE: AppFullState = {
  activeProfileId: 'profile-1',
  profiles: [],
  profile: {
    id: 'profile-1',
    displayName: 'Ayoub',
    subtitle: 'Profil local',
    badge: '',
    avatarDataUrl: null,
    avatarPresetId: 'obsidian',
    accentColor: '#f5f5f7',
    secondaryColor: '#9a9aa6',
  },
  spotify: {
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
  ytm: {
    connected: false,
    needsConsent: false,
  },
  ytmPlaylists: [],
  localPlaylists: [],
  share: {
    pagesBaseUrl: 'https://ayoub.github.io/Soundstream/',
    githubRepo: 'ayoub/Soundstream',
  },
  queueSource: 'Musique',
  shuffleEnabled: false,
  repeatMode: 'NONE',
  nowPlaying: null,
  recentHistory: [],
  repeatTracks: [],
  totalPlays: 0,
  favorites: [],
  downloads: [],
  downloadsDir: '',
  showRightPanel: true,
  bassBoostEnabled: false,
  spotifyRedirectUri: 'http://127.0.0.1:43891/callback',
  appOptions: {
    tray: true,
    startAtLogin: false,
    resumeOnStart: true,
    language: 'fr',
    autoStartMiniPlayer: false,
  },
};

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

function formatAge(timestamp?: number): string {
  if (!timestamp) return '';
  const diff = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diff < 60) return "À l'instant";
  const min = Math.floor(diff / 60);
  if (min < 60) return `${min} min`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs} h`;
  return `${Math.floor(hrs / 24)} j`;
}

function getGreeting(name: string): { title: string; subtitle: string } {
  const h = new Date().getHours();
  const who = name || 'Ayoub';
  if (h >= 5 && h < 12) {
    return {
      title: `Bonjour, ${who}.`,
      subtitle: 'Votre lecteur musical personnel — sans pub et prêt à jouer.',
    };
  }
  if (h >= 12 && h < 18) {
    return {
      title: `Bon après-midi, ${who}.`,
      subtitle:
        'Profitez de vos titres et playlists avec égaliseur et mini-lecteur.',
    };
  }
  return {
    title: `Bonsoir, ${who}.`,
    subtitle: 'Lancez vos mixes et playlists du soir en un clic.',
  };
}

export const App = (): JSX.Element => {
  const [state, setState] = createSignal<AppFullState>(INITIAL_STATE);
  const [view, setView] = createSignal<MainView>('home');
  const [modal, setModal] = createSignal<ModalKind>(null);
  const [launcherOpen, setLauncherOpen] = createSignal(true);
  const [trackToSave, setTrackToSave] = createSignal<AuraTrackRef | null>(null);
  const [profileMenuOpen, setProfileMenuOpen] = createSignal(false);
  const [fullscreenOpen, setFullscreenOpen] = createSignal(false);
  const [fullscreenTab, setFullscreenTab] =
    createSignal<FullscreenTab>('upnext');
  const [playerTint, setPlayerTint] = createSignal('#1A1716');
  const [trackMeta, setTrackMeta] = createSignal<AuraTrackMetadata | null>(
    null,
  );
  const [commentsData, setCommentsData] =
    createSignal<AuraTrackCommentsResult | null>(null);
  const [commentsLoading, setCommentsLoading] = createSignal(false);
  const [lastCommentsVideoId, setLastCommentsVideoId] = createSignal('');
  const [relatedShelves, setRelatedShelves] = createSignal<AuraCatalogShelf[]>(
    [],
  );
  const [relatedLoading, setRelatedLoading] = createSignal(false);
  const [lastRelatedVideoId, setLastRelatedVideoId] = createSignal('');
  const [mediaMode, setMediaMode] = createSignal<'audio' | 'video'>('audio');
  const [videoStream, setVideoStream] = createSignal<MediaStream | null>(null);
  const [videoStatusMsg, setVideoStatusMsg] = createSignal('');

  const [homeData, setHomeData] = createSignal<AuraHomeFeedData>({
    chips: [],
    shelves: [],
  });
  const [homeLoading, setHomeLoading] = createSignal(true);
  const [selectedChipParams, setSelectedChipParams] = createSignal('');

  const [exploreData, setExploreData] = createSignal<AuraCatalogShelf[]>([]);
  const [exploreLoading, setExploreLoading] = createSignal(false);

  const [searchQuery, setSearchQuery] = createSignal('');
  const [searchData, setSearchData] = createSignal<AuraSearchData | null>(null);
  const [searchLoading, setSearchLoading] = createSignal(false);

  const [collection, setCollection] = createSignal<AuraCollectionDetail | null>(
    null,
  );
  const [collectionLoading, setCollectionLoading] = createSignal(false);
  const [activeCollectionKey, setActiveCollectionKey] = createSignal('');

  const [lyricsData, setLyricsData] = createSignal<AuraLyricsData | null>(null);
  const [lyricsLoading, setLyricsLoading] = createSignal(false);
  const [lastLyricsVideoId, setLastLyricsVideoId] = createSignal('');

  const [queue, setQueue] = createSignal<AppQueueItem[]>([]);
  const [pluginsList, setPluginsList] = createSignal<AppPluginSummary[]>([]);
  const [libraryOpen, setLibraryOpen] = createSignal(true);
  const [bellOpen, setBellOpen] = createSignal(false);
  const [libraryTab, setLibraryTab] = createSignal<
    'recent' | 'favorites' | 'downloads' | 'albums' | 'artists' | 'history'
  >('recent');

  const [elapsedSec, setElapsedSec] = createSignal(0);
  const [durationSec, setDurationSec] = createSignal(0);
  const [isPausedState, setIsPausedState] = createSignal(true);
  const [toastMsg, setToastMsg] = createSignal('');

  let toastTimer: ReturnType<typeof setTimeout> | undefined;

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => setToastMsg(''), 2600);
  };

  let videoPeer: RTCPeerConnection | null = null;
  let lastMetaVideoId = '';

  const closeVideoPeer = () => {
    if (videoPeer) {
      videoPeer.close();
      videoPeer = null;
    }
    setVideoStream(null);
  };

  const handleSetMediaMode = (mode: 'audio' | 'video') => {
    setMediaMode(mode);
    if (mode === 'video') {
      setVideoStatusMsg('Connexion vidéo...');
      window.auraApp.setVideoMode(true);
    } else {
      setVideoStatusMsg('');
      closeVideoPeer();
      window.auraApp.setVideoMode(false);
    }
  };

  const openFullscreen = (tab: FullscreenTab = 'upnext') => {
    setFullscreenTab(tab);
    setFullscreenOpen(true);
    if (tab === 'upnext') {
      window.auraApp.control('requestQueue');
    }
  };

  const handleSaveToPlaylist = (track: AuraTrackRef) => {
    setTrackToSave(track);
    setModal('playlist');
  };

  const handleToggleBassBoost = () => {
    window.auraApp
      .toggleBassBooster()
      .then((enabled) => {
        showToast(enabled ? 'Bass Boost activé' : 'Bass Boost désactivé');
      })
      .catch(() => {});
  };

  const loadHome = async (params?: string) => {
    setHomeLoading(true);
    try {
      const data = await window.auraApp.getHome(params);
      setHomeData(data);
    } catch {
      // Keep previous data cleanly on offline error
    } finally {
      setHomeLoading(false);
    }
  };

  const refreshPlugins = () => {
    window.auraApp
      .getPlugins()
      .then((list) => setPluginsList(list))
      .catch(() => {});
  };

  const openCollection = async (
    id: string,
    kind: 'playlist' | 'album' | 'artist' | 'spotify' | 'local',
    meta?: { title?: string; subtitle?: string; thumbnail?: string | null },
  ) => {
    setActiveCollectionKey(`${kind}:${id}`);
    setView('collection');
    setCollectionLoading(true);
    setCollection({
      id,
      kind: kind === 'spotify' || kind === 'local' ? 'playlist' : kind,
      title: meta?.title ?? 'Chargement...',
      subtitle: meta?.subtitle ?? '',
      thumbnail: meta?.thumbnail ?? null,
      tracks: [],
    });

    try {
      if (kind === 'local') {
        const found = untrack(() => state().localPlaylists).find(
          (p) => p.id === id,
        );
        if (found) {
          setCollection({
            id: found.id,
            kind: 'playlist',
            subtitle: `Playlist locale • ${found.tracks.length} titre${found.tracks.length > 1 ? 's' : ''}`,
            thumbnail: found.thumbnail ?? found.tracks[0]?.thumbnail ?? null,
            title: found.title,
            tracks: found.tracks,
          });
        }
      } else if (kind === 'spotify') {
        const tracks = await window.auraApp.spotifyPlaylistTracks(id);
        setCollection({
          id,
          kind: 'playlist',
          title: meta?.title ?? 'Playlist Spotify',
          subtitle: `Spotify • ${tracks.length} titres`,
          thumbnail: meta?.thumbnail ?? tracks[0]?.thumbnail ?? null,
          tracks,
        });
      } else {
        const detail = await window.auraApp.getCollection(id, kind);
        if (detail) {
          setCollection(detail);
        }
      }
    } finally {
      setCollectionLoading(false);
    }
  };

  const handleSelectProfile = async (profileId: string) => {
    if (profileId !== state().activeProfileId) {
      await window.auraApp.switchProfile(profileId);
      setView('home');
      setSelectedChipParams('');
      loadHome().catch(() => {});
    }
    setLauncherOpen(false);
  };

  const openExplore = async () => {
    setView('explore');
    if (exploreData().length > 0) return;
    setExploreLoading(true);
    try {
      const shelves = await window.auraApp.getExplore();
      setExploreData(shelves);
    } finally {
      setExploreLoading(false);
    }
  };

  const runSearch = async (e?: Event) => {
    e?.preventDefault();
    const q = searchQuery().trim();
    if (!q) return;
    setView('search');
    setSearchLoading(true);
    try {
      const res = await window.auraApp.search(q);
      setSearchData(res);
    } finally {
      setSearchLoading(false);
    }
  };

  const playTrackItem = (track: AuraTrackRef, playlistId?: string) => {
    window.auraApp.playTrack(track, playlistId).catch(() => {});
  };

  onMount(() => {
    window.auraApp
      .getState()
      .then((initial) => {
        setState(initial);
        if (initial.nowPlaying) {
          setElapsedSec(initial.nowPlaying.elapsed);
          setDurationSec(initial.nowPlaying.duration);
          setIsPausedState(initial.nowPlaying.isPaused);
        }
      })
      .catch(() => {});

    refreshPlugins();
    loadHome().catch(() => {});

    const unsubState = window.auraApp.onState((next) => {
      setState(next);
      if (next.nowPlaying) {
        setDurationSec(next.nowPlaying.duration);
        setIsPausedState(next.nowPlaying.isPaused);
      }
    });

    const unsubTick = window.auraApp.onPlayerTick((tick) => {
      setElapsedSec(tick.elapsed);
      setDurationSec(tick.duration);
      setIsPausedState(tick.isPaused);
    });

    const unsubQueue = window.auraApp.onQueue((items) => setQueue(items));
    const unsubToast = window.auraApp.onToast((msg) => showToast(msg));
    const unsubDeepLink = window.auraApp.onDeepLinkPlaylist((payload) => {
      const kind = payload.source === 'spotify' ? 'spotify' : 'playlist';
      openCollection(payload.id, kind).catch(() => {});
    });

    const unsubVideoOffer = window.auraApp.onVideoOffer(async (offer) => {
      try {
        closeVideoPeer();
        const pc = new RTCPeerConnection();
        videoPeer = pc;
        pc.ontrack = (evt) => {
          if (evt.streams?.[0]) {
            setVideoStream(evt.streams[0]);
          } else if (evt.track) {
            setVideoStream(new MediaStream([evt.track]));
          }
          setVideoStatusMsg('');
        };
        pc.onicecandidate = (evt) => {
          if (evt.candidate) {
            window.auraApp.sendVideoIceToEngine(evt.candidate.toJSON());
          }
        };
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        window.auraApp.sendVideoAnswer(answer);
      } catch {
        setVideoStatusMsg('Vidéo indisponible');
      }
    });

    const unsubVideoIce = window.auraApp.onVideoIceFromEngine((candidate) => {
      if (videoPeer) {
        videoPeer
          .addIceCandidate(new RTCIceCandidate(candidate))
          .catch(() => {});
      }
    });

    const unsubVideoStatus = window.auraApp.onVideoStatus((status) => {
      if (!status.active) {
        if (status.reason === 'no-video-track') {
          setVideoStream(null);
          setVideoStatusMsg('Audio seul (pochette)');
        } else {
          setVideoStatusMsg('');
        }
      }
    });

    // Smooth 1s elapsed progression between main IPC ticks
    const tickInterval = setInterval(() => {
      if (!isPausedState() && durationSec() > 0) {
        setElapsedSec((prev) => Math.min(durationSec(), prev + 0.5));
      }
    }, 500);

    const onGlobalClick = () => {
      setProfileMenuOpen(false);
      setBellOpen(false);
    };
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFullscreenOpen(false);
        setProfileMenuOpen(false);
        setBellOpen(false);
      }
    };
    window.addEventListener('click', onGlobalClick);
    window.addEventListener('keydown', onGlobalKeyDown);

    onCleanup(() => {
      unsubState();
      unsubTick();
      unsubQueue();
      unsubToast();
      unsubDeepLink();
      unsubVideoOffer();
      unsubVideoIce();
      unsubVideoStatus();
      closeVideoPeer();
      clearInterval(tickInterval);
      window.removeEventListener('click', onGlobalClick);
      window.removeEventListener('keydown', onGlobalKeyDown);
    });
  });

  // Extract matte dominant cover tint & lightweight track metadata whenever current track changes
  createEffect(() => {
    const np = state().nowPlaying;
    extractDominantDarkTint(np?.thumbnail)
      .then((tint) => setPlayerTint(tint))
      .catch(() => setPlayerTint('#1A1716'));

    const vid = np?.videoId || '';
    if (!vid || vid === lastMetaVideoId) return;
    lastMetaVideoId = vid;
    setTrackMeta(null);
    window.auraApp
      .getTrackMetadata(vid)
      .then((meta) => {
        if (untrack(() => state().nowPlaying?.videoId) === vid) {
          setTrackMeta(meta);
        }
      })
      .catch(() => {});
  });

  // Load lyrics dynamically when Lyrics view or Fullscreen Lyrics tab is active
  createEffect(() => {
    const currentView = view();
    const isFsLyrics = fullscreenOpen() && fullscreenTab() === 'lyrics';
    const np = state().nowPlaying;
    if ((currentView !== 'lyrics' && !isFsLyrics) || !np?.title) return;
    if (np.videoId && np.videoId === lastLyricsVideoId()) return;

    setLastLyricsVideoId(np.videoId || np.title);
    setLyricsLoading(true);
    window.auraApp
      .getLyrics(np.videoId, np.title, np.artist)
      .then((res) => setLyricsData(res))
      .catch(() => setLyricsData({ plain: null, source: '', synced: [] }))
      .finally(() => setLyricsLoading(false));
  });

  // Lazy load YouTube comments when COMMENTAIRES tab is active in Fullscreen
  createEffect(() => {
    const isFsComments = fullscreenOpen() && fullscreenTab() === 'comments';
    const vid = state().nowPlaying?.videoId || '';
    if (!isFsComments || !vid) return;
    if (vid === lastCommentsVideoId()) return;

    setLastCommentsVideoId(vid);
    setCommentsLoading(true);
    window.auraApp
      .getTrackComments(vid)
      .then((res) => setCommentsData(res))
      .catch(() => setCommentsData({ countLabel: '', comments: [] }))
      .finally(() => setCommentsLoading(false));
  });

  // Lazy load related shelves when SIMILAIRES tab is active in Fullscreen
  createEffect(() => {
    const isFsRelated = fullscreenOpen() && fullscreenTab() === 'related';
    const vid = state().nowPlaying?.videoId || '';
    if (!isFsRelated || !vid) return;
    if (vid === lastRelatedVideoId()) return;

    setLastRelatedVideoId(vid);
    setRelatedLoading(true);
    window.auraApp
      .getTrackRelated(vid)
      .then((res) => setRelatedShelves(res))
      .catch(() => setRelatedShelves([]))
      .finally(() => setRelatedLoading(false));
  });

  const activeLyricIndex = createMemo(() => {
    const lines = lyricsData()?.synced ?? [];
    if (lines.length === 0) return -1;
    const ms = elapsedSec() * 1000;
    let active = 0;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].timeMs <= ms + 250) {
        active = i;
      } else {
        break;
      }
    }
    return active;
  });

  const handleSeekClick = (
    e: MouseEvent & { currentTarget: HTMLDivElement },
  ) => {
    if (durationSec() <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(
      0,
      Math.min(1, (e.clientX - rect.left) / rect.width),
    );
    const target = Math.round(ratio * durationSec());
    setElapsedSec(target);
    window.auraApp.control('seekTo', target);
  };

  const handleNavigateTarget = (albumId: string | null, artistName: string) => {
    setFullscreenOpen(false);
    if (albumId) {
      openCollection(albumId, 'album').catch(() => {});
      return;
    }
    if (artistName) {
      setSearchQuery(artistName);
      runSearch().catch(() => {});
    }
  };

  const greeting = createMemo(() => getGreeting(state().profile.displayName));

  const quickTiles = createMemo(() => {
    const seen = new Set<string>();
    const out: Array<{
      id: string;
      title: string;
      artist: string;
      thumbnail: string | null;
      kind: 'song' | 'video' | 'playlist' | 'album' | 'artist';
    }> = [];

    const pushUnique = (item: {
      id: string;
      title: string;
      artist: string;
      thumbnail: string | null;
      kind: 'song' | 'video' | 'playlist' | 'album' | 'artist';
    }) => {
      if (!item.id || seen.has(item.id) || out.length >= 6) return;
      seen.add(item.id);
      out.push(item);
    };

    for (const track of state().recentHistory) {
      pushUnique({
        artist: track.artist,
        id: track.id,
        kind: 'song',
        thumbnail: track.thumbnail,
        title: track.title,
      });
    }
    for (const fav of state().favorites) {
      pushUnique({
        artist: fav.artist,
        id: fav.id,
        kind: 'song',
        thumbnail: fav.thumbnail,
        title: fav.title,
      });
    }
    for (const shelf of homeData().shelves) {
      for (const item of shelf.items) {
        pushUnique({
          artist: item.subtitle,
          id: item.id,
          kind: item.kind,
          thumbnail: item.thumbnail,
          title: item.title,
        });
      }
    }
    return out;
  });

  const libraryAlbums = createMemo(() => {
    const map = new Map<
      string,
      { id: string; title: string; subtitle: string; thumbnail: string | null }
    >();
    for (const shelf of homeData().shelves) {
      for (const item of shelf.items) {
        if (item.kind === 'album' && !map.has(item.id)) {
          map.set(item.id, {
            id: item.id,
            subtitle: item.subtitle || 'Album',
            thumbnail: item.thumbnail,
            title: item.title,
          });
        }
      }
    }
    for (const track of [...state().favorites, ...state().recentHistory]) {
      if (track.album && !map.has(`album:${track.album}`)) {
        map.set(`album:${track.album}`, {
          id: track.id,
          subtitle: track.artist,
          thumbnail: track.thumbnail,
          title: track.album,
        });
      }
    }
    return Array.from(map.values()).slice(0, 24);
  });

  const libraryArtists = createMemo(() => {
    const map = new Map<
      string,
      { name: string; count: number; thumbnail: string | null }
    >();
    for (const track of [...state().favorites, ...state().recentHistory]) {
      const name = (track.artist || '').trim();
      if (!name) continue;
      const existing = map.get(name.toLowerCase());
      if (existing) {
        existing.count += 1;
      } else {
        map.set(name.toLowerCase(), {
          count: 1,
          name,
          thumbnail: track.thumbnail,
        });
      }
    }
    return Array.from(map.values()).slice(0, 24);
  });

  const recentCombined = createMemo(() => {
    const seen = new Set<string>();
    const list: AuraTrackRef[] = [];
    for (const t of [...state().favorites, ...state().recentHistory]) {
      if (!t.id || seen.has(t.id)) continue;
      seen.add(t.id);
      list.push(t);
    }
    return list.slice(0, 30);
  });

  const headerTitle = createMemo(() => {
    switch (view()) {
      case 'explore':
        return {
          subtitle: 'Nouveautés, tendances et ambiances du moment.',
          title: 'Découvrir',
        };
      case 'library':
        return {
          subtitle: 'Vos titres favoris, téléchargements, albums et artistes.',
          title: 'Bibliothèque',
        };
      case 'lyrics':
        return {
          subtitle: 'Affichage synchronisé pendant la lecture.',
          title: 'Paroles',
        };
      case 'queue':
        return {
          subtitle: 'Titres en cours et prochains morceaux.',
          title: "File d'attente",
        };
      case 'search':
        return {
          subtitle: 'Cliquez sur un titre, album ou artiste pour écouter.',
          title: `Résultats pour « ${searchQuery()} »`,
        };
      case 'collection':
        return {
          subtitle: collection()?.subtitle || 'Collection musicale',
          title: collection()?.title || 'Collection',
        };
      case 'profile':
        return {
          subtitle: 'Statistiques, écoutes en boucle et playlists du profil.',
          title: state().profile.displayName || 'Profil',
        };
      default:
        return greeting();
    }
  });

  return (
    <div class="aura-shell">
      <div class="window-drag-strip" />

      {/* ==================== 3-COLUMN APP WORKSPACE ==================== */}
      <div class="aura-body">
        {/* LEFT SIDEBAR (~232px) */}
        <aside class="aura-sidebar">
          <div
            class="sidebar-brand-top"
            onClick={() => setView('home')}
            title="Accueil Soundstream"
          >
            <div class="brand-mark">
              <svg
                fill="none"
                height="15"
                stroke="currentColor"
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2.2"
                viewBox="0 0 24 24"
                width="15"
              >
                <path d="M9 18V5l12-2v13" />
                <circle cx="6" cy="18" r="3" />
                <circle cx="18" cy="16" r="3" />
              </svg>
            </div>
            <span class="brand-wordmark">Soundstream</span>
          </div>

          <div class="sidebar-group">
            <button
              class="sidebar-nav-btn"
              data-active={view() === 'home'}
              onClick={() => setView('home')}
              type="button"
            >
              <svg
                fill="none"
                height="17"
                stroke="currentColor"
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                viewBox="0 0 24 24"
                width="17"
              >
                <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                <polyline points="9 22 9 12 15 12 15 22" />
              </svg>
              <span>Accueil</span>
            </button>

            <button
              class="sidebar-nav-btn"
              data-active={view() === 'explore'}
              onClick={() => {
                openExplore().catch(() => {});
              }}
              type="button"
            >
              <svg
                fill="none"
                height="17"
                stroke="currentColor"
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                viewBox="0 0 24 24"
                width="17"
              >
                <circle cx="12" cy="12" r="10" />
                <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
              </svg>
              <span>Découvrir</span>
            </button>

            {/* Collapsible Library Section */}
            <button
              class="sidebar-nav-btn"
              data-active={view() === 'library' && !libraryOpen()}
              onClick={() => {
                setLibraryOpen(!libraryOpen());
                setView('library');
              }}
              type="button"
            >
              <svg
                fill="none"
                height="17"
                stroke="currentColor"
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                viewBox="0 0 24 24"
                width="17"
              >
                <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
              </svg>
              <span>Bibliothèque</span>
              <svg
                class="sidebar-chevron"
                data-open={libraryOpen()}
                fill="none"
                height="14"
                stroke="currentColor"
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                viewBox="0 0 24 24"
                width="14"
              >
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>

            <Show when={libraryOpen()}>
              <div class="sidebar-subnav">
                <button
                  class="sidebar-sub-btn"
                  data-active={
                    view() === 'library' && libraryTab() === 'recent'
                  }
                  onClick={() => {
                    setLibraryTab('recent');
                    setView('library');
                  }}
                  type="button"
                >
                  <span>Ajouts récents</span>
                </button>
                <button
                  class="sidebar-sub-btn"
                  data-active={
                    view() === 'library' && libraryTab() === 'favorites'
                  }
                  onClick={() => {
                    setLibraryTab('favorites');
                    setView('library');
                  }}
                  type="button"
                >
                  <span>Favoris</span>
                </button>
                <button
                  class="sidebar-sub-btn"
                  data-active={
                    view() === 'library' && libraryTab() === 'downloads'
                  }
                  onClick={() => {
                    setLibraryTab('downloads');
                    setView('library');
                  }}
                  type="button"
                >
                  <span>Téléchargements</span>
                </button>
                <button
                  class="sidebar-sub-btn"
                  data-active={
                    view() === 'library' && libraryTab() === 'albums'
                  }
                  onClick={() => {
                    setLibraryTab('albums');
                    setView('library');
                  }}
                  type="button"
                >
                  <span>Albums</span>
                </button>
                <button
                  class="sidebar-sub-btn"
                  data-active={
                    view() === 'library' && libraryTab() === 'artists'
                  }
                  onClick={() => {
                    setLibraryTab('artists');
                    setView('library');
                  }}
                  type="button"
                >
                  <span>Artistes</span>
                </button>
              </div>
            </Show>
          </div>

          {/* Playlists Section with + icon */}
          <div class="sidebar-group">
            <div class="sidebar-label-row">
              <span class="sidebar-label">Playlists</span>
              <button
                class="sidebar-plus-btn"
                onClick={() => {
                  setTrackToSave(null);
                  setModal('playlist');
                }}
                title="Créer une playlist"
                type="button"
              >
                <svg
                  fill="none"
                  height="14"
                  stroke="currentColor"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2.2"
                  viewBox="0 0 24 24"
                  width="14"
                >
                  <line x1="12" x2="12" y1="5" y2="19" />
                  <line x1="5" x2="19" y1="12" y2="12" />
                </svg>
              </button>
            </div>

            <div class="sidebar-playlists-scroll">
              <For each={state().localPlaylists}>
                {(pl) => (
                  <button
                    class="sidebar-playlist-row"
                    data-active={
                      view() === 'collection' &&
                      activeCollectionKey() === `local:${pl.id}`
                    }
                    onClick={() => {
                      openCollection(pl.id, 'local', {
                        subtitle: `${pl.tracks.length} titre${pl.tracks.length > 1 ? 's' : ''}`,
                        thumbnail: pl.thumbnail,
                        title: pl.title,
                      }).catch(() => {});
                    }}
                    title={pl.title}
                    type="button"
                  >
                    <span class="pl-dot local" />
                    <span class="pl-name">{pl.title}</span>
                  </button>
                )}
              </For>

              <For each={state().spotify.playlists}>
                {(pl) => (
                  <button
                    class="sidebar-playlist-row"
                    data-active={
                      view() === 'collection' &&
                      activeCollectionKey() === `spotify:${pl.id}`
                    }
                    onClick={() => {
                      openCollection(pl.id, 'spotify', {
                        subtitle: `Spotify • ${pl.trackCount} titres`,
                        thumbnail: pl.image,
                        title: pl.name,
                      }).catch(() => {});
                    }}
                    title={`${pl.name} (Spotify)`}
                    type="button"
                  >
                    <span class="pl-dot spotify" />
                    <span class="pl-name">{pl.name}</span>
                  </button>
                )}
              </For>

              <For each={state().ytmPlaylists}>
                {(pl) => (
                  <button
                    class="sidebar-playlist-row"
                    data-active={
                      view() === 'collection' &&
                      activeCollectionKey() === `playlist:${pl.id}`
                    }
                    onClick={() => {
                      openCollection(pl.id, 'playlist', {
                        subtitle: pl.subtitle,
                        thumbnail: pl.thumbnail,
                        title: pl.title,
                      }).catch(() => {});
                    }}
                    title={pl.title}
                    type="button"
                  >
                    <span class="pl-dot ytm" />
                    <span class="pl-name">{pl.title}</span>
                  </button>
                )}
              </For>

              <Show
                when={
                  state().localPlaylists.length === 0 &&
                  state().spotify.playlists.length === 0 &&
                  state().ytmPlaylists.length === 0
                }
              >
                <button
                  class="sidebar-playlist-row"
                  onClick={() => setModal('accounts')}
                  type="button"
                >
                  <span class="pl-name" style={{ 'font-size': '11.5px' }}>
                    Lier YouTube Music ou Spotify...
                  </span>
                </button>
              </Show>
            </div>
          </div>

          {/* Pinned Bottom Actions */}
          <div class="sidebar-pinned-bottom">
            <button
              class="sidebar-nav-btn"
              onClick={() => {
                refreshPlugins();
                setModal('settings');
              }}
              type="button"
            >
              <svg
                fill="none"
                height="16"
                stroke="currentColor"
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                viewBox="0 0 24 24"
                width="16"
              >
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
              <span>Paramètres</span>
            </button>

            <button
              class="sidebar-nav-btn"
              onClick={() => setLauncherOpen(true)}
              type="button"
            >
              <svg
                fill="none"
                height="16"
                stroke="currentColor"
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                viewBox="0 0 24 24"
                width="16"
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" x2="9" y1="12" y2="12" />
              </svg>
              <span>Changer de profil</span>
            </button>
          </div>
        </aside>

        {/* CENTER SCROLLABLE MAIN STREAM (#0D0D11) */}
        <main class="aura-main">
          {/* Integrated Center Header: Dynamic Greeting / View Title + Matte Search + Bell */}
          <header class="center-integrated-header">
            <div class="greeting-block">
              <h1>{headerTitle().title}</h1>
              <p>{headerTitle().subtitle}</p>
            </div>

            <div class="center-header-actions">
              <Show when={state().ytm.needsConsent}>
                <button
                  class="topbar-consent-btn"
                  onClick={() => window.auraApp.ytmConsent()}
                  title="Initialiser le moteur audio"
                  type="button"
                >
                  Activer l'audio
                </button>
              </Show>

              <form
                class="center-search-form"
                onSubmit={(e) => {
                  runSearch(e).catch(() => {});
                }}
              >
                <div class="topbar-search">
                  <svg
                    fill="none"
                    height="15"
                    stroke="currentColor"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    viewBox="0 0 24 24"
                    width="15"
                  >
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" x2="16.65" y1="21" y2="16.65" />
                  </svg>
                  <input
                    onInput={(e) => setSearchQuery(e.currentTarget.value)}
                    placeholder="Rechercher un titre, artiste, album..."
                    type="text"
                    value={searchQuery()}
                  />
                  <Show when={searchQuery().length > 0}>
                    <button
                      class="search-clear-btn"
                      onClick={() => setSearchQuery('')}
                      type="button"
                    >
                      ✕
                    </button>
                  </Show>
                </div>
              </form>

              <div class="dropdown-anchor" onClick={(e) => e.stopPropagation()}>
                <button
                  class="icon-circle-btn"
                  data-active={bellOpen()}
                  onClick={() => {
                    setProfileMenuOpen(false);
                    setBellOpen(!bellOpen());
                  }}
                  title="Notifications et activité"
                  type="button"
                >
                  <svg
                    fill="none"
                    height="16"
                    stroke="currentColor"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    viewBox="0 0 24 24"
                    width="16"
                  >
                    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                  </svg>
                  <Show when={state().recentHistory.length > 0}>
                    <span class="bell-dot" />
                  </Show>
                </button>

                <Show when={bellOpen()}>
                  <div class="aura-dropdown" style={{ 'min-width': '280px' }}>
                    <div class="dropdown-header-card">
                      <div>
                        <div
                          style={{ 'font-size': '13px', 'font-weight': '600' }}
                        >
                          Activité et rappels
                        </div>
                        <div
                          style={{
                            'color': 'var(--aura-muted)',
                            'font-size': '11px',
                          }}
                        >
                          Raccourcis et lectures récentes
                        </div>
                      </div>
                    </div>
                    <Show
                      fallback={
                        <div
                          style={{
                            'color': 'var(--aura-muted)',
                            'font-size': '12px',
                            'padding': '10px',
                          }}
                        >
                          Aucune nouvelle notification pour le moment.
                        </div>
                      }
                      when={state().recentHistory.length > 0}
                    >
                      <For each={state().recentHistory.slice(0, 4)}>
                        {(item) => (
                          <button
                            class="dropdown-item"
                            onClick={() => {
                              setBellOpen(false);
                              playTrackItem(item);
                            }}
                            type="button"
                          >
                            <span class="dropdown-item-left">{item.title}</span>
                            <span
                              style={{
                                'color': 'var(--aura-muted)',
                                'font-size': '11px',
                              }}
                            >
                              {formatAge(item.playedAt)}
                            </span>
                          </button>
                        )}
                      </For>
                    </Show>
                  </div>
                </Show>
              </div>
            </div>
          </header>

          {/* VIEW: HOME */}
          <Show when={view() === 'home'}>
            {/* 6 Compact Horizontal Resume Tiles (2 rows x 3 cols) */}
            <Show when={quickTiles().length > 0}>
              <div class="quick-tiles-grid">
                <For each={quickTiles()}>
                  {(tile) => (
                    <button
                      class="quick-tile"
                      onClick={() => {
                        if (tile.kind === 'song' || tile.kind === 'video') {
                          playTrackItem({
                            artist: tile.artist,
                            id: tile.id,
                            thumbnail: tile.thumbnail,
                            title: tile.title,
                          });
                        } else {
                          openCollection(tile.id, tile.kind, {
                            subtitle: tile.artist,
                            thumbnail: tile.thumbnail,
                            title: tile.title,
                          }).catch(() => {});
                        }
                      }}
                      title={`${tile.title}${tile.artist ? ` — ${tile.artist}` : ''}`}
                      type="button"
                    >
                      <div class="quick-tile-thumb">
                        <Show fallback={<span>♪</span>} when={tile.thumbnail}>
                          {(src) => <img alt={tile.title} src={src()} />}
                        </Show>
                      </div>
                      <div class="quick-tile-info">
                        <div class="quick-tile-title">{tile.title}</div>
                      </div>
                      <span class="quick-tile-play">
                        <svg
                          fill="currentColor"
                          height="12"
                          viewBox="0 0 24 24"
                          width="12"
                        >
                          <polygon points="7 5 19 12 7 19 7 5" />
                        </svg>
                      </span>
                    </button>
                  )}
                </For>
              </div>
            </Show>

            {/* Horizontal Matte Mood Chips */}
            <Show when={homeData().chips.length > 0}>
              <div class="chips-row">
                <button
                  class="chip-btn"
                  data-selected={selectedChipParams() === ''}
                  onClick={() => {
                    setSelectedChipParams('');
                    loadHome().catch(() => {});
                  }}
                  type="button"
                >
                  Tout
                </button>
                <For each={homeData().chips}>
                  {(chip) => (
                    <button
                      class="chip-btn"
                      data-selected={selectedChipParams() === chip.params}
                      onClick={() => {
                        setSelectedChipParams(chip.params);
                        loadHome(chip.params).catch(() => {});
                      }}
                      type="button"
                    >
                      {chip.label}
                    </button>
                  )}
                </For>
              </div>
            </Show>

            {/* Quick Réécouter shelf if user has history */}
            <Show when={state().recentHistory.length > 0}>
              <section class="shelf-block">
                <div class="shelf-header">
                  <h2 class="shelf-title">Réécouter</h2>
                </div>
                <div class="cards-grid">
                  <For each={state().recentHistory.slice(0, 6)}>
                    {(track) => (
                      <div
                        class="media-card"
                        onClick={() => playTrackItem(track)}
                      >
                        <div class="media-thumb-box">
                          <Show when={track.thumbnail}>
                            {(src) => <img alt={track.title} src={src()} />}
                          </Show>
                          <div class="media-hover-overlay">
                            <span />
                            <button
                              aria-label="Lire"
                              class="overlay-play-fab"
                              type="button"
                            >
                              <svg
                                fill="currentColor"
                                height="14"
                                viewBox="0 0 24 24"
                                width="14"
                              >
                                <polygon points="7 5 19 12 7 19 7 5" />
                              </svg>
                            </button>
                          </div>
                        </div>
                        <div class="media-title">{track.title}</div>
                        <div class="media-sub">{track.artist}</div>
                      </div>
                    )}
                  </For>
                </div>
              </section>
            </Show>

            <Show when={homeLoading() && homeData().shelves.length === 0}>
              <div
                style={{ 'color': 'var(--aura-muted)', 'font-size': '13px' }}
              >
                Chargement de votre sélection musicale...
              </div>
            </Show>

            <For each={homeData().shelves}>
              {(shelf) => (
                <section class="shelf-block">
                  <div class="shelf-header">
                    <h2 class="shelf-title">{shelf.title}</h2>
                  </div>
                  <div class="cards-grid">
                    <For each={shelf.items.slice(0, 12)}>
                      {(item) => (
                        <div
                          class="media-card"
                          onClick={() => {
                            if (item.kind === 'song' || item.kind === 'video') {
                              playTrackItem({
                                id: item.id,
                                artist: item.subtitle,
                                thumbnail: item.thumbnail,
                                title: item.title,
                              });
                            } else {
                              openCollection(item.id, item.kind, {
                                subtitle: item.subtitle,
                                thumbnail: item.thumbnail,
                                title: item.title,
                              }).catch(() => {});
                            }
                          }}
                        >
                          <div class="media-thumb-box">
                            <Show when={item.thumbnail}>
                              {(src) => <img alt={item.title} src={src()} />}
                            </Show>
                            <div class="media-hover-overlay">
                              <button
                                aria-label="Partager"
                                class="overlay-mini-btn"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  window.auraApp
                                    .share({
                                      artist: item.subtitle,
                                      id: item.id,
                                      title: item.title,
                                      type:
                                        item.kind === 'song' ||
                                        item.kind === 'video'
                                          ? 'track'
                                          : 'playlist',
                                    })
                                    .catch(() => {});
                                }}
                                title="Partager"
                                type="button"
                              >
                                <svg
                                  fill="none"
                                  height="12"
                                  stroke="currentColor"
                                  stroke-linecap="round"
                                  stroke-linejoin="round"
                                  stroke-width="2"
                                  viewBox="0 0 24 24"
                                  width="12"
                                >
                                  <circle cx="18" cy="5" r="3" />
                                  <circle cx="6" cy="12" r="3" />
                                  <circle cx="18" cy="19" r="3" />
                                  <line
                                    x1="8.59"
                                    x2="15.42"
                                    y1="13.51"
                                    y2="17.49"
                                  />
                                  <line
                                    x1="15.41"
                                    x2="8.59"
                                    y1="6.51"
                                    y2="10.49"
                                  />
                                </svg>
                              </button>
                              <button
                                aria-label="Lire"
                                class="overlay-play-fab"
                                type="button"
                              >
                                <svg
                                  fill="currentColor"
                                  height="14"
                                  viewBox="0 0 24 24"
                                  width="14"
                                >
                                  <polygon points="7 5 19 12 7 19 7 5" />
                                </svg>
                              </button>
                            </div>
                          </div>
                          <div class="media-title">{item.title}</div>
                          <div class="media-sub">{item.subtitle || 'Mix'}</div>
                        </div>
                      )}
                    </For>
                  </div>
                </section>
              )}
            </For>
          </Show>

          {/* VIEW: EXPLORE */}
          <Show when={view() === 'explore'}>
            <Show when={exploreLoading()}>
              <div
                style={{ 'color': 'var(--aura-muted)', 'font-size': '13px' }}
              >
                Chargement des découvertes...
              </div>
            </Show>
            <For each={exploreData()}>
              {(shelf) => (
                <section class="shelf-block">
                  <div class="shelf-header">
                    <h2 class="shelf-title">{shelf.title}</h2>
                  </div>
                  <div class="cards-grid">
                    <For each={shelf.items.slice(0, 12)}>
                      {(item) => (
                        <div
                          class="media-card"
                          onClick={() => {
                            if (item.kind === 'song' || item.kind === 'video') {
                              playTrackItem({
                                id: item.id,
                                artist: item.subtitle,
                                thumbnail: item.thumbnail,
                                title: item.title,
                              });
                            } else {
                              openCollection(item.id, item.kind, item).catch(
                                () => {},
                              );
                            }
                          }}
                        >
                          <div class="media-thumb-box">
                            <Show when={item.thumbnail}>
                              {(src) => <img alt={item.title} src={src()} />}
                            </Show>
                          </div>
                          <div class="media-title">{item.title}</div>
                          <div class="media-sub">{item.subtitle}</div>
                        </div>
                      )}
                    </For>
                  </div>
                </section>
              )}
            </For>
          </Show>

          {/* VIEW: SEARCH */}
          <Show when={view() === 'search'}>
            <Show when={searchLoading()}>
              <div
                style={{ 'color': 'var(--aura-muted)', 'font-size': '13px' }}
              >
                Recherche dans le catalogue musical...
              </div>
            </Show>

            <Show when={!searchLoading() && searchData()}>
              {(data) => (
                <>
                  <Show when={data().songs.length > 0}>
                    <section class="shelf-block">
                      <div class="shelf-header">
                        <h2 class="shelf-title">Titres</h2>
                      </div>
                      <div class="tracks-list">
                        <For each={data().songs}>
                          {(song, idx) => (
                            <div
                              class="track-row"
                              data-playing={
                                state().nowPlaying?.videoId === song.id
                              }
                              onClick={() =>
                                playTrackItem({
                                  id: song.id,
                                  artist: song.subtitle,
                                  durationSeconds: song.durationSeconds,
                                  thumbnail: song.thumbnail,
                                  title: song.title,
                                })
                              }
                            >
                              <span class="track-index">{idx() + 1}</span>
                              <div class="track-thumb">
                                <Show when={song.thumbnail}>
                                  {(src) => (
                                    <img alt={song.title} src={src()} />
                                  )}
                                </Show>
                              </div>
                              <div class="track-meta">
                                <div class="track-title">{song.title}</div>
                                <div class="track-sub">{song.subtitle}</div>
                              </div>
                              <div
                                class="track-actions"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  class="row-icon-btn"
                                  onClick={() => {
                                    window.auraApp
                                      .toggleFavorite({
                                        id: song.id,
                                        artist: song.subtitle,
                                        thumbnail: song.thumbnail,
                                        title: song.title,
                                      })
                                      .catch(() => {});
                                  }}
                                  title="Ajouter aux favoris"
                                  type="button"
                                >
                                  ♥
                                </button>
                                <button
                                  class="row-icon-btn"
                                  onClick={() => {
                                    window.auraApp
                                      .share({
                                        artist: song.subtitle,
                                        id: song.id,
                                        title: song.title,
                                        type: 'track',
                                      })
                                      .catch(() => {});
                                  }}
                                  title="Partager"
                                  type="button"
                                >
                                  ↗
                                </button>
                              </div>
                            </div>
                          )}
                        </For>
                      </div>
                    </section>
                  </Show>

                  <Show when={data().albums.length > 0}>
                    <section class="shelf-block">
                      <div class="shelf-header">
                        <h2 class="shelf-title">Albums</h2>
                      </div>
                      <div class="cards-grid">
                        <For each={data().albums}>
                          {(item) => (
                            <div
                              class="media-card"
                              onClick={() => {
                                openCollection(item.id, 'album', item).catch(
                                  () => {},
                                );
                              }}
                            >
                              <div class="media-thumb-box">
                                <Show when={item.thumbnail}>
                                  {(src) => (
                                    <img alt={item.title} src={src()} />
                                  )}
                                </Show>
                              </div>
                              <div class="media-title">{item.title}</div>
                              <div class="media-sub">{item.subtitle}</div>
                            </div>
                          )}
                        </For>
                      </div>
                    </section>
                  </Show>

                  <Show when={data().playlists.length > 0}>
                    <section class="shelf-block">
                      <div class="shelf-header">
                        <h2 class="shelf-title">Playlists</h2>
                      </div>
                      <div class="cards-grid">
                        <For each={data().playlists}>
                          {(item) => (
                            <div
                              class="media-card"
                              onClick={() => {
                                openCollection(item.id, 'playlist', item).catch(
                                  () => {},
                                );
                              }}
                            >
                              <div class="media-thumb-box">
                                <Show when={item.thumbnail}>
                                  {(src) => (
                                    <img alt={item.title} src={src()} />
                                  )}
                                </Show>
                              </div>
                              <div class="media-title">{item.title}</div>
                              <div class="media-sub">{item.subtitle}</div>
                            </div>
                          )}
                        </For>
                      </div>
                    </section>
                  </Show>
                </>
              )}
            </Show>
          </Show>

          {/* VIEW: COLLECTION / PLAYLIST / ALBUM */}
          <Show when={view() === 'collection' && collection()}>
            {(col) => (
              <>
                <div class="collection-hero">
                  <Show when={col().thumbnail}>
                    {(src) => (
                      <img
                        alt={col().title}
                        class="collection-cover"
                        src={src()}
                      />
                    )}
                  </Show>
                  <div style={{ 'flex': '1', 'min-width': '0' }}>
                    <h1 style={{ 'font-size': '24px', 'font-weight': '800' }}>
                      {col().title}
                    </h1>
                    <p
                      style={{
                        'color': 'var(--aura-muted)',
                        'font-size': '13px',
                        'margin-top': '4px',
                      }}
                    >
                      {col().subtitle} • {col().tracks.length} titres
                    </p>
                    <div
                      style={{
                        'display': 'flex',
                        'gap': '10px',
                        'margin-top': '14px',
                      }}
                    >
                      <button
                        class="btn-accent"
                        onClick={() => {
                          const first = col().tracks[0];
                          if (first) {
                            playTrackItem(
                              first,
                              col().kind === 'playlist' &&
                                !first.id.startsWith('sp:')
                                ? col().id
                                : undefined,
                            );
                          }
                        }}
                        type="button"
                      >
                        ▶ Tout lire
                      </button>
                      <button
                        class="btn-secondary"
                        onClick={() => {
                          window.auraApp
                            .share({
                              id: col().id,
                              source: activeCollectionKey().startsWith(
                                'spotify:',
                              )
                                ? 'spotify'
                                : 'ytm',
                              title: col().title,
                              type: 'playlist',
                            })
                            .catch(() => {});
                        }}
                        type="button"
                      >
                        Partager
                      </button>
                    </div>
                  </div>
                </div>

                <Show when={collectionLoading()}>
                  <div
                    style={{
                      'color': 'var(--aura-muted)',
                      'font-size': '13px',
                    }}
                  >
                    Chargement des pistes...
                  </div>
                </Show>

                <div class="tracks-list">
                  <For each={col().tracks}>
                    {(track, idx) => (
                      <div
                        class="track-row"
                        data-playing={state().nowPlaying?.videoId === track.id}
                        onClick={() =>
                          playTrackItem(
                            track,
                            col().kind === 'playlist' &&
                              !track.id.startsWith('sp:')
                              ? col().id
                              : undefined,
                          )
                        }
                      >
                        <span class="track-index">{idx() + 1}</span>
                        <div class="track-thumb">
                          <Show when={track.thumbnail}>
                            {(src) => <img alt={track.title} src={src()} />}
                          </Show>
                        </div>
                        <div class="track-meta">
                          <div class="track-title">{track.title}</div>
                          <div class="track-sub">{track.artist}</div>
                        </div>
                        <div
                          class="track-actions"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            class="row-icon-btn"
                            onClick={() => {
                              window.auraApp
                                .share({
                                  artist: track.artist,
                                  id: track.id,
                                  title: track.title,
                                  type: 'track',
                                })
                                .catch(() => {});
                            }}
                            title="Partager ce titre"
                            type="button"
                          >
                            ↗
                          </button>
                        </div>
                        <Show when={track.durationSeconds}>
                          {(sec) => (
                            <span class="row-duration">
                              {formatTime(sec())}
                            </span>
                          )}
                        </Show>
                      </div>
                    )}
                  </For>
                </div>
              </>
            )}
          </Show>

          {/* VIEW: LYRICS */}
          <Show when={view() === 'lyrics'}>
            <Show
              fallback={
                <div class="empty-box">
                  Lancez un morceau pour afficher les paroles synchronisées en
                  temps réel.
                </div>
              }
              when={state().nowPlaying}
            >
              {(np) => (
                <div class="lyrics-view">
                  <div class="lyrics-cover-card">
                    <Show when={np().thumbnail}>
                      {(src) => <img alt={np().title} src={src()} />}
                    </Show>
                    <div>
                      <div
                        style={{ 'font-size': '16px', 'font-weight': '700' }}
                      >
                        {np().title}
                      </div>
                      <div
                        style={{
                          'color': 'var(--aura-muted)',
                          'font-size': '13px',
                        }}
                      >
                        {np().artist}
                      </div>
                    </div>
                  </div>

                  <div class="lyrics-lines">
                    <Show when={lyricsLoading()}>
                      <div style={{ color: 'var(--aura-muted)' }}>
                        Recherche des paroles...
                      </div>
                    </Show>
                    <Show
                      when={
                        !lyricsLoading() &&
                        (lyricsData()?.synced.length ?? 0) > 0
                      }
                    >
                      <For each={lyricsData()?.synced ?? []}>
                        {(line, idx) => (
                          <div
                            class="lyric-line"
                            data-active={activeLyricIndex() === idx()}
                            onClick={() =>
                              window.auraApp.control(
                                'seekTo',
                                Math.floor(line.timeMs / 1000),
                              )
                            }
                          >
                            {line.text}
                          </div>
                        )}
                      </For>
                    </Show>
                    <Show
                      when={
                        !lyricsLoading() &&
                        (lyricsData()?.synced.length ?? 0) === 0 &&
                        lyricsData()?.plain
                      }
                    >
                      <pre
                        style={{
                          'font-family': 'inherit',
                          'font-size': '15px',
                          'line-height': '1.65',
                          'white-space': 'pre-wrap',
                        }}
                      >
                        {lyricsData()?.plain}
                      </pre>
                    </Show>
                    <Show
                      when={
                        !lyricsLoading() &&
                        (lyricsData()?.synced.length ?? 0) === 0 &&
                        !lyricsData()?.plain
                      }
                    >
                      <div class="empty-box">
                        Aucune parole disponible pour ce titre.
                      </div>
                    </Show>
                  </div>
                </div>
              )}
            </Show>
          </Show>

          {/* VIEW: LIBRARY */}
          <Show when={view() === 'library'}>
            <div class="tabs-bar" style={{ 'margin-bottom': '16px' }}>
              <button
                class="tab-pill"
                data-active={libraryTab() === 'recent'}
                onClick={() => setLibraryTab('recent')}
                type="button"
              >
                Ajouts récents ({recentCombined().length})
              </button>
              <button
                class="tab-pill"
                data-active={libraryTab() === 'favorites'}
                onClick={() => setLibraryTab('favorites')}
                type="button"
              >
                Favoris ({state().favorites.length})
              </button>
              <button
                class="tab-pill"
                data-active={libraryTab() === 'downloads'}
                onClick={() => setLibraryTab('downloads')}
                type="button"
              >
                Téléchargements ({state().downloads.length})
              </button>
              <button
                class="tab-pill"
                data-active={libraryTab() === 'albums'}
                onClick={() => setLibraryTab('albums')}
                type="button"
              >
                Albums ({libraryAlbums().length})
              </button>
              <button
                class="tab-pill"
                data-active={libraryTab() === 'artists'}
                onClick={() => setLibraryTab('artists')}
                type="button"
              >
                Artistes ({libraryArtists().length})
              </button>
              <button
                class="tab-pill"
                data-active={libraryTab() === 'history'}
                onClick={() => setLibraryTab('history')}
                type="button"
              >
                Historique ({state().recentHistory.length})
              </button>
            </div>

            <Show when={libraryTab() === 'recent'}>
              <Show
                fallback={
                  <div class="empty-box">
                    Vos ajouts et lectures récents apparaîtront ici.
                  </div>
                }
                when={recentCombined().length > 0}
              >
                <div class="tracks-list">
                  <For each={recentCombined()}>
                    {(track, idx) => (
                      <div
                        class="track-row"
                        onClick={() => playTrackItem(track)}
                      >
                        <span class="track-index">{idx() + 1}</span>
                        <div class="track-thumb">
                          <Show when={track.thumbnail}>
                            {(src) => <img alt={track.title} src={src()} />}
                          </Show>
                        </div>
                        <div class="track-meta">
                          <div class="track-title">{track.title}</div>
                          <div class="track-sub">{track.artist}</div>
                        </div>
                      </div>
                    )}
                  </For>
                </div>
              </Show>
            </Show>

            <Show when={libraryTab() === 'albums'}>
              <Show
                fallback={
                  <div class="empty-box">
                    Aucun album enregistré pour le moment.
                  </div>
                }
                when={libraryAlbums().length > 0}
              >
                <div class="cards-grid">
                  <For each={libraryAlbums()}>
                    {(alb) => (
                      <div
                        class="media-card"
                        onClick={() => {
                          if (
                            alb.id.startsWith('MPRE') ||
                            alb.id.startsWith('OL')
                          ) {
                            openCollection(alb.id, 'album', {
                              subtitle: alb.subtitle,
                              thumbnail: alb.thumbnail,
                              title: alb.title,
                            }).catch(() => {});
                          } else {
                            setSearchQuery(`${alb.title} ${alb.subtitle}`);
                            runSearch().catch(() => {});
                          }
                        }}
                      >
                        <div class="media-thumb-box">
                          <Show when={alb.thumbnail}>
                            {(src) => <img alt={alb.title} src={src()} />}
                          </Show>
                        </div>
                        <div class="media-title">{alb.title}</div>
                        <div class="media-sub">{alb.subtitle}</div>
                      </div>
                    )}
                  </For>
                </div>
              </Show>
            </Show>

            <Show when={libraryTab() === 'artists'}>
              <Show
                fallback={
                  <div class="empty-box">
                    Écoutez des titres pour remplir votre liste d'artistes.
                  </div>
                }
                when={libraryArtists().length > 0}
              >
                <div class="cards-grid">
                  <For each={libraryArtists()}>
                    {(art) => (
                      <div
                        class="media-card"
                        onClick={() => {
                          setSearchQuery(art.name);
                          runSearch().catch(() => {});
                        }}
                      >
                        <div
                          class="media-thumb-box"
                          style={{ 'border-radius': '9999px' }}
                        >
                          <Show when={art.thumbnail}>
                            {(src) => <img alt={art.name} src={src()} />}
                          </Show>
                        </div>
                        <div class="media-title">{art.name}</div>
                        <div class="media-sub">
                          {art.count} écoute{art.count > 1 ? 's' : ''}
                        </div>
                      </div>
                    )}
                  </For>
                </div>
              </Show>
            </Show>

            <Show when={libraryTab() === 'downloads'}>
              <div
                style={{
                  'display': 'flex',
                  'justify-content': 'space-between',
                  'margin-bottom': '12px',
                }}
              >
                <span
                  style={{ 'color': 'var(--aura-muted)', 'font-size': '12px' }}
                >
                  Dossier : {state().downloadsDir}
                </span>
                <button
                  class="btn-secondary"
                  onClick={() => window.auraApp.openDownloadsDir()}
                  type="button"
                >
                  Ouvrir le dossier
                </button>
              </div>
              <div class="tracks-list">
                <For each={state().downloads}>
                  {(dl) => (
                    <div
                      class="track-row"
                      onClick={() => window.auraApp.revealFile(dl.filePath)}
                    >
                      <div class="track-thumb">♪</div>
                      <div class="track-meta">
                        <div class="track-title">{dl.name}</div>
                        <div class="track-sub">{dl.format}</div>
                      </div>
                      <span class="activity-age">
                        {formatAge(dl.modifiedAt)}
                      </span>
                    </div>
                  )}
                </For>
              </div>
            </Show>

            <Show when={libraryTab() === 'favorites'}>
              <div class="tracks-list">
                <For each={state().favorites}>
                  {(track, idx) => (
                    <div class="track-row" onClick={() => playTrackItem(track)}>
                      <span class="track-index">{idx() + 1}</span>
                      <div class="track-thumb">
                        <Show when={track.thumbnail}>
                          {(src) => <img alt={track.title} src={src()} />}
                        </Show>
                      </div>
                      <div class="track-meta">
                        <div class="track-title">{track.title}</div>
                        <div class="track-sub">{track.artist}</div>
                      </div>
                    </div>
                  )}
                </For>
              </div>
            </Show>

            <Show when={libraryTab() === 'history'}>
              <div class="tracks-list">
                <For each={state().recentHistory}>
                  {(track, idx) => (
                    <div class="track-row" onClick={() => playTrackItem(track)}>
                      <span class="track-index">{idx() + 1}</span>
                      <div class="track-thumb">
                        <Show when={track.thumbnail}>
                          {(src) => <img alt={track.title} src={src()} />}
                        </Show>
                      </div>
                      <div class="track-meta">
                        <div class="track-title">{track.title}</div>
                        <div class="track-sub">{track.artist}</div>
                      </div>
                    </div>
                  )}
                </For>
              </div>
            </Show>
          </Show>

          {/* VIEW: QUEUE */}
          <Show when={view() === 'queue'}>
            <div class="tracks-list">
              <For each={queue()}>
                {(qItem) => (
                  <div
                    class="track-row"
                    data-playing={qItem.selected}
                    onClick={() =>
                      window.auraApp.control('setQueueIndex', qItem.index)
                    }
                  >
                    <span class="track-index">{qItem.index + 1}</span>
                    <div class="track-thumb">
                      <Show when={qItem.thumbnail}>
                        {(src) => <img alt={qItem.title} src={src()} />}
                      </Show>
                    </div>
                    <div class="track-meta">
                      <div class="track-title">{qItem.title}</div>
                      <div class="track-sub">{qItem.artist}</div>
                    </div>
                    <span class="row-duration">{qItem.duration}</span>
                  </div>
                )}
              </For>
            </div>
          </Show>

          {/* VIEW: USER PROFILE PAGE */}
          <Show when={view() === 'profile'}>
            <ProfilePage
              onCreatePlaylist={() => {
                setTrackToSave(null);
                setModal('playlist');
              }}
              onEditProfile={() => setModal('profile')}
              onOpenPlaylist={(id, kind, meta) => {
                openCollection(id, kind, meta).catch(() => {});
              }}
              onPlayTrack={(track) => playTrackItem(track)}
              onSwitchProfile={() => setLauncherOpen(true)}
              state={state()}
            />
          </Show>
        </main>

        {/* RIGHT PROFILE + RECENT ACTIVITY PANEL (~280px matte #14141A) */}
        <aside class="aura-right-panel">
          <div class="right-profile-row" onClick={(e) => e.stopPropagation()}>
            <button
              class="profile-trigger"
              data-open={profileMenuOpen()}
              onClick={() => {
                setBellOpen(false);
                setProfileMenuOpen(!profileMenuOpen());
              }}
              type="button"
            >
              <ProfileAvatarImg
                avatarDataUrl={state().profile.avatarDataUrl}
                avatarPresetId={state().profile.avatarPresetId}
                class="profile-avatar"
                name={state().profile.displayName}
              />
              <div class="profile-meta-stack">
                <span class="profile-name-inline">
                  {state().profile.displayName}
                </span>
                <span class="profile-sub-inline">
                  {state().ytm.connected
                    ? 'YouTube Music lié'
                    : state().profile.subtitle || 'Profil local'}
                </span>
              </div>
              <svg
                fill="none"
                height="13"
                stroke="currentColor"
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                viewBox="0 0 24 24"
                width="13"
              >
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>

            <Show when={profileMenuOpen()}>
              <div class="aura-dropdown">
                <div class="dropdown-header-card">
                  <ProfileAvatarImg
                    avatarDataUrl={state().profile.avatarDataUrl}
                    avatarPresetId={state().profile.avatarPresetId}
                    class="dropdown-avatar-lg"
                    name={state().profile.displayName}
                  />
                  <div>
                    <div
                      style={{ 'font-size': '13.5px', 'font-weight': '600' }}
                    >
                      {state().profile.displayName}
                    </div>
                    <div
                      style={{
                        'color': 'var(--aura-muted)',
                        'font-size': '11px',
                      }}
                    >
                      {state().ytm.connected
                        ? 'YouTube Music connecté'
                        : 'Profil local'}
                    </div>
                  </div>
                </div>

                <button
                  class="dropdown-item"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    setView('profile');
                  }}
                  type="button"
                >
                  <span class="dropdown-item-left">Voir mon profil</span>
                </button>

                <button
                  class="dropdown-item"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    setModal('profile');
                  }}
                  type="button"
                >
                  <span class="dropdown-item-left">Modifier le profil</span>
                </button>

                <button
                  class="dropdown-item"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    setLauncherOpen(true);
                  }}
                  type="button"
                >
                  <span class="dropdown-item-left">Changer de profil</span>
                </button>

                <button
                  class="dropdown-item"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    setModal('accounts');
                  }}
                  type="button"
                >
                  <span class="dropdown-item-left">
                    Comptes connectés (YTM / Spotify)
                  </span>
                </button>

                <button
                  class="dropdown-item"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    refreshPlugins();
                    setModal('settings');
                  }}
                  type="button"
                >
                  <span class="dropdown-item-left">Paramètres Soundstream</span>
                </button>

                <button
                  class="dropdown-item"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    window.auraApp.toggleMiniPlayer();
                  }}
                  type="button"
                >
                  <span class="dropdown-item-left">
                    Mini-lecteur bureau (Ctrl+Shift+M)
                  </span>
                </button>

                <button
                  class="dropdown-item"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    window.auraApp.share({ type: 'app' }).catch(() => {});
                  }}
                  type="button"
                >
                  <span class="dropdown-item-left">Partager l'application</span>
                </button>

                <div class="dropdown-divider" />

                <button
                  class="dropdown-item"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    window.auraApp.openAbout();
                  }}
                  type="button"
                >
                  <span class="dropdown-item-left">À propos de Soundstream</span>
                </button>
              </div>
            </Show>
          </div>

          <section class="panel-sec">
            <div class="panel-head">
              <h3>Écoutés récemment</h3>
              <Show when={state().recentHistory.length > 0}>
                <button
                  class="panel-action-link"
                  onClick={() => {
                    window.auraApp.clearHistory().catch(() => {});
                  }}
                  type="button"
                >
                  Effacer
                </button>
              </Show>
            </div>

            <Show
              fallback={
                <div class="empty-box">
                  Lancez un titre pour retrouver votre historique en 1 clic.
                </div>
              }
              when={state().recentHistory.length > 0}
            >
              <For each={state().recentHistory.slice(0, 8)}>
                {(track) => (
                  <button
                    class="activity-row"
                    onClick={() => playTrackItem(track)}
                    type="button"
                  >
                    <div class="activity-thumb">
                      <Show fallback={<span>♪</span>} when={track.thumbnail}>
                        {(src) => <img alt={track.title} src={src()} />}
                      </Show>
                    </div>
                    <div class="activity-meta">
                      <div class="activity-title">{track.title}</div>
                      <div class="activity-sub">{track.artist}</div>
                    </div>
                    <span class="activity-age">
                      {formatAge(track.playedAt)}
                    </span>
                  </button>
                )}
              </For>
            </Show>
          </section>

          <section class="panel-sec">
            <div class="panel-head">
              <h3>Téléchargements</h3>
              <button
                class="panel-action-link"
                onClick={() => window.auraApp.openDownloadsDir()}
                type="button"
              >
                Ouvrir
              </button>
            </div>

            <Show when={state().nowPlaying}>
              {(np) => (
                <button
                  class="dl-now-btn"
                  onClick={() => {
                    showToast('Téléchargement MP3 lancé...');
                    window.auraApp.downloadSong(np().url).catch(() => {});
                  }}
                  type="button"
                >
                  ↓ Télécharger le titre actuel
                </button>
              )}
            </Show>

            <Show
              fallback={
                <div class="empty-box">
                  Vos morceaux téléchargés apparaîtront ici.
                </div>
              }
              when={state().downloads.length > 0}
            >
              <For each={state().downloads.slice(0, 5)}>
                {(item) => (
                  <button
                    class="activity-row"
                    onClick={() => window.auraApp.revealFile(item.filePath)}
                    type="button"
                  >
                    <div class="activity-thumb">♪</div>
                    <div class="activity-meta">
                      <div class="activity-title">{item.name}</div>
                      <div class="activity-sub">{item.format}</div>
                    </div>
                    <span class="activity-age">
                      {formatAge(item.modifiedAt)}
                    </span>
                  </button>
                )}
              </For>
            </Show>
          </section>
        </aside>
      </div>

      {/* FLOATING SMARTPHONE MINI / EXPANDED PLAYER (BOTTOM-LEFT) */}
      <FloatingPlayer
        durationSec={durationSec()}
        elapsedSec={elapsedSec()}
        isPaused={isPausedState()}
        mediaMode={mediaMode()}
        metadata={trackMeta()}
        onNavigateTarget={handleNavigateTarget}
        onOpenAbout={() => window.auraApp.openAbout()}
        onOpenFullscreen={(tab) => openFullscreen(tab)}
        onSaveToPlaylist={handleSaveToPlaylist}
        onSeekClick={handleSeekClick}
        onSetMediaMode={handleSetMediaMode}
        onToast={showToast}
        onToggleBassBoost={handleToggleBassBoost}
        queue={queue()}
        state={state()}
        tintColor={playerTint()}
        videoStatusMsg={videoStatusMsg()}
        videoStream={videoStream()}
      />

      {/* 2-COLUMN 4-TAB FULLSCREEN PLAYER OVERLAY */}
      <Show when={fullscreenOpen()}>
        <FullscreenPlayer
          activeLyricIndex={activeLyricIndex()}
          activeTab={fullscreenTab()}
          commentsData={commentsData()}
          commentsLoading={commentsLoading()}
          durationSec={durationSec()}
          elapsedSec={elapsedSec()}
          isPaused={isPausedState()}
          lyricsData={lyricsData()}
          lyricsLoading={lyricsLoading()}
          mediaMode={mediaMode()}
          metadata={trackMeta()}
          onClose={() => setFullscreenOpen(false)}
          onOpenCollection={(id, kind, meta) => {
            openCollection(id, kind, meta).catch(() => {});
          }}
          onPlayTrack={(track) => playTrackItem(track)}
          onSaveToPlaylist={handleSaveToPlaylist}
          onSeekClick={handleSeekClick}
          onSetMediaMode={handleSetMediaMode}
          onTabChange={(tab) => setFullscreenTab(tab)}
          onToast={showToast}
          queue={queue()}
          relatedLoading={relatedLoading()}
          relatedShelves={relatedShelves()}
          state={state()}
          tintColor={playerTint()}
          videoStatusMsg={videoStatusMsg()}
          videoStream={videoStream()}
        />
      </Show>

      {/* MODALS */}
      <Show when={modal() === 'profile'}>
        <ProfileModal
          onClose={() => setModal(null)}
          onToast={showToast}
          state={state()}
        />
      </Show>

      <Show when={modal() === 'playlist'}>
        <PlaylistModal
          onClose={() => {
            setModal(null);
            setTrackToSave(null);
          }}
          onToast={showToast}
          state={state()}
          trackToSave={trackToSave()}
        />
      </Show>

      <Show when={modal() === 'accounts'}>
        <AccountsModal
          onClose={() => setModal(null)}
          onToast={showToast}
          state={state()}
        />
      </Show>

      <Show when={modal() === 'settings'}>
        <SettingsModal
          onClose={() => setModal(null)}
          onRefreshPlugins={refreshPlugins}
          onToast={showToast}
          plugins={pluginsList()}
          state={state()}
        />
      </Show>

      <Show when={launcherOpen()}>
        <ProfileLauncher
          activeProfileId={state().activeProfileId}
          canClose={state().profiles.length > 0}
          onClose={() => setLauncherOpen(false)}
          onSelectProfile={(id) => {
            handleSelectProfile(id).catch(() => {});
          }}
          onToast={showToast}
          profiles={state().profiles}
        />
      </Show>

      <Show when={toastMsg()}>
        <div class="toast-banner">{toastMsg()}</div>
      </Show>
    </div>
  );
};
