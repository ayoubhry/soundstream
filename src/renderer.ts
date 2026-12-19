import i18next from 'i18next';
import { setTheme } from 'mdui/functions/setTheme.js';
import 'mdui/mdui.css';
import 'mdui';

import { loadI18n, setLanguage, t as i18t } from '@/i18n';
import {
  defaultTrustedTypePolicy,
  registerWindowDefaultTrustedTypePolicy,
} from '@/utils/trusted-types';

import {
  createContext,
  forceLoadRendererPlugin,
  forceUnloadRendererPlugin,
  getAllLoadedRendererPlugins,
  getLoadedRendererPlugin,
  loadAllRendererPlugins,
} from './loader/renderer';
import { startingPages } from './providers/extracted-data';
import { setupSongInfo } from './providers/song-info-front';

import type { MusicPlayer } from '@/types/music-player';
import type { MusicPlayerAppElement } from '@/types/music-player-app-element';
import type { QueueResponse } from '@/types/music-player-desktop-internal';
import type { PluginConfig } from '@/types/plugins';
import type { QueueElement } from '@/types/queue';
import type { SearchBoxElement } from '@/types/search-box-element';

const isYtmHost =
  location.hostname === 'music.\u0079\u006f\u0075\u0074\u0075\u0062\u0065.com';
setTheme(isYtmHost ? 'dark' : 'light');

if (!isYtmHost) {
  const lightFallbackStyle = new CSSStyleSheet();
  lightFallbackStyle.replaceSync(
    'html, body { background-color: #ffffff !important; color-scheme: light !important; }',
  );
  document.adoptedStyleSheets = [
    ...document.adoptedStyleSheets,
    lightFallbackStyle,
  ];
}

let api: (Element & MusicPlayer) | null = null;
let isPluginLoaded = false;
let isApiLoaded = false;
let firstDataLoaded = false;

registerWindowDefaultTrustedTypePolicy();

async function listenForApiLoad() {
  if (!isApiLoaded) {
    api = document.querySelector('#movie_player');
    if (api) {
      await onApiLoaded();

      return;
    }
  }
}

