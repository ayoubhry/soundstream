import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
} from 'solid-js';

import type { MiniPlayerQueueItem, MiniPlayerState } from './types';

const DEFAULT_STRINGS = {
  nothingPlaying: 'Soundstream',
  readySubtitle: 'Lancez un titre pour commencer',
  pin: 'Épingler au premier plan',
  unpin: 'Détacher (mode popup)',
  backToApp: 'Revenir à Soundstream',
  close: 'Masquer le mini-lecteur',
  like: "J'aime",
  dislike: "Je n'aime pas",
  previous: 'Précédent',
  play: 'Lecture',
  pause: 'Pause',
  next: 'Suivant',
  mute: 'Couper le son',
  unmute: 'Rétablir le son',
  queue: "File d'attente",
  closeQueue: "Fermer la file d'attente",
  queueEmpty: "La file d'attente est vide",
  dragHint: 'Déplacer le mini-lecteur',
};

const INITIAL_STATE: MiniPlayerState = {
  title: DEFAULT_STRINGS.nothingPlaying,
  artist: DEFAULT_STRINGS.readySubtitle,
  album: null,
  imageSrc: null,
  accentColor: '#8b5cf6',
  isPaused: true,
  hasTrack: false,
  songDuration: 0,
  elapsedSeconds: 0,
  likeStatus: 'INDIFFERENT',
  volume: 100,
  isMuted: false,
  pinned: true,
  queueOpen: false,
  strings: DEFAULT_STRINGS,
};

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(rem)}` : `${m}:${pad(rem)}`;
}

export const App = () => {
  const [state, setState] = createSignal<MiniPlayerState>(INITIAL_STATE);
  const [queueItems, setQueueItems] = createSignal<MiniPlayerQueueItem[]>([]);
  const [displayImage, setDisplayImage] = createSignal<string | null>(null);
  const [displayAccent, setDisplayAccent] = createSignal<string>('#8b5cf6');
  const [leftZoneHovered, setLeftZoneHovered] = createSignal(false);
  const [seekHovering, setSeekHovering] = createSignal(false);
  const [localElapsed, setLocalElapsed] = createSignal(0);
  const [volumeDragging, setVolumeDragging] = createSignal(false);
  const [localVolume, setLocalVolume] = createSignal(100);

  let seekTrackRef: HTMLDivElement | undefined;
  let seekHoverFillRef: HTMLDivElement | undefined;
  let seekThumbRef: HTMLDivElement | undefined;
  let seekTipRef: HTMLDivElement | undefined;
  let currentTimeRef: HTMLSpanElement | undefined;
  let volumeTrackRef: HTMLDivElement | undefined;
  let activeQueueRowRef: HTMLButtonElement | undefined;
  let lastHeardVolume = 100;

  // Sync aligned cover art & accent color cleanly without flicker
  createEffect(() => {
    const nextSrc = state().imageSrc;
    const nextAccent = state().accentColor || '#8b5cf6';

    if (!nextSrc) {
      setDisplayImage(null);
      setDisplayAccent(nextAccent);
      return;
    }

    let cancelled = false;
    const img = new Image();
    const apply = () => {
      if (cancelled) return;
      setDisplayImage(nextSrc);
      setDisplayAccent(nextAccent);
    };
    img.onload = apply;
    img.onerror = apply;
    img.src = nextSrc;
    if (img.complete) apply();

    onCleanup(() => {
      cancelled = true;
    });
  });

  // Update CSS accent variable
  createEffect(() => {
    document.documentElement.style.setProperty(
      '--mini-accent',
      displayAccent(),
    );
  });

  // Keep local elapsed synced with main process
  createEffect(() => {
    setLocalElapsed(state().elapsedSeconds);
  });

  // Keep local volume synced when not dragging
  createEffect(() => {
    if (volumeDragging()) return;
    const v = state().isMuted ? 0 : state().volume;
    setLocalVolume(v);
    if (state().volume > 0) {
      lastHeardVolume = state().volume;
    }
  });

  // Smooth local playback timer interpolation
  onMount(() => {
    const interval = window.setInterval(() => {
      const s = state();
      if (!s.isPaused && s.hasTrack && s.songDuration > 0) {
        setLocalElapsed((prev) => Math.min(s.songDuration, prev + 0.25));
      }
    }, 250);

    let unsubState: (() => void) | undefined;
    let unsubQueue: (() => void) | undefined;

    window.miniPlayerApi
      .getState()
      .then((initial) => {
        setState(initial);
        if (initial.queueOpen) {
          window.miniPlayerApi.requestQueue();
        }
      })
      .catch(() => {});
    window.miniPlayerApi
      .getQueue()
      .then((items) => {
        if (Array.isArray(items)) setQueueItems(items);
      })
      .catch(() => {});

    unsubState = window.miniPlayerApi.onStateUpdate((nextState) => {
      setState(nextState);
    });
    unsubQueue = window.miniPlayerApi.onQueueUpdate((items) => {
      setQueueItems(items);
    });

    onCleanup(() => {
      window.clearInterval(interval);
      unsubState?.();
      unsubQueue?.();
    });
  });

  // Auto-scroll current queue item into view
  createEffect(() => {
    const items = queueItems();
    const open = state().queueOpen;
    if (!open || items.length === 0) return;
    requestAnimationFrame(() => {
      activeQueueRowRef?.scrollIntoView({ block: 'nearest' });
    });
  });

  const progressPct = createMemo(() => {
    const dur = state().songDuration;
    if (!state().hasTrack || dur <= 0) return 0;
    return Math.max(0, Math.min(100, (localElapsed() / dur) * 100));
  });

  const currentTimeText = createMemo(() =>
    state().hasTrack ? formatTime(localElapsed()) : '0:00',
  );
  const totalTimeText = createMemo(() =>
    state().hasTrack && state().songDuration > 0
      ? formatTime(state().songDuration)
      : '0:00',
  );

  // Sync current time text when not hovering seekbar
  createEffect(() => {
    const label = currentTimeText();
    if (!seekHovering() && currentTimeRef) {
      currentTimeRef.textContent = label;
    }
  });

  const syncSeekHover = (clientX: number) => {
    if (!seekTrackRef) return;
    const rect = seekTrackRef.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = Math.max(
      0,
      Math.min(100, ((clientX - rect.left) / rect.width) * 100),
    );
    const pctStr = `${pct}%`;
    if (seekHoverFillRef) seekHoverFillRef.style.width = pctStr;
    if (seekThumbRef) seekThumbRef.style.left = pctStr;
    if (seekTipRef) seekTipRef.style.left = pctStr;

    const dur = state().songDuration;
    const label = dur > 0 ? formatTime((pct / 100) * dur) : '0:00';
    if (seekTipRef) seekTipRef.textContent = label;
    if (currentTimeRef) currentTimeRef.textContent = label;
  };

  const handleSeekClick = (ev: MouseEvent) => {
    if (!seekTrackRef || !state().hasTrack || state().songDuration <= 0) return;
    const rect = seekTrackRef.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
    const targetSec = Math.round(pct * state().songDuration);
    setLocalElapsed(targetSec);
    window.miniPlayerApi.control('seekTo', targetSec);
  };

  const commitVolume = (vol: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(vol)));
    setLocalVolume(clamped);
    if (clamped > 0) lastHeardVolume = clamped;
    window.miniPlayerApi.control('setVolume', clamped);
  };

  const scrubVolume = (clientX: number) => {
    if (!volumeTrackRef) return;
    const rect = volumeTrackRef.getBoundingClientRect();
    if (rect.width <= 0) return;
    commitVolume(((clientX - rect.left) / rect.width) * 100);
  };

  const handleToggleQueue = async () => {
    const nextOpen = !state().queueOpen;
    const applied = await window.miniPlayerApi.setQueueOpen(nextOpen);
    setState((prev) => ({ ...prev, queueOpen: applied }));
    if (applied) {
      window.miniPlayerApi.requestQueue();
    }
  };

  const handleTogglePin = async () => {
    const pinned = await window.miniPlayerApi.togglePin();
    setState((prev) => ({ ...prev, pinned }));
  };

  const handleToggleLike = (kind: 'like' | 'dislike') => {
    const current = state().likeStatus;
    const next =
      kind === 'like'
        ? current === 'LIKE'
          ? 'INDIFFERENT'
          : 'LIKE'
        : current === 'DISLIKE'
          ? 'INDIFFERENT'
          : 'DISLIKE';
    setState((prev) => ({ ...prev, likeStatus: next }));
    window.miniPlayerApi.control(kind);
  };

  const strings = () => state().strings || DEFAULT_STRINGS;

  return (
    <div
      class="mini-shell"
      onMouseLeave={() => setLeftZoneHovered(false)}
      onMouseMove={(ev) => {
        const rect = ev.currentTarget.getBoundingClientRect();
        if (rect.width <= 0) return;
        setLeftZoneHovered((ev.clientX - rect.left) / rect.width < 0.12);
      }}
    >
      {/* Blurred Cover Art & Accent Backdrop */}
      <div aria-hidden="true" class="bleed-backdrop">
        <Show fallback={<div class="bleed-empty" />} when={displayImage()}>
          {(src) => (
            <div
              class="bleed-image"
              style={{ 'background-image': `url("${src()}")` }}
            />
          )}
        </Show>
        <div class="bleed-wash" />
        <div class="bleed-scrim" />
      </div>

      {/* Top Card */}
      <div class="mini-card">
        <Show when={state().pinned}>
          <div class="top-drag-strip" title={strings().dragHint} />
        </Show>

        {/* Left Accent Drag Pill */}
        <div
          class={`accent-pill-zone ${state().pinned ? 'is-pinned' : ''}`}
          title={state().pinned ? strings().dragHint : undefined}
        >
          <div
            class={`accent-pill ${state().pinned && leftZoneHovered() ? 'is-expanded' : ''}`}
          >
            <svg
              class="accent-pill-grip"
              fill="none"
              stroke="currentColor"
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2.5"
              viewBox="0 0 24 24"
            >
              <circle cx="9" cy="6" r="1" />
              <circle cx="9" cy="12" r="1" />
              <circle cx="9" cy="18" r="1" />
              <circle cx="15" cy="6" r="1" />
              <circle cx="15" cy="12" r="1" />
              <circle cx="15" cy="18" r="1" />
            </svg>
          </div>
        </div>

        {/* Top-Right Hover Action Chrome */}
        <div
          class={`chrome-actions ${state().pinned ? 'is-pinned-indicator' : ''}`}
        >
          <button
            aria-label={state().pinned ? strings().unpin : strings().pin}
            class={`chrome-btn ${state().pinned ? 'is-active' : ''}`}
            onClick={() => {
              handleTogglePin().catch(() => {});
            }}
            title={state().pinned ? strings().unpin : strings().pin}
            type="button"
          >
            <svg
              fill={state().pinned ? 'currentColor' : 'none'}
              stroke="currentColor"
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              viewBox="0 0 24 24"
            >
              <path d="M12 17v5" />
              <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
            </svg>
          </button>

          <button
            aria-label={strings().backToApp}
            class="chrome-btn"
            onClick={() => window.miniPlayerApi.openMain()}
            title={strings().backToApp}
            type="button"
          >
            <svg
              fill="none"
              stroke="currentColor"
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              viewBox="0 0 24 24"
            >
              <path d="M15 3h6v6" />
              <path d="M10 14 21 3" />
              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
            </svg>
          </button>

          <button
            aria-label={strings().close}
            class="chrome-btn is-close"
            onClick={() => window.miniPlayerApi.hideWindow()}
            title={strings().close}
            type="button"
          >
            <svg
              fill="none"
              stroke="currentColor"
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2.2"
              viewBox="0 0 24 24"
            >
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>

        {/* Main Content */}
        <div class="mini-content">
          {/* Cover + Title */}
          <div class="track-row">
            <div class="cover-box">
              <Show
                fallback={
                  <div class="cover-placeholder">
                    <svg
                      fill="none"
                      height="24"
                      stroke="currentColor"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      viewBox="0 0 24 24"
                      width="24"
                    >
                      <path d="M9 18V5l12-2v13" />
                      <circle cx="6" cy="18" r="3" />
                      <circle cx="18" cy="16" r="3" />
                    </svg>
                  </div>
                }
                when={displayImage()}
              >
                {(src) => <img alt="" class="cover-img" src={src()} />}
              </Show>
            </div>

            <div class="track-meta">
              <div class="track-title" title={state().title}>
                {state().hasTrack ? state().title : strings().nothingPlaying}
              </div>
              <div class="track-artist" title={state().artist}>
                {state().hasTrack ? state().artist : strings().readySubtitle}
              </div>
            </div>
          </div>

          {/* Seekbar */}
          <div class="seek-row">
            <span
              class="time-label is-start"
              ref={(el) => {
                currentTimeRef = el;
              }}
            >
              {currentTimeText()}
            </span>

            <div
              aria-label="Seek"
              aria-valuemax={100}
              aria-valuemin={0}
              aria-valuenow={Math.round(progressPct())}
              class={`seek-track ${!state().hasTrack ? 'is-disabled' : ''} ${seekHovering() ? 'is-hovering' : ''}`}
              onClick={handleSeekClick}
              onMouseEnter={(ev) => {
                setSeekHovering(true);
                requestAnimationFrame(() => syncSeekHover(ev.clientX));
              }}
              onMouseLeave={() => {
                setSeekHovering(false);
                if (currentTimeRef) {
                  currentTimeRef.textContent = currentTimeText();
                }
              }}
              onMouseMove={(ev) => syncSeekHover(ev.clientX)}
              ref={(el) => {
                seekTrackRef = el;
              }}
              role="slider"
            >
              <div class="seek-fill" style={{ width: `${progressPct()}%` }} />
              <div
                class="seek-hover-fill"
                ref={(el) => {
                  seekHoverFillRef = el;
                }}
              />
              <div
                class="seek-thumb"
                ref={(el) => {
                  seekThumbRef = el;
                }}
              />
              <div
                class="seek-tip"
                ref={(el) => {
                  seekTipRef = el;
                }}
              />
            </div>

            <span class="time-label">{totalTimeText()}</span>
          </div>

          {/* Controls Pill */}
          <div class="controls-row">
            <div class="controls-pill">
              {/* Like */}
              <button
                aria-label={strings().like}
                class={`player-btn ${state().likeStatus === 'LIKE' ? 'is-active' : ''}`}
                disabled={!state().hasTrack}
                onClick={() => handleToggleLike('like')}
                title={strings().like}
                type="button"
              >
                <svg
                  fill={state().likeStatus === 'LIKE' ? 'currentColor' : 'none'}
                  stroke="currentColor"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  viewBox="0 0 24 24"
                >
                  <path d="M7 10v12" />
                  <path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" />
                </svg>
              </button>

              {/* Previous */}
              <button
                aria-label={strings().previous}
                class="player-btn"
                disabled={!state().hasTrack}
                onClick={() => window.miniPlayerApi.control('previous')}
                title={strings().previous}
                type="button"
              >
                <svg fill="currentColor" viewBox="0 0 24 24">
                  <path d="M6 6h2v12H6zm3.5 6 8.5 6V6z" />
                </svg>
              </button>

              {/* Hero Play / Pause */}
              <button
                aria-label={state().isPaused ? strings().play : strings().pause}
                class="player-btn is-hero"
                disabled={!state().hasTrack}
                onClick={() => {
                  setState((prev) => ({ ...prev, isPaused: !prev.isPaused }));
                  window.miniPlayerApi.control('playPause');
                }}
                title={state().isPaused ? strings().play : strings().pause}
                type="button"
              >
                <Show
                  fallback={
                    <svg fill="currentColor" viewBox="0 0 24 24">
                      <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
                    </svg>
                  }
                  when={state().isPaused}
                >
                  <svg fill="currentColor" viewBox="0 0 24 24">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                </Show>
              </button>

              {/* Next */}
              <button
                aria-label={strings().next}
                class="player-btn"
                disabled={!state().hasTrack}
                onClick={() => window.miniPlayerApi.control('next')}
                title={strings().next}
                type="button"
              >
                <svg fill="currentColor" viewBox="0 0 24 24">
                  <path d="m6 18 8.5-6L6 6v12zM16 6v12h2V6h-2z" />
                </svg>
              </button>

              {/* Dislike */}
              <button
                aria-label={strings().dislike}
                class={`player-btn ${state().likeStatus === 'DISLIKE' ? 'is-active' : ''}`}
                disabled={!state().hasTrack}
                onClick={() => handleToggleLike('dislike')}
                title={strings().dislike}
                type="button"
              >
                <svg
                  fill={
                    state().likeStatus === 'DISLIKE' ? 'currentColor' : 'none'
                  }
                  stroke="currentColor"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  style={{ transform: 'rotate(180deg)' }}
                  viewBox="0 0 24 24"
                >
                  <path d="M7 10v12" />
                  <path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" />
                </svg>
              </button>

              <span aria-hidden="true" class="controls-divider" />

              {/* Expandable Hover Volume Control */}
              <div
                class={`volume-wrap ${volumeDragging() ? 'is-dragging' : ''}`}
              >
                <button
                  aria-label={
                    localVolume() <= 0 ? strings().unmute : strings().mute
                  }
                  class="player-btn"
                  disabled={!state().hasTrack}
                  onClick={() => {
                    if (localVolume() <= 0) {
                      commitVolume(lastHeardVolume || 50);
                    } else {
                      commitVolume(0);
                    }
                  }}
                  title={localVolume() <= 0 ? strings().unmute : strings().mute}
                  type="button"
                >
                  <Show
                    fallback={
                      <svg
                        fill="none"
                        stroke="currentColor"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        viewBox="0 0 24 24"
                      >
                        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                        <Show when={localVolume() >= 50}>
                          <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                          <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                        </Show>
                        <Show when={localVolume() < 50}>
                          <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                        </Show>
                      </svg>
                    }
                    when={localVolume() <= 0}
                  >
                    <svg
                      fill="none"
                      stroke="currentColor"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      viewBox="0 0 24 24"
                    >
                      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                      <line x1="22" x2="16" y1="9" y2="15" />
                      <line x1="16" x2="22" y1="9" y2="15" />
                    </svg>
                  </Show>
                </button>

                <div class="volume-slider-box">
                  <div
                    aria-label="Volume"
                    aria-valuemax={100}
                    aria-valuemin={0}
                    aria-valuenow={localVolume()}
                    class="volume-track"
                    onPointerDown={(ev) => {
                      setVolumeDragging(true);
                      ev.currentTarget.setPointerCapture(ev.pointerId);
                      scrubVolume(ev.clientX);
                    }}
                    onPointerMove={(ev) => {
                      if (volumeDragging()) scrubVolume(ev.clientX);
                    }}
                    onPointerUp={(ev) => {
                      setVolumeDragging(false);
                      if (ev.currentTarget.hasPointerCapture(ev.pointerId)) {
                        ev.currentTarget.releasePointerCapture(ev.pointerId);
                      }
                    }}
                    ref={(el) => {
                      volumeTrackRef = el;
                    }}
                    role="slider"
                  >
                    <div class="volume-rail" />
                    <div
                      class="volume-fill"
                      style={{ width: `${localVolume()}%` }}
                    />
                    <div
                      class="volume-knob"
                      style={{ left: `${localVolume()}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Queue Toggle */}
              <button
                aria-label={
                  state().queueOpen ? strings().closeQueue : strings().queue
                }
                class={`player-btn ${state().queueOpen ? 'is-active' : ''}`}
                onClick={() => {
                  handleToggleQueue().catch(() => {});
                }}
                title={
                  state().queueOpen ? strings().closeQueue : strings().queue
                }
                type="button"
              >
                <svg
                  fill="none"
                  stroke="currentColor"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  viewBox="0 0 24 24"
                >
                  <path d="M21 15V6" />
                  <path d="M18.5 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z" />
                  <path d="M12 12H3" />
                  <path d="M16 6H3" />
                  <path d="M12 18H3" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Expandable Queue Drawer */}
      <Show when={state().queueOpen}>
        <div class="queue-drawer">
          <div class="queue-scroll">
            <Show
              fallback={<div class="queue-empty">{strings().queueEmpty}</div>}
              when={queueItems().length > 0}
            >
              <ul class="queue-list">
                <For each={queueItems()}>
                  {(item) => (
                    <li>
                      <button
                        class={`queue-item ${item.selected ? 'is-current' : ''}`}
                        onClick={() => {
                          setQueueItems((prev) =>
                            prev.map((q) => ({
                              ...q,
                              selected: q.index === item.index,
                            })),
                          );
                          window.miniPlayerApi.control(
                            'setQueueIndex',
                            item.index,
                          );
                        }}
                        ref={(el) => {
                          if (item.selected) activeQueueRowRef = el;
                        }}
                        type="button"
                      >
                        <span class="queue-thumb-wrap">
                          <Show when={item.thumbnail}>
                            {(thumb) => <img alt="" src={thumb()} />}
                          </Show>
                          <Show when={item.selected}>
                            <span
                              aria-hidden="true"
                              class={`queue-eq ${state().isPaused ? 'is-paused' : ''}`}
                            >
                              <span class="queue-eq-bar" />
                              <span class="queue-eq-bar" />
                              <span class="queue-eq-bar" />
                              <span class="queue-eq-bar" />
                            </span>
                          </Show>
                        </span>
                        <span class="queue-info">
                          <span class="queue-title">{item.title}</span>
                          <Show when={item.artist}>
                            <span class="queue-artist">{item.artist}</span>
                          </Show>
                        </span>
                        <Show when={item.duration}>
                          <span class="queue-duration">{item.duration}</span>
                        </Show>
                      </button>
                    </li>
                  )}
                </For>
              </ul>
            </Show>
          </div>
        </div>
      </Show>
    </div>
  );
};
