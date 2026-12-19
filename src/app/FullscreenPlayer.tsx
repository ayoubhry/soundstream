import { createEffect, createSignal, For, type JSX, Show } from 'solid-js';

import type { FullscreenTab } from './FloatingPlayer';
import type {
  AppFullState,
  AppQueueItem,
  AuraCatalogShelf,
  AuraLyricsData,
  AuraTrackCommentsResult,
  AuraTrackMetadata,
  AuraTrackRef,
} from './types';

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export const FullscreenPlayer = (props: {
  state: AppFullState;
  metadata: AuraTrackMetadata | null;
  queue: AppQueueItem[];
  lyricsData: AuraLyricsData | null;
  lyricsLoading: boolean;
  activeLyricIndex: number;
  commentsData: AuraTrackCommentsResult | null;
  commentsLoading: boolean;
  relatedShelves: AuraCatalogShelf[];
  relatedLoading: boolean;
  elapsedSec: number;
  durationSec: number;
  isPaused: boolean;
  tintColor: string;
  mediaMode: 'audio' | 'video';
  videoStream: MediaStream | null;
  videoStatusMsg: string;
  activeTab: FullscreenTab;
  onTabChange: (tab: FullscreenTab) => void;
  onSetMediaMode: (mode: 'audio' | 'video') => void;
  onSeekClick: (e: MouseEvent & { currentTarget: HTMLDivElement }) => void;
  onSaveToPlaylist: (track: AuraTrackRef) => void;
  onPlayTrack: (track: AuraTrackRef) => void;
  onOpenCollection: (
    id: string,
    kind: 'playlist' | 'album' | 'artist',
    meta: { title: string; subtitle?: string; thumbnail?: string | null },
  ) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}): JSX.Element => {
  const [dragIdx, setDragIdx] = createSignal<number | null>(null);
  const [dropIdx, setDropIdx] = createSignal<number | null>(null);
  let fsVideoRef: HTMLVideoElement | undefined;

  createEffect(() => {
    const stream = props.videoStream;
    if (
      props.mediaMode === 'video' &&
      fsVideoRef &&
      stream &&
      fsVideoRef.srcObject !== stream
    ) {
      fsVideoRef.srcObject = stream;
      fsVideoRef.play().catch(() => {});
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

  const handleReorderDrop = (targetIndex: number) => {
    const from = dragIdx();
    setDragIdx(null);
    setDropIdx(null);
    if (from === null || from === targetIndex) return;
    window.auraApp.moveQueueItem(from, targetIndex);
  };

  return (
    <div
      class="fs-overlay"
      style={{
        background: `linear-gradient(180deg, ${props.tintColor} 0%, #0D0D11 100%)`,
      }}
    >
      {/* Top Drag Strip + Exit Fullscreen clearing Windows titleBarOverlay */}
      <header class="fs-header">
        <span class="fs-header-brand">Soundstream</span>
        <button
          class="fs-close-btn"
          onClick={() => props.onClose()}
          title="Fermer le mode plein écran (Échap)"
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
            <polyline points="4 14 10 14 10 20" />
            <polyline points="20 10 14 10 14 4" />
            <line x1="14" x2="21" y1="10" y2="3" />
            <line x1="3" x2="10" y1="21" y2="14" />
          </svg>
          <span>Réduire</span>
        </button>
      </header>

      {/* Balanced 2-Column Workspace */}
      <div class="fs-body">
        {/* LEFT COLUMN: Cover / Synced Video + Track Controls */}
        <section class="fs-left-col">
          <div class="fp-av-pill">
            <button
              class="fp-av-btn"
              data-active={props.mediaMode === 'audio'}
              onClick={() => props.onSetMediaMode('audio')}
              type="button"
            >
              <span>Audio</span>
            </button>
            <button
              class="fp-av-btn"
              data-active={props.mediaMode === 'video'}
              onClick={() => props.onSetMediaMode('video')}
              type="button"
            >
              <span>Vidéo</span>
            </button>
          </div>

          <div class="fs-visual-frame">
            <Show
              fallback={
                <Show
                  fallback={<div class="fs-cover-fallback">♪</div>}
                  when={np()?.thumbnail}
                >
                  {(src) => (
                    <img
                      alt={np()?.title || 'Pochette'}
                      class="fs-cover-img"
                      src={src()}
                    />
                  )}
                </Show>
              }
              when={props.mediaMode === 'video' && props.videoStream}
            >
              <video
                autoplay
                class="fs-video-el"
                muted
                playsinline
                ref={(el) => {
                  fsVideoRef = el;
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

          <div class="fs-meta-block">
            <h2 class="fs-title">{np()?.title || 'Aucun titre en lecture'}</h2>
            <p class="fs-artist">{np()?.artist || 'Soundstream'}</p>
          </div>

          <div class="fs-seek-block">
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
                  title="Son"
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

          <div class="fs-transport-row">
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
              class="fs-white-play-btn"
              disabled={!np()}
              onClick={() => window.auraApp.control('playPause')}
              title={props.isPaused ? 'Lecture' : 'Pause'}
              type="button"
            >
              <Show
                fallback={
                  <svg
                    fill="currentColor"
                    height="26"
                    viewBox="0 0 24 24"
                    width="26"
                  >
                    <rect height="14" width="4" x="6" y="5" />
                    <rect height="14" width="4" x="14" y="5" />
                  </svg>
                }
                when={props.isPaused}
              >
                <svg
                  fill="currentColor"
                  height="26"
                  viewBox="0 0 24 24"
                  width="26"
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
        </section>

        {/* RIGHT COLUMN: 4 Underlined Tabs (À SUIVRE, PAROLES, COMMENTAIRES, SIMILAIRES) */}
        <section class="fs-right-col">
          <div class="fs-tabs-nav">
            <button
              class="fs-tab-btn"
              data-active={props.activeTab === 'upnext'}
              onClick={() => {
                window.auraApp.control('requestQueue');
                props.onTabChange('upnext');
              }}
              type="button"
            >
              À SUIVRE
            </button>
            <button
              class="fs-tab-btn"
              data-active={props.activeTab === 'lyrics'}
              onClick={() => props.onTabChange('lyrics')}
              type="button"
            >
              PAROLES
            </button>
            <button
              class="fs-tab-btn"
              data-active={props.activeTab === 'comments'}
              onClick={() => props.onTabChange('comments')}
              type="button"
            >
              COMMENTAIRES
              <Show when={props.metadata?.commentCountLabel}>
                <span class="fs-tab-count">
                  ({props.metadata?.commentCountLabel})
                </span>
              </Show>
            </button>
            <button
              class="fs-tab-btn"
              data-active={props.activeTab === 'related'}
              onClick={() => props.onTabChange('related')}
              type="button"
            >
              SIMILAIRES
            </button>
          </div>

          <div class="fs-tab-content">
            {/* TAB 1: À SUIVRE */}
            <Show when={props.activeTab === 'upnext'}>
              <div class="fs-upnext-head">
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
                  <span>Enregistrer</span>
                </button>
              </div>

              <div class="fs-scroll-list">
                <Show
                  fallback={
                    <div class="empty-box">
                      Aucun morceau en attente dans la file pour le moment.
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
                          <Show
                            fallback={<span>♪</span>}
                            when={qItem.thumbnail}
                          >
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
                        >
                          =
                        </span>
                      </div>
                    )}
                  </For>
                </Show>
              </div>
            </Show>

            {/* TAB 2: PAROLES */}
            <Show when={props.activeTab === 'lyrics'}>
              <div class="fs-scroll-list fs-lyrics-container">
                <Show when={props.lyricsLoading}>
                  <div class="empty-box">Recherche des paroles...</div>
                </Show>

                <Show
                  when={
                    !props.lyricsLoading &&
                    (props.lyricsData?.synced.length ?? 0) > 0
                  }
                >
                  <For each={props.lyricsData?.synced ?? []}>
                    {(line, i) => (
                      <div
                        class="fs-lyric-line"
                        data-active={props.activeLyricIndex === i()}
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
                    !props.lyricsLoading &&
                    (props.lyricsData?.synced.length ?? 0) === 0 &&
                    props.lyricsData?.plain
                  }
                >
                  <pre class="fs-lyrics-plain">{props.lyricsData?.plain}</pre>
                </Show>

                <Show
                  when={
                    !props.lyricsLoading &&
                    (props.lyricsData?.synced.length ?? 0) === 0 &&
                    !props.lyricsData?.plain
                  }
                >
                  <div class="empty-box">
                    Aucune parole disponible pour ce morceau.
                  </div>
                </Show>
              </div>
            </Show>

            {/* TAB 3: COMMENTAIRES */}
            <Show when={props.activeTab === 'comments'}>
              <div class="fs-scroll-list">
                <Show when={props.commentsLoading}>
                  <div class="empty-box">Chargement des commentaires...</div>
                </Show>
                <Show
                  when={
                    !props.commentsLoading &&
                    (props.commentsData?.comments.length ?? 0) > 0
                  }
                >
                  <For each={props.commentsData?.comments ?? []}>
                    {(c) => (
                      <div class="fs-comment-card">
                        <div class="fs-comment-avatar">
                          <Show
                            fallback={
                              <span>
                                {(c.author || 'A').slice(0, 1).toUpperCase()}
                              </span>
                            }
                            when={c.avatarUrl}
                          >
                            {(src) => <img alt={c.author} src={src()} />}
                          </Show>
                        </div>
                        <div class="fs-comment-body">
                          <div class="fs-comment-head">
                            <span class="fs-comment-author">{c.author}</span>
                            <span class="fs-comment-time">
                              {c.publishedTime}
                            </span>
                          </div>
                          <p class="fs-comment-text">{c.text}</p>
                          <div class="fs-comment-foot">
                            <Show when={c.likeCount}>
                              <span>👍 {c.likeCount}</span>
                            </Show>
                            <Show when={c.replyCount > 0}>
                              <span>
                                {c.replyCount} réponse
                                {c.replyCount > 1 ? 's' : ''}
                              </span>
                            </Show>
                          </div>
                        </div>
                      </div>
                    )}
                  </For>
                </Show>
                <Show
                  when={
                    !props.commentsLoading &&
                    (props.commentsData?.comments.length ?? 0) === 0
                  }
                >
                  <div class="empty-box">
                    Aucun commentaire disponible pour ce titre.
                  </div>
                </Show>
              </div>
            </Show>

            {/* TAB 4: SIMILAIRES */}
            <Show when={props.activeTab === 'related'}>
              <div class="fs-scroll-list">
                <Show when={props.relatedLoading}>
                  <div class="empty-box">
                    Chargement des titres et artistes similaires...
                  </div>
                </Show>
                <Show when={!props.relatedLoading}>
                  <Show
                    fallback={
                      <div class="empty-box">
                        Aucune suggestion similaire disponible pour ce morceau.
                      </div>
                    }
                    when={props.relatedShelves.length > 0}
                  >
                    <For each={props.relatedShelves}>
                      {(shelf) => (
                        <div class="fs-related-shelf">
                          <h4 class="fs-related-title">{shelf.title}</h4>
                          <div class="fs-related-grid">
                            <For each={shelf.items.slice(0, 8)}>
                              {(item) => (
                                <div
                                  class="media-card"
                                  onClick={() => {
                                    if (
                                      item.kind === 'song' ||
                                      item.kind === 'video'
                                    ) {
                                      props.onPlayTrack({
                                        artist: item.subtitle,
                                        durationSeconds: item.durationSeconds,
                                        id: item.id,
                                        thumbnail: item.thumbnail,
                                        title: item.title,
                                      });
                                    } else {
                                      props.onOpenCollection(
                                        item.id,
                                        item.kind,
                                        {
                                          subtitle: item.subtitle,
                                          thumbnail: item.thumbnail,
                                          title: item.title,
                                        },
                                      );
                                      props.onClose();
                                    }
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
                        </div>
                      )}
                    </For>
                  </Show>
                </Show>
              </div>
            </Show>
          </div>
        </section>
      </div>
    </div>
  );
};