async function onApiLoaded() {
  // Workaround for macOS traffic lights
  {
    let osType = 'Unknown';
    if (window.electronIs.osx()) {
      osType = 'Macintosh';
    } else if (window.electronIs.windows()) {
      osType = 'Windows';
    } else if (window.electronIs.linux()) {
      osType = 'Linux';
    }
    document.documentElement.setAttribute('data-os', osType);
  }

  // Workaround for #2459
  document
    .querySelector('button.video-button.ytmusic-av-toggle')
    ?.addEventListener('click', () =>
      window.dispatchEvent(new Event('resize')),
    );

  const getRepeatMode = (): 'NONE' | 'ALL' | 'ONE' => {
    const mode = document
      .querySelector<HTMLElement>('ytmusic-player-bar')
      ?.getAttribute('repeat-mode');
    if (mode === 'ALL' || mode === 'ONE') return mode;
    return 'NONE';
  };

  const isShuffled = () => {
    const isShuffled =
      document
        .querySelector<HTMLElement>('ytmusic-player-bar')
        ?.attributes.getNamedItem('shuffle-on') ?? null;

    return isShuffled !== null;
  };

  const emitPlayerModesState = () => {
    window.ipcRenderer.send('peard:player-modes-state', {
      shuffleEnabled: isShuffled(),
      repeatMode: getRepeatMode(),
    });
  };

  // Keep UI shuffle & repeat buttons synchronized whenever YTM mutates player-bar attributes
  const playerBarEl = document.querySelector<HTMLElement>('ytmusic-player-bar');
  if (playerBarEl) {
    const modesObserver = new MutationObserver(() => {
      emitPlayerModesState();
    });
    modesObserver.observe(playerBarEl, {
      attributes: true,
      attributeFilter: ['repeat-mode', 'shuffle-on'],
    });
  }

  const pushQueueSnapshot = () => {
    const queue = document.querySelector<QueueElement>('#queue');
    if (!queue?.queue) return;
    window.ipcRenderer.send('peard:get-queue-response', {
      items: queue.queue.getItems(),
      autoPlaying: queue.queue.autoPlaying,
      continuation: queue.queue.continuation,
    } satisfies QueueResponse);
  };

  window.ipcRenderer.on('peard:previous-video', () => {
    const btn = document.querySelector<HTMLElement>(
      '.previous-button.ytmusic-player-bar',
    );
    if (btn) {
      btn.click();
    } else {
      (
        api as
          | (Element & MusicPlayer & { previousVideo?: () => void })
          | undefined
      )?.previousVideo?.();
    }
    setTimeout(() => {
      pushQueueSnapshot();
      emitPlayerModesState();
    }, 350);
  });
  window.ipcRenderer.on('peard:next-video', () => {
    const btn = document.querySelector<HTMLElement>(
      '.next-button.ytmusic-player-bar',
    );
    if (btn) {
      btn.click();
    } else {
      (
        api as (Element & MusicPlayer & { nextVideo?: () => void }) | undefined
      )?.nextVideo?.();
    }
    setTimeout(() => {
      pushQueueSnapshot();
      emitPlayerModesState();
    }, 350);
  });
  window.ipcRenderer.on('peard:play', (_) => {
    api?.playVideo();
  });
  window.ipcRenderer.on('peard:pause', (_) => {
    api?.pauseVideo();
  });
  window.ipcRenderer.on('peard:toggle-play', (_) => {
    if (api?.getPlayerState() === 2) api?.playVideo();
    else api?.pauseVideo();
  });
  window.ipcRenderer.on('peard:seek-to', (_, t: number) => api!.seekTo(t));
  window.ipcRenderer.on('peard:seek-by', (_, t: number) => api!.seekBy(t));
  window.ipcRenderer.on('peard:shuffle', () => {
    const bar = document.querySelector<
      HTMLElement & {
        onShuffleButtonClick?: () => void;
        queue?: {
          shuffle?: () => void;
          getItems?: () => Array<Record<string, unknown>>;
          getCurrentItemIndex?: () => number;
        };
      }
    >('ytmusic-player-bar');
    const queueEl = document.querySelector<QueueElement>('#queue');

    const snapshotIds = () =>
      (queueEl?.queue.getItems() ?? []).map((it) => {
        const r =
          it?.playlistPanelVideoRenderer ??
          it?.playlistPanelVideoWrapperRenderer?.primaryRenderer
            ?.playlistPanelVideoRenderer;
        return r?.videoId ?? '';
      });

    const beforeIds = snapshotIds();
    const curIdx = bar?.queue?.getCurrentItemIndex?.() ?? 0;

    if (typeof bar?.onShuffleButtonClick === 'function') {
      bar.onShuffleButtonClick();
    } else {
      bar?.queue?.shuffle?.();
    }

    setTimeout(() => {
      const afterIds = snapshotIds();
      const sameOrder =
        beforeIds.length > curIdx + 2 &&
        beforeIds.length === afterIds.length &&
        beforeIds
          .slice(curIdx + 1)
          .every((id, i) => id === afterIds[curIdx + 1 + i]);

      if (sameOrder && queueEl) {
        const start = Math.max(0, curIdx + 1);
        for (let i = afterIds.length - 1; i > start; i--) {
          const j = start + Math.floor(Math.random() * (i - start + 1));
          if (i !== j) {
            queueEl.dispatch({
              type: 'MOVE_ITEM',
              payload: { fromIndex: i, toIndex: j },
            });
          }
        }
      }

      setTimeout(() => {
        window.ipcRenderer.send('peard:get-shuffle-response', isShuffled());
        emitPlayerModesState();
        pushQueueSnapshot();
      }, 120);
    }, 120);
  });

  window.ipcRenderer.on('peard:get-shuffle', () => {
    window.ipcRenderer.send('peard:get-shuffle-response', isShuffled());
    emitPlayerModesState();
  });

  window.ipcRenderer.on(
    'peard:update-like',
    (_, status: 'LIKE' | 'DISLIKE' = 'LIKE') => {
      document
        .querySelector<
          HTMLElement & { updateLikeStatus: (status: string) => void }
        >('#like-button-renderer')
        ?.updateLikeStatus(status);
    },
  );
  window.ipcRenderer.on('peard:switch-repeat', (_, repeat = 1) => {
    for (let i = 0; i < repeat; i++) {
      document
        .querySelector<HTMLElement & { onRepeatButtonClick: () => void }>(
          'ytmusic-player-bar',
        )
        ?.onRepeatButtonClick();
    }
    setTimeout(() => {
      emitPlayerModesState();
    }, 60);
  });
  window.ipcRenderer.on('peard:update-volume', (_, volume: number) => {
    document
      .querySelector<HTMLElement & { updateVolume: (volume: number) => void }>(
        'ytmusic-player-bar',
      )
      ?.updateVolume(volume);
  });

  const isFullscreen = () => {
    const isFullscreen =
      document
        .querySelector<HTMLElement>('ytmusic-player-bar')
        ?.attributes.getNamedItem('player-fullscreened') ?? null;

    return isFullscreen !== null;
  };

  const clickFullscreenButton = (isFullscreenValue: boolean) => {
    const fullscreen = isFullscreen();
    if (isFullscreenValue === fullscreen) {
      return;
    }

    if (fullscreen) {
      document.querySelector<HTMLElement>('.exit-fullscreen-button')?.click();
    } else {
      document.querySelector<HTMLElement>('.fullscreen-button')?.click();
    }
  };

  window.ipcRenderer.on('peard:get-fullscreen', () => {
    window.ipcRenderer.send('peard:set-fullscreen', isFullscreen());
  });

  window.ipcRenderer.on(
    'peard:click-fullscreen-button',
    (_, fullscreen: boolean | undefined) => {
      clickFullscreenButton(fullscreen ?? false);
    },
  );

  window.ipcRenderer.on('peard:toggle-mute', (_) => {
    document
      .querySelector<HTMLElement & { onVolumeClick: () => void }>(
        'ytmusic-player-bar',
      )
      ?.onVolumeClick();
  });

  window.ipcRenderer.on('peard:get-queue', () => {
    pushQueueSnapshot();
    emitPlayerModesState();
  });

  window.ipcRenderer.on(
    'peard:add-to-queue',
    (_, videoId: string, queueInsertPosition: string) => {
      const queue = document.querySelector<QueueElement>('#queue');
      const app = document.querySelector<MusicPlayerAppElement>('ytmusic-app');
      if (!app) return;

      const store = queue?.queue.store.store;
      if (!store) return;

      app.networkManager
        .fetch('/music/get_queue', {
          queueContextParams: store.getState().queue.queueContextParams,
          queueInsertPosition,
          videoIds: [videoId],
        })
        .then((result) => {
          if (
            result &&
            typeof result === 'object' &&
            'queueDatas' in result &&
            Array.isArray(result.queueDatas)
          ) {
            const queueItems = store.getState().queue.items;
            const queueItemsLength = queueItems.length ?? 0;
            queue?.dispatch({
              type: 'ADD_ITEMS',
              payload: {
                nextQueueItemId: store.getState().queue.nextQueueItemId,
                index:
                  queueInsertPosition === 'INSERT_AFTER_CURRENT_VIDEO'
                    ? queueItems.findIndex(
                        (it) =>
                          (
                            it.playlistPanelVideoRenderer ||
                            it.playlistPanelVideoWrapperRenderer
                              ?.primaryRenderer.playlistPanelVideoRenderer
                          )?.selected,
                      ) + 1 || queueItemsLength
                    : queueItemsLength,
                items: result.queueDatas
                  .map((it) =>
                    typeof it === 'object' && it && 'content' in it
                      ? it.content
                      : null,
                  )
                  .filter(Boolean),
                shuffleEnabled: false,
                shouldAssignIds: true,
              },
            });
          }
        });
    },
  );
  window.ipcRenderer.on(
    'peard:move-in-queue',
    (_, fromIndex: number, toIndex: number) => {
      const queue = document.querySelector<QueueElement>('#queue');
      queue?.dispatch({
        type: 'MOVE_ITEM',
        payload: {
          fromIndex,
          toIndex,
        },
      });
      setTimeout(() => {
        const refreshed = document.querySelector<QueueElement>('#queue');
        if (refreshed) {
          window.ipcRenderer.send('peard:get-queue-response', {
            items: refreshed.queue.getItems(),
            autoPlaying: refreshed.queue.autoPlaying,
            continuation: refreshed.queue.continuation,
          } satisfies QueueResponse);
        }
      }, 60);
    },
  );
  window.ipcRenderer.on('peard:remove-from-queue', (_, index: number) => {
    const queue = document.querySelector<QueueElement>('#queue');
    queue?.dispatch({
      type: 'REMOVE_ITEM',
      payload: index,
    });
  });
  window.ipcRenderer.on('peard:set-queue-index', (_, index: number) => {
    const queue = document.querySelector<QueueElement>('#queue');
    queue?.dispatch({
      type: 'SET_INDEX',
      payload: index,
    });
  });
  window.ipcRenderer.on('peard:clear-queue', () => {
    const queue = document.querySelector<QueueElement>('#queue');
    queue?.queue.store.store.dispatch({
      type: 'SET_PLAYER_PAGE_INFO',
      payload: { open: false },
    });
    queue?.dispatch({
      type: 'CLEAR',
    });
  });

  window.ipcRenderer.on(
    'peard:search',
    async (_, query: string, params?: string, continuation?: string) => {
      const app = document.querySelector<MusicPlayerAppElement>('ytmusic-app');
      const searchBox =
        document.querySelector<SearchBoxElement>('ytmusic-search-box');

      if (!app || !searchBox) return;

      const result = await app.networkManager.fetch<
        unknown,
        {
          query: string;
          params?: string;
          continuation?: string;
          suggestStats?: unknown;
        }
      >('/search', {
        query,
        params,
        continuation,
        suggestStats: searchBox.getSearchboxStats(),
      });

      window.ipcRenderer.send('peard:search-results', result);
    },
  );

  const video = document.querySelector('video')!;
  let audioContext: AudioContext | null = null;
  let audioSource: MediaElementAudioSourceNode | null = null;

  const ensureAudioGraph = () => {
    if (audioContext && audioSource) return true;
    if (!video) return false;
    audioContext = new AudioContext({ latencyHint: 'playback' });
    audioSource = audioContext.createMediaElementSource(video);
    audioSource.connect(audioContext.destination);
    return true;
  };

  const needsAudioGraphNow = () => {
    const loaded = getAllLoadedRendererPlugins();
    if (
      loaded['audio-compressor'] ||
      loaded['visualizer'] ||
      loaded['skip-silences'] ||
      loaded['custom-output-device']
    ) {
      return true;
    }
    if (loaded['equalizer']) {
      const eqCfg = window.mainConfig.get('plugins.equalizer') as
        | {
            enabled?: boolean;
            filters?: unknown[];
            presets?: Record<string, boolean>;
          }
        | undefined;
      if (eqCfg?.enabled === false) return false;
      const hasFilters =
        Array.isArray(eqCfg?.filters) && eqCfg.filters.length > 0;
      const hasPreset = Boolean(
        eqCfg?.presets && Object.values(eqCfg.presets).some(Boolean),
      );
      return hasFilters || hasPreset;
    }
    return false;
  };

  if (needsAudioGraphNow()) {
    ensureAudioGraph();
  }

  for (const [id, plugin] of Object.entries(getAllLoadedRendererPlugins())) {
    if (typeof plugin.renderer !== 'function') {
      await plugin.renderer?.onPlayerApiReady?.call(
        plugin.renderer,
        api!,
        createContext(id),
      );
    }
  }

  if (firstDataLoaded) {
    document.dispatchEvent(
      new CustomEvent('videodatachange', { detail: { name: 'dataloaded' } }),
    );
  }

  const audioCanPlayEventDispatcher = () => {
    if (!audioContext || !audioSource) return;
    document.dispatchEvent(
      new CustomEvent('peard:audio-can-play', {
        detail: {
          audioContext,
          audioSource,
        },
      }),
    );
  };

  document.addEventListener(
    'peard:request-audio-context',
    () => {
      if (ensureAudioGraph()) {
        audioCanPlayEventDispatcher();
      }
    },
    { passive: true },
  );

  const ensureAdequatePlaybackQuality = () => {
    try {
      const current = api?.getPlaybackQuality?.();
      if (current === 'tiny' || current === 'small') {
        const levels = api?.getAvailableQualityLevels?.() ?? [];
        const preferred =
          ['hd720', 'large', 'medium'].find((q) => levels.includes(q)) ??
          levels[0];
        if (preferred) {
          api?.setPlaybackQualityRange?.(preferred);
          api?.setPlaybackQuality?.(preferred);
        }
      }
    } catch {
      // Ignore playback quality preference errors
    }
  };

  const loadstartListener = () => {
    // Emit "audioCanPlay" for each video when AudioContext graph is active
    video.addEventListener(
      'canplaythrough',
      () => {
        ensureAdequatePlaybackQuality();
        audioCanPlayEventDispatcher();
      },
      {
        once: true,
      },
    );
  };

  if (video.readyState === 4 /* HAVE_ENOUGH_DATA (loaded) */) {
    ensureAdequatePlaybackQuality();
    audioCanPlayEventDispatcher();
  }

  video.addEventListener('loadstart', loadstartListener, { passive: true });

  window.ipcRenderer.send('peard:player-api-loaded');

  // Navigate to "Starting page"
  const startingPage: string = window.mainConfig.get('options.startingPage');
  if (startingPage && startingPages[startingPage]) {
    document
      .querySelector<MusicPlayerAppElement>('ytmusic-app')
      ?.navigate(startingPages[startingPage]);
  }

  // Remove upgrade button
  if (window.mainConfig.get('options.removeUpgradeButton')) {
    const itemsSelector = 'ytmusic-guide-section-renderer #items';
    let selector = 'ytmusic-guide-entry-renderer:last-child';

    const upgradeBtnIcon = document.querySelector<SVGGElement>(
      'iron-iconset-svg[name="yt-sys-icons"] #\u0079\u006f\u0075\u0074\u0075\u0062\u0065_music_monochrome',
    );
    if (upgradeBtnIcon) {
      const path = upgradeBtnIcon.firstChild as SVGPathElement;
      const data = path.getAttribute('d')!.substring(0, 15);
      selector = `ytmusic-guide-entry-renderer:has(> tp-yt-paper-item > yt-icon path[d^="${data}"])`;
    }

    const styles = document.createElement('style');
    styles.textContent = `${itemsSelector} ${selector} { display: none; }`;

    document.head.appendChild(styles);
  }

  // Hide / Force show like buttons
  const likeButtonsOptions: string = window.mainConfig.get(
    'options.likeButtons',
  );
  if (likeButtonsOptions) {
    const style = document.createElement('style');
    style.textContent = `
      ytmusic-player-bar[is-mweb-player-bar-modernization-enabled] .middle-controls-buttons.ytmusic-player-bar, #like-button-renderer {
        display: ${
          likeButtonsOptions === 'hide' ? 'none' : 'inherit'
        } !important;
      }
      ytmusic-player-bar[is-mweb-player-bar-modernization-enabled] .middle-controls.ytmusic-player-bar {
        justify-content: ${
          likeButtonsOptions === 'hide' ? 'flex-start' : 'space-between'
        } !important;
      }`;

    document.head.appendChild(style);
  }

  // Swap like button order
  if (window.mainConfig.get('options.swapLikeButtonsOrder')) {
    const style = document.createElement('style');
    style.textContent = `
      #like-button-renderer {
        display: inline-flex;
        flex-direction: row-reverse;
      }`;

    document.head.appendChild(style);
  }
}

