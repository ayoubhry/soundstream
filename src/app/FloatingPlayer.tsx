import { createEffect, createSignal, For, type JSX, Show } from 'solid-js';

import type {
  AppFullState,
  AppQueueItem,
  AuraTrackMetadata,
  AuraTrackRef,
} from './types';

export type FullscreenTab = 'upnext' | 'lyrics' | 'comments' | 'related';

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export const FloatingPlayer = (props: {
  state: AppFullState;
  metadata: AuraTrackMetadata | null;
  queue: AppQueueItem[];
  elapsedSec: number;
  durationSec: number;
  isPaused: boolean;
  tintColor: string;
  mediaMode: 'audio' | 'video';
  videoStream: MediaStream | null;
  videoStatusMsg: string;
  onSetMediaMode: (mode: 'audio' | 'video') => void;
  onSeekClick: (e: MouseEvent & { currentTarget: HTMLDivElement }) => void;
  onOpenFullscreen: (tab?: FullscreenTab) => void;
  onSaveToPlaylist: (track: AuraTrackRef) => void;
  onNavigateTarget: (albumId: string | null, artistName: string) => void;
  onToggleBassBoost: () => void;
  onOpenAbout: () => void;
  onToast: (msg: string) => void;
}): JSX.Element => {
  const [expanded, setExpanded] = createSignal(false);
  const [drawerOpen, setDrawerOpen] = createSignal(false);
  const [menuOpen, setMenuOpen] = createSignal(false);
  const [dragIdx, setDragIdx] = createSignal<number | null>(null);
  const [dropIdx, setDropIdx] = createSignal<number | null>(null);

  let pillsRef: HTMLDivElement | undefined;
  let videoElRef: HTMLVideoElement | undefined;
  let isDraggingPills = false;
  let pillsStartX = 0;
  let pillsStartScroll = 0;
  let drawerTouchStartY: number | null = null;

  createEffect(() => {
    const stream = props.videoStream;
    const isVideo = props.mediaMode === 'video' && expanded() && !drawerOpen();
    if (isVideo && videoElRef && stream && videoElRef.srcObject !== stream) {
      videoElRef.srcObject = stream;
      videoElRef.play().catch(() => {});
    }
  });

  const np = () => props.state.nowPlaying;

  const progressRatio = () => {
    const d = props.durationSec;
    if (d <= 0) return 0;
    return Math.max(0, Math.min(100, (props.elapsedSec / d) * 100));
  };

  const currentTrackRef = (): AuraTrackRef | null => {
    const cur = np();
    if (!cur) return null;
    return {
      album: cur.album,
      artist: cur.artist,
      durationSeconds: cur.duration,
      id: cur.videoId,
      thumbnail: cur.thumbnail,
      title: cur.title,
    };
  };

  const handlePillsWheel = (e: WheelEvent) => {
    if (!pillsRef) return;
    if (Math.abs(e.deltaY) > 0) {
      e.preventDefault();
      pillsRef.scrollLeft += e.deltaY;
    }
  };

  const handlePillsPointerDown = (e: MouseEvent) => {
    if (!pillsRef) return;
    isDraggingPills = true;
    pillsStartX = e.pageX - pillsRef.offsetLeft;
    pillsStartScroll = pillsRef.scrollLeft;
  };

  const handlePillsPointerMove = (e: MouseEvent) => {
    if (!isDraggingPills || !pillsRef) return;
    const x = e.pageX - pillsRef.offsetLeft;
    const walk = (x - pillsStartX) * 1.25;
    pillsRef.scrollLeft = pillsStartScroll - walk;
  };

  const handlePillsPointerUp = () => {
    isDraggingPills = false;
  };

  const handleReorderDrop = (targetIndex: number) => {
    const from = dragIdx();
    setDragIdx(null);
    setDropIdx(null);
    if (from === null || from === targetIndex) return;
    window.auraApp.moveQueueItem(from, targetIndex);
  };

  const handleDrawerPointerDown = (e: MouseEvent) => {
    drawerTouchStartY = e.clientY;
  };

  const handleDrawerPointerUp = (e: MouseEvent) => {
    if (drawerTouchStartY === null) return;
    const delta = e.clientY - drawerTouchStartY;
    drawerTouchStartY = null;
    if (delta < -28) {
      window.auraApp.control('requestQueue');
      setDrawerOpen(true);
    } else if (delta > 28) {
      setDrawerOpen(false);
    } else {
      const next = !drawerOpen();
      if (next) window.auraApp.control('requestQueue');
      setDrawerOpen(next);
    }
  };

  return (
    <div
      class="fp-root"
      data-drawer={drawerOpen()}
      data-expanded={expanded()}
      onClick={() => setMenuOpen(false)}
      style={{ 'background-color': props.tintColor }}
    >
      {/* ==================== STATE A: COLLAPSED MINI FLOATING CARD ==================== */}
      <Show when={!expanded()}>
        <div class="fp-mini-card">
          <div
            class="fp-mini-main"
            onClick={() => setExpanded(true)}
            title="Ouvrir le lecteur"
          >
            <div class="fp-mini-cover">
              <Show fallback={<span>♪</span>} when={np()?.thumbnail}>
                {(src) => <img alt={np()?.title || 'Pochette'} src={src()} />}
              </Show>
            </div>
            <div class="fp-mini-meta">
              <div class="fp-mini-title">
                {np()?.title || 'Aucun titre en lecture'}
              </div>
              <div class="fp-mini-artist">
                {np()?.artist || 'Sélectionnez un morceau'}
              </div>
            </div>
          </div>

          <div class="fp-mini-controls">
            <button
              class="fp-icon-btn"
              disabled={!np()}
              onClick={() => window.auraApp.control('previous')}
              title="Précédent"
              type="button"
            >
              <svg
                fill="currentColor"
                height="16"
                viewBox="0 0 24 24"
                width="16"
              >
                <path d="M6 6h2v12H6zm3.5 6l8.5 6V6z" />
              </svg>
            </button>
            <button
              class="fp-white-play-sm"
              disabled={!np()}
              onClick={() => window.auraApp.control('playPause')}
              title={props.isPaused ? 'Lecture' : 'Pause'}
              type="button"
            >
              <Show
                fallback={
                  <svg
                    fill="currentColor"
                    height="15"
                    viewBox="0 0 24 24"
                    width="15"
                  >
                    <rect height="14" width="4" x="6" y="5" />
                    <rect height="14" width="4" x="14" y="5" />
                  </svg>
                }
                when={props.isPaused}
              >
                <svg
                  fill="currentColor"
                  height="15"
                  viewBox="0 0 24 24"
                  width="15"
                >
                  <polygon points="7 5 19 12 7 19 7 5" />
                </svg>
              </Show>
            </button>
            <button
              class="fp-icon-btn"
              disabled={!np()}
              onClick={() => window.auraApp.control('next')}
              title="Suivant"
              type="button"
            >
              <svg
                fill="currentColor"
                height="16"
                viewBox="0 0 24 24"
                width="16"
              >
                <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
              </svg>
            </button>
            <button
              class="fp-icon-btn"
              onClick={() => setExpanded(true)}
              title="Déplier le lecteur"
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
                <polyline points="18 15 12 9 6 15" />
              </svg>
            </button>
          </div>

          {/* Flush bottom progress track */}
          <div class="fp-mini-progress-track">
            <div
              class="fp-mini-progress-fill"
              style={{ width: `${progressRatio()}%` }}
            />
          </div>
        </div>
      </Show>

      {/* ==================== STATE B: EXPANDED SMARTPHONE PLAYER ==================== */}
      <Show when={expanded()}>
        <div class="fp-phone-shell">
          <Show
            fallback={
              <>
                {/* Top Phone Header */}
                <div class="fp-phone-topbar">
                  <button
                    class="fp-icon-btn"
                    onClick={() => setExpanded(false)}
                    title="Réduire"
                    type="button"
                  >
                    <svg
                      fill="none"
                      height="18"
                      stroke="currentColor"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      viewBox="0 0 24 24"
                      width="18"
                    >
                      <polyline points="6 9 12 15 18 9" />
                    </svg>
                  </button>

                  {/* Audio / Video Mode Switch Pill */}
                  <div class="fp-av-pill">
                    <button
                      aria-label="Mode Audio"
                      class="fp-av-btn"
                      data-active={props.mediaMode === 'audio'}
                      onClick={() => props.onSetMediaMode('audio')}
                      title="Audio (pochette)"
                      type="button"
                    >
                      <svg
                        fill="none"
                        height="14"
                        stroke="currentColor"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        viewBox="0 0 24 24"
                        width="14"
                      >
                        <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
                        <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
                      </svg>
                    </button>
                    <button
                      aria-label="Mode Vidéo"
                      class="fp-av-btn"
                      data-active={props.mediaMode === 'video'}
                      onClick={() => props.onSetMediaMode('video')}
                      title="Vidéo (clip synchronisé)"
                      type="button"
                    >
                      <svg
                        fill="none"
                        height="14"
                        stroke="currentColor"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        viewBox="0 0 24 24"
                        width="14"
                      >
                        <rect
                          height="14"
                          rx="2"
                          ry="2"
                          width="20"
                          x="2"
                          y="5"
                        />
                        <polygon points="10 9 16 12 10 15 10 9" />
                      </svg>
                    </button>
                  </div>

                  <div
                    class="fp-top-right-actions"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      class="fp-icon-btn"
                      onClick={() => props.onOpenFullscreen('upnext')}
                      title="Mode Plein Écran"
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
                        <polyline points="15 3 21 3 21 9" />
                        <polyline points="9 21 3 21 3 15" />
                        <line x1="21" x2="14" y1="3" y2="10" />
                        <line x1="3" x2="10" y1="21" y2="14" />
                      </svg>
                    </button>

                    <div class="dropdown-anchor">
                      <button
                        class="fp-icon-btn"
                        onClick={() => setMenuOpen(!menuOpen())}
                        title="Plus d'options"
                        type="button"
                      >
                        <svg
                          fill="currentColor"
                          height="16"
                          viewBox="0 0 24 24"
                          width="16"
                        >
                          <circle cx="12" cy="5" r="1.7" />
                          <circle cx="12" cy="12" r="1.7" />
                          <circle cx="12" cy="19" r="1.7" />
                        </svg>
                      </button>

                      <Show when={menuOpen()}>
                        <div class="aura-dropdown fp-popover-menu">
                          <Show when={np()}>
                            {(cur) => (
                              <button
                                class="dropdown-item"
                                onClick={() => {
                                  setMenuOpen(false);
                                  props.onNavigateTarget(
                                    props.metadata?.albumId ?? null,
                                    cur().artist,
                                  );
                                }}
                                type="button"
                              >
                                <span class="dropdown-item-left">
                                  Aller à l'album / artiste
                                </span>
                              </button>
                            )}
                          </Show>
                          <button
                            class="dropdown-item"
                            onClick={() => {
                              setMenuOpen(false);
                              props.onToggleBassBoost();
                            }}
                            type="button"
                          >
                            <span class="dropdown-item-left">Bass Boost</span>
                            <span
                              class="status-pill-sm"
                              data-on={props.state.bassBoostEnabled}
                            >
                              {props.state.bassBoostEnabled ? 'ON' : 'OFF'}
                            </span>
                          </button>
                          <button
                            class="dropdown-item"
                            onClick={() => {
                              setMenuOpen(false);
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
                              setMenuOpen(false);
                              props.onOpenAbout();
                            }}
                            type="button"
                          >
                            <span class="dropdown-item-left">
                              À propos de Soundstream
                            </span>
                          </button>
                        </div>
                      </Show>
                    </div>
                  </div>
                </div>

                {/* Main Square Cover OR Synced Video Feed */}
                <div class="fp-visual-stage">
                  <Show
                    fallback={
                      <Show
                        fallback={<div class="fp-stage-placeholder">♪</div>}
                        when={np()?.thumbnail}
                      >
                        {(src) => (
                          <img
                            alt={np()?.title || 'Pochette'}
                            class="fp-stage-cover"
                            src={src()}
                          />
                        )}
                      </Show>
                    }
                    when={props.mediaMode === 'video' && props.videoStream}
                  >
                    <video
                      autoplay
                      class="fp-stage-video"
                      muted
                      playsinline
                      ref={(el) => {
                        videoElRef = el;
                      }}
                    />
                  </Show>
                  <Show
                    when={
                      props.mediaMode === 'video' &&
                      !props.videoStream &&
                      props.videoStatusMsg
                    }
                  >
                    <span class="fp-video-badge">{props.videoStatusMsg}</span>
                  </Show>
                </div>

                {/* Track Info with clickable > chevron */}
                <div class="fp-track-header">
                  <button
                    class="fp-title-row"
                    onClick={() => {
                      const cur = np();
                      if (cur) {
                        props.onNavigateTarget(
                          props.metadata?.albumId ?? null,
                          cur.artist,
                        );
                      }
                    }}
                    title="Ouvrir l'album ou l'artiste"
                    type="button"
                  >
                    <span class="fp-title-text">
                      {np()?.title || 'Aucun titre en lecture'}
                    </span>
                    <svg
                      fill="none"
                      height="16"
                      stroke="currentColor"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2.2"
                      viewBox="0 0 24 24"
                      width="16"
                    >
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                  </button>
                  <button
                    class="fp-artist-btn"
                    onClick={() => {
                      const cur = np();
                      if (cur?.artist) {
                        props.onNavigateTarget(null, cur.artist);
                      }
                    }}
                    type="button"
                  >
                    {np()?.artist || 'Soundstream'}
                  </button>
                </div>

                {/* Horizontal Scrollable Action Pills Row (mouse wheel & drag, no scrollbar) */}
                <div
                  class="fp-pills-strip"
                  onMouseDown={handlePillsPointerDown}
                  onMouseLeave={handlePillsPointerUp}
                  onMouseMove={handlePillsPointerMove}
                  onMouseUp={handlePillsPointerUp}
                  onWheel={handlePillsWheel}
                  ref={(el) => {
                    pillsRef = el;
                  }}
                >
                  {/* 1. Grouped Like + Count | Dislike */}
                  <div class="fp-pill-group">
                    <button
                      class="fp-pill-half"
                      data-active={String(np()?.likeStatus) === 'LIKE'}
                      disabled={!np()}
                      onClick={() => window.auraApp.control('like')}
                      title="J'aime"
                      type="button"
                    >
                      <svg
                        fill="none"
                        height="14"
                        stroke="currentColor"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        viewBox="0 0 24 24"
                        width="14"
                      >
                        <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3" />
                      </svg>
                      <Show when={props.metadata?.likeCountLabel}>
                        <span>{props.metadata?.likeCountLabel}</span>
                      </Show>
                    </button>
                    <span class="fp-pill-divider" />
                    <button
                      class="fp-pill-half"
                      data-active={String(np()?.likeStatus) === 'DISLIKE'}
                      disabled={!np()}
                      onClick={() => window.auraApp.control('dislike')}
                      title="Je n'aime pas"
                      type="button"
                    >
                      <svg
                        fill="none"
                        height="14"
                        stroke="currentColor"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        viewBox="0 0 24 24"
                        width="14"
                      >
                        <path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17" />
                      </svg>
                    </button>
                  </div>

                  {/* 2. Paroles */}
                  <button
                    class="fp-action-pill"
                    disabled={!np()}
                    onClick={() => props.onOpenFullscreen('lyrics')}
                    type="button"
                  >
                    <svg
                      fill="none"
                      height="14"
                      stroke="currentColor"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      viewBox="0 0 24 24"
                      width="14"
                    >
                      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                    </svg>
                    <span>Paroles</span>
                  </button>

                  {/* 3. Commentaires + count */}
                  <button
                    class="fp-action-pill"
                    disabled={!np()}
                    onClick={() => props.onOpenFullscreen('comments')}
                    type="button"
                  >
                    <svg
                      fill="none"
                      height="14"
                      stroke="currentColor"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      viewBox="0 0 24 24"
                      width="14"
                    >
                      <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
                    </svg>
                    <span>
                      {props.metadata?.commentCountLabel || 'Commentaires'}
                    </span>
                  </button>

                  {/* 4. Enregistrer */}
                  <button
                    class="fp-action-pill"
                    disabled={!np()}
                    onClick={() => {
                      const t = currentTrackRef();
                      if (t) props.onSaveToPlaylist(t);
                    }}
                    type="button"
                  >
                    <svg
                      fill="none"
                      height="14"
                      stroke="currentColor"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      viewBox="0 0 24 24"
                      width="14"
                    >
                      <line x1="8" x2="21" y1="6" y2="6" />
                      <line x1="8" x2="21" y1="12" y2="12" />
                      <line x1="8" x2="15" y1="18" y2="18" />
                      <line x1="19" x2="19" y1="15" y2="21" />
                      <line x1="16" x2="22" y1="18" y2="18" />
                    </svg>
                    <span>Enregistrer</span>
                  </button>

                  {/* 5. Partager */}
                  <button
                    class="fp-action-pill"
                    disabled={!np()}
                    onClick={() => {
                      const cur = np();
                      if (!cur) return;
                      window.auraApp
                        .share({
                          artist: cur.artist,
                          id: cur.videoId,
                          title: cur.title,
                          type: 'track',
                        })
                        .catch(() => {});
                    }}
                    type="button"
                  >
                    <svg
                      fill="none"
                      height="14"
                      stroke="currentColor"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      viewBox="0 0 24 24"
                      width="14"
                    >
                      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
                      <polyline points="16 6 12 2 8 6" />
                      <line x1="12" x2="12" y1="2" y2="15" />
                    </svg>
                    <span>Partager</span>
                  </button>

                  {/* 6. Télécharger */}
                  <button
                    class="fp-action-pill"
                    disabled={!np()}
                    onClick={() => {
                      const cur = np();
                      if (!cur) return;
                      props.onToast('Téléchargement MP3 lancé...');
                      window.auraApp.downloadSong(cur.url).catch(() => {});
                    }}
                    type="button"
                  >
                    <svg
                      fill="none"
                      height="14"
                      stroke="currentColor"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      viewBox="0 0 24 24"
                      width="14"
                    >
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="7 10 12 15 17 10" />
                      <line x1="12" x2="12" y1="15" y2="3" />
                    </svg>
                    <span>Télécharger</span>
                  </button>

                  {/* 7. Mix Radio */}
                  <button
                    class="fp-action-pill"
                    disabled={!np()}
                    onClick={() => {
                      const cur = np();
                      if (!cur) return;
                      props.onToast('Lancement du Mix radio...');
                      window.auraApp
                        .startRadioMix(
                          cur.videoId,
                          props.metadata?.radioPlaylistId,
                        )
                        .then(() => {
                          setTimeout(() => {
                            window.auraApp.control('requestQueue');
                            setDrawerOpen(true);
                          }, 800);
                        })
                        .catch(() => {});
                    }}
                    type="button"
                  >
                    <svg
                      fill="none"
                      height="14"
                      stroke="currentColor"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      viewBox="0 0 24 24"
                      width="14"
                    >
                      <circle cx="12" cy="12" r="2" />
                      <path d="M16.24 7.76a6 6 0 0 1 0 8.49m-8.48-.01a6 6 0 0 1 0-8.49m11.31-2.82a10 10 0 0 1 0 14.14m-14.14 0a10 10 0 0 1 0-14.14" />
                    </svg>
                    <span>Mix</span>
                  </button>
                </div>

                {/* Progress Bar + Timestamps + Volume */}
                <div class="fp-seek-section">
                  <div class="seek-bar" onClick={(e) => props.onSeekClick(e)}>
                    <div class="seek-track">
                      <div
                        class="seek-fill"
                        style={{ width: `${progressRatio()}%` }}
                      />
                    </div>
                  </div>
                  <div class="fp-timestamps-row">
                    <span>{formatTime(props.elapsedSec)}</span>
                    <div class="fp-vol-inline">
                      <button
                        class="fp-vol-icon"
                        onClick={() => window.auraApp.control('toggleMute')}
                        title="Couper / Activer le son"
                        type="button"
                      >
                        {np()?.isMuted ? '🔇' : '🔊'}
                      </button>
                      <input
                        aria-label="Volume"
                        class="fp-vol-slider"
                        max="100"
                        min="0"
                        onInput={(e) =>
                          window.auraApp.control(
                            'setVolume',
                            Number(e.currentTarget.value),
                          )
                        }
                        type="range"
                        value={np()?.volume ?? 100}
                      />
                    </div>
                    <span>{formatTime(props.durationSec)}</span>
                  </div>
                </div>

                {/* Centered Smartphone Playback Controls with pure #FFFFFF circle */}
                <div class="fp-transport-row">
                  <button
                    class="fp-icon-btn"
                    data-active={props.state.shuffleEnabled}
                    disabled={!np()}
                    onClick={() => window.auraApp.control('shuffle')}
                    title={
                      props.state.shuffleEnabled
                        ? 'Lecture aléatoire activée'
                        : 'Lecture aléatoire'
                    }
                    type="button"
                  >
                    <svg
                      fill="none"
                      height="18"
                      stroke="currentColor"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      viewBox="0 0 24 24"
                      width="18"
                    >
                      <polyline points="16 3 21 3 21 8" />
                      <line x1="4" x2="21" y1="20" y2="3" />
                      <polyline points="21 16 21 21 16 21" />
                      <line x1="15" x2="21" y1="15" y2="21" />
                      <line x1="4" x2="9" y1="4" y2="9" />
                    </svg>
                  </button>

                  <button
                    class="fp-icon-btn fp-skip-btn"
                    disabled={!np()}
                    onClick={() => window.auraApp.control('previous')}
                    title="Précédent"
                    type="button"
                  >
                    <svg
                      fill="currentColor"
                      height="24"
                      viewBox="0 0 24 24"
                      width="24"
                    >
                      <path d="M6 6h2v12H6zm3.5 6l8.5 6V6z" />
                    </svg>
                  </button>

                  <button
                    class="fp-white-play-lg"
                    disabled={!np()}
                    onClick={() => window.auraApp.control('playPause')}
                    title={props.isPaused ? 'Lecture' : 'Pause'}
                    type="button"
                  >
                    <Show
                      fallback={
                        <svg
                          fill="currentColor"
                          height="24"
                          viewBox="0 0 24 24"
                          width="24"
                        >
                          <rect height="14" width="4" x="6" y="5" />
                          <rect height="14" width="4" x="14" y="5" />
                        </svg>
                      }
                      when={props.isPaused}
                    >
                      <svg
                        fill="currentColor"
                        height="24"
                        viewBox="0 0 24 24"
                        width="24"
                      >
                        <polygon points="7 5 19 12 7 19 7 5" />
                      </svg>
                    </Show>
                  </button>

                  <button
                    class="fp-icon-btn fp-skip-btn"
                    disabled={!np()}
                    onClick={() => window.auraApp.control('next')}
                    title="Suivant"
                    type="button"
                  >
                    <svg
                      fill="currentColor"
                      height="24"
                      viewBox="0 0 24 24"
                      width="24"
                    >
                      <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
                    </svg>
                  </button>

                  <button
                    class="fp-icon-btn"
                    data-active={props.state.repeatMode !== 'NONE'}
                    disabled={!np()}
                    onClick={() => window.auraApp.control('repeat')}
                    title={
                      props.state.repeatMode === 'ONE'
                        ? 'Répéter ce titre (1)'
                        : props.state.repeatMode === 'ALL'
                          ? 'Répéter la file'
                          : 'Répéter'
                    }
                    type="button"
                  >
                    <svg
                      fill="none"
                      height="18"
                      stroke="currentColor"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      viewBox="0 0 24 24"
                      width="18"
                    >
                      <polyline points="17 1 21 5 17 9" />
                      <path d="M3 11V9a4 4 0 0 1 4-4h14" />
                      <polyline points="7 23 3 19 7 15" />
                      <path d="M21 13v2a4 4 0 0 1-4 4H3" />
                    </svg>
                    <Show when={props.state.repeatMode === 'ONE'}>
                      <span class="fp-repeat-one-badge">1</span>
                    </Show>
                  </button>
                </div>

                {/* Bottom Queue Drawer Handle */}
                <button
                  class="fp-drawer-handle"
                  onMouseDown={handleDrawerPointerDown}
                  onMouseUp={handleDrawerPointerUp}
                  title="Ouvrir la file d'attente (À suivre)"
                  type="button"
                >
                  <span class="fp-handle-bar" />
                  <span class="fp-handle-label">
                    {props.state.queueSource || 'Musique'} • À suivre
                  </span>
                </button>
              </>
            }
            when={drawerOpen()}
          >
            {/* ==================== INTEGRATED "À SUIVRE" DRAWER INSIDE CARD ==================== */}
            <div class="fp-drawer-compressed-top">
              <div
                class="fp-drawer-top-left"
                onClick={() => setDrawerOpen(false)}
                title="Revenir au lecteur"
              >
                <div class="fp-mini-cover">
                  <Show fallback={<span>♪</span>} when={np()?.thumbnail}>
                    {(src) => <img alt={np()?.title || ''} src={src()} />}
                  </Show>
                </div>
                <div class="fp-mini-meta">
                  <div class="fp-mini-title">{np()?.title || 'Lecture'}</div>
                  <div class="fp-mini-artist">{np()?.artist}</div>
                </div>
              </div>
              <div class="fp-mini-controls">
                <button
                  class="fp-icon-btn"
                  onClick={() => props.onOpenFullscreen('upnext')}
                  title="Plein écran"
                  type="button"
                >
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
                    <polyline points="15 3 21 3 21 9" />
                    <polyline points="9 21 3 21 3 15" />
                    <line x1="21" x2="14" y1="3" y2="10" />
                    <line x1="3" x2="10" y1="21" y2="14" />
                  </svg>
                </button>
                <button
                  class="fp-icon-btn"
                  onClick={() => window.auraApp.control('previous')}
                  title="Précédent"
                  type="button"
                >
                  <svg
                    fill="currentColor"
                    height="16"
                    viewBox="0 0 24 24"
                    width="16"
                  >
                    <path d="M6 6h2v12H6zm3.5 6l8.5 6V6z" />
                  </svg>
                </button>
                <button
                  class="fp-white-play-sm"
                  onClick={() => window.auraApp.control('playPause')}
                  title={props.isPaused ? 'Lecture' : 'Pause'}
                  type="button"
                >
                  <Show
                    fallback={
                      <svg
                        fill="currentColor"
                        height="15"
                        viewBox="0 0 24 24"
                        width="15"
                      >
                        <rect height="14" width="4" x="6" y="5" />
                        <rect height="14" width="4" x="14" y="5" />
                      </svg>
                    }
                    when={props.isPaused}
                  >
                    <svg
                      fill="currentColor"
                      height="15"
                      viewBox="0 0 24 24"
                      width="15"
                    >
                      <polygon points="7 5 19 12 7 19 7 5" />
                    </svg>
                  </Show>
                </button>
                <button
                  class="fp-icon-btn"
                  onClick={() => window.auraApp.control('next')}
                  title="Suivant"
                  type="button"
                >
                  <svg
                    fill="currentColor"
                    height="16"
                    viewBox="0 0 24 24"
                    width="16"
                  >
                    <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
                  </svg>
                </button>
              </div>
            </div>

            <button
              class="fp-drawer-handle fp-drawer-close-handle"
              onMouseDown={handleDrawerPointerDown}
              onMouseUp={handleDrawerPointerUp}
              title="Refermer le tiroir"
              type="button"
            >
              <span class="fp-handle-bar" />
            </button>

            <div class="fp-drawer-subheader">
              <div>
                <div class="fp-drawer-from">Lecture à partir de</div>
                <div class="fp-drawer-source">
                  {props.state.queueSource || 'Musique'}
                </div>
              </div>
              <button
                class="fp-action-pill"
                disabled={!np()}
                onClick={() => {
                  const t = currentTrackRef();
                  if (t) props.onSaveToPlaylist(t);
                }}
                type="button"
              >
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
                  <line x1="8" x2="21" y1="6" y2="6" />
                  <line x1="8" x2="21" y1="12" y2="12" />
                  <line x1="8" x2="15" y1="18" y2="18" />
                  <line x1="19" x2="19" y1="15" y2="21" />
                  <line x1="16" x2="22" y1="18" y2="18" />
                </svg>
                <span>Enregistrer</span>
              </button>
            </div>

            <div class="fp-drawer-queue-scroll">
              <Show
                fallback={
                  <div class="empty-box" style={{ margin: '12px' }}>
                    La file d'attente se remplit dès qu'un titre ou mix démarre.
                  </div>
                }
                when={props.queue.length > 0}
              >
                <For each={props.queue}>
                  {(qItem) => (
                    <div
                      class="fp-queue-row"
                      data-drop-target={dropIdx() === qItem.index}
                      data-playing={qItem.selected}
                      draggable={true}
                      onClick={() =>
                        window.auraApp.control('setQueueIndex', qItem.index)
                      }
                      onDragEnd={() => {
                        setDragIdx(null);
                        setDropIdx(null);
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDropIdx(qItem.index);
                      }}
                      onDragStart={() => setDragIdx(qItem.index)}
                      onDrop={(e) => {
                        e.preventDefault();
                        handleReorderDrop(qItem.index);
                      }}
                    >
                      <div class="fp-q-thumb">
                        <Show fallback={<span>♪</span>} when={qItem.thumbnail}>
                          {(src) => <img alt={qItem.title} src={src()} />}
                        </Show>
                      </div>
                      <div class="fp-q-meta">
                        <div class="fp-q-title">{qItem.title}</div>
                        <div class="fp-q-sub">
                          <Show when={qItem.isExplicit}>
                            <span class="fp-explicit-badge">E</span>
                          </Show>
                          <span>
                            {qItem.artist}
                            {qItem.metaText || qItem.duration
                              ? ` • ${qItem.metaText || qItem.duration}`
                              : ''}
                          </span>
                        </div>
                      </div>
                      <span
                        class="fp-q-drag-handle"
                        onClick={(e) => e.stopPropagation()}
                        title="Glisser pour réorganiser"
                      >
                        =
                      </span>
                    </div>
                  )}
                </For>
              </Show>
            </div>
          </Show>
        </div>
      </Show>
    </div>
  );
};