const definePearTransElements = () => {
  customElements.define(
    'pear-trans',
    class extends HTMLElement {
      connectedCallback() {
        const key = this.getAttribute('key');
        if (key) {
          const targetHtml = i18t(key);
          (this.innerHTML as string | TrustedHTML) = defaultTrustedTypePolicy
            ? defaultTrustedTypePolicy.createHTML(targetHtml)
            : targetHtml;
        }
      }
    },
  );
};

const preload = async () => {
  await loadI18n();
  await setLanguage(window.mainConfig.get('options.language') ?? 'en');
  window.i18n = {
    t: i18t.bind(i18next),
  };
  definePearTransElements();
  if (document.body?.dataset?.os) {
    document.body.dataset.os = navigator.userAgent;
  }
};

const main = async () => {
  await loadAllRendererPlugins();
  isPluginLoaded = true;

  window.ipcRenderer.on('plugin:unload', async (_event, id: string) => {
    await forceUnloadRendererPlugin(id);
  });
  window.ipcRenderer.on('plugin:enable', async (_event, id: string) => {
    await forceLoadRendererPlugin(id);
    if (api) {
      const plugin = getLoadedRendererPlugin(id);
      if (plugin && typeof plugin.renderer !== 'function') {
        await plugin.renderer?.onPlayerApiReady?.call(
          plugin.renderer,
          api,
          createContext(id),
        );
      }
    }
  });

  window.ipcRenderer.on(
    'config-changed',
    (_event, id: string, newConfig: PluginConfig) => {
      const plugin = getAllLoadedRendererPlugins()[id];
      if (plugin && typeof plugin.renderer !== 'function') {
        plugin.renderer?.onConfigChange?.call(plugin.renderer, newConfig);
      }
    },
  );

  // Wait for complete load of the api
  await listenForApiLoad();

  // Blocks the "Are You Still There?" popup by setting the last active time to Date.now every 15min
  setInterval(() => (window._lact = Date.now()), 900_000);

  // Video-only synced WebRTC loopback feed for Audio/Video toggle in UI
  let videoRtcPeer: RTCPeerConnection | null = null;
  let videoCanvasTimer: number | null = null;

  const stopVideoRtc = () => {
    if (videoCanvasTimer !== null) {
      window.clearInterval(videoCanvasTimer);
      videoCanvasTimer = null;
    }
    if (videoRtcPeer) {
      videoRtcPeer.close();
      videoRtcPeer = null;
    }
  };

  window.ipcRenderer.on('peard:video-rtc-stop', () => {
    stopVideoRtc();
  });

  window.ipcRenderer.on('peard:video-rtc-request', async () => {
    stopVideoRtc();
    const vid = document.querySelector<
      HTMLVideoElement & { captureStream?: () => MediaStream }
    >('video');
    if (!vid || vid.videoWidth <= 1 || vid.videoHeight <= 1) {
      window.ipcRenderer.send('video-rtc:status', {
        active: false,
        width: 0,
        height: 0,
        reason: 'audio-only',
      });
      return;
    }

    let videoTrack: MediaStreamTrack | null = null;
    const captured = vid.captureStream?.();
    if (captured && captured.getVideoTracks().length > 0) {
      videoTrack = captured.getVideoTracks()[0];
    }

    // Fallback offscreen canvas capture if captureStream returns empty tracks
    if (!videoTrack) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.min(vid.videoWidth, 640);
      canvas.height = Math.round(
        (canvas.width * vid.videoHeight) / vid.videoWidth,
      );
      const ctx = canvas.getContext('2d');
      if (ctx) {
        videoCanvasTimer = window.setInterval(() => {
          if (vid.videoWidth > 1 && !vid.paused) {
            ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
          }
        }, 33);
        const canvasStream = canvas.captureStream(30);
        videoTrack = canvasStream.getVideoTracks()[0] ?? null;
      }
    }

    if (!videoTrack) {
      window.ipcRenderer.send('video-rtc:status', {
        active: false,
        width: 0,
        height: 0,
        reason: 'no-track',
      });
      return;
    }

    videoRtcPeer = new RTCPeerConnection();
    const videoOnlyStream = new MediaStream([videoTrack]);
    videoRtcPeer.addTrack(videoTrack, videoOnlyStream);

    videoRtcPeer.onicecandidate = (e) => {
      if (e.candidate) {
        window.ipcRenderer.send(
          'video-rtc:ice-from-engine',
          e.candidate.toJSON(),
        );
      }
    };

    const offer = await videoRtcPeer.createOffer();
    await videoRtcPeer.setLocalDescription(offer);
    window.ipcRenderer.send('video-rtc:offer', offer);
    window.ipcRenderer.send('video-rtc:status', {
      active: true,
      width: vid.videoWidth,
      height: vid.videoHeight,
    });
  });

  window.ipcRenderer.on(
    'peard:video-rtc-answer',
    async (_, answer: RTCSessionDescriptionInit) => {
      if (videoRtcPeer) {
        await videoRtcPeer
          .setRemoteDescription(new RTCSessionDescription(answer))
          .catch(() => {});
      }
    },
  );

  window.ipcRenderer.on(
    'peard:video-rtc-ice',
    async (_, candidate: RTCIceCandidateInit) => {
      if (videoRtcPeer) {
        await videoRtcPeer
          .addIceCandidate(new RTCIceCandidate(candidate))
          .catch(() => {});
      }
    },
  );

  // Setup back to front logger
  if (window.electronIs.dev()) {
    window.ipcRenderer.on('log', (_event, log: string) => {
      console.log(JSON.parse(log));
    });
  }
};

const initObserver = async () => {
  // check document.documentElement is ready
  await new Promise<void>((resolve) => {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => resolve(), {
        once: true,
      });
    } else {
      resolve();
    }
  });

  const observer = new MutationObserver(() => {
    const playerApi = document.querySelector<Element & MusicPlayer>(
      '#movie_player',
    );
    if (playerApi) {
      observer.disconnect();

      // Inject song-info provider
      setupSongInfo(playerApi);
      const dataLoadedListener = (name: string) => {
        if (!firstDataLoaded && name === 'dataloaded') {
          firstDataLoaded = true;
          playerApi.removeEventListener('videodatachange', dataLoadedListener);
        }
      };
      playerApi.addEventListener('videodatachange', dataLoadedListener);

      if (isPluginLoaded && !isApiLoaded) {
        api = playerApi;
        isApiLoaded = true;

        onApiLoaded();
      }
    }
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
};

initObserver().then(preload).then(main);
