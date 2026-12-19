import { For, type JSX, Show } from 'solid-js';

import { ProfileAvatarImg } from './AvatarPresets';

import type { AppFullState, AuraTrackRef } from './types';

export const ProfilePage = (props: {
  state: AppFullState;
  onEditProfile: () => void;
  onSwitchProfile: () => void;
  onCreatePlaylist: () => void;
  onPlayTrack: (track: AuraTrackRef) => void;
  onOpenPlaylist: (
    id: string,
    kind: 'local' | 'playlist' | 'spotify',
    meta: { title: string; subtitle?: string; thumbnail?: string | null },
  ) => void;
}): JSX.Element => {
  const totalPlaylists = () =>
    props.state.localPlaylists.length +
    props.state.ytmPlaylists.length +
    props.state.spotify.playlists.length;

  return (
    <div class="profile-page-wrap">
      {/* Minimalist Profile Header */}
      <section class="profile-page-hero">
        <ProfileAvatarImg
          avatarDataUrl={props.state.profile.avatarDataUrl}
          avatarPresetId={props.state.profile.avatarPresetId}
          class="profile-page-avatar"
          name={props.state.profile.displayName}
        />

        <div class="profile-page-info">
          <span class="profile-page-eyebrow">Profil Soundstream</span>
          <h2 class="profile-page-name">
            {(props.state.profile.displayName || 'Ayoub').toUpperCase()}
          </h2>
          <p class="profile-page-stats">
            {props.state.totalPlays} écoute
            {props.state.totalPlays > 1 ? 's' : ''} • {totalPlaylists()}{' '}
            playlist
            {totalPlaylists() > 1 ? 's' : ''} • {props.state.favorites.length}{' '}
            favori{props.state.favorites.length > 1 ? 's' : ''}
          </p>

          <div class="profile-page-actions">
            <button
              class="profile-pill-btn"
              onClick={() => props.onEditProfile()}
              type="button"
            >
              Modifier
            </button>
            <button
              class="profile-pill-btn"
              onClick={() => {
                window.auraApp.share({ type: 'app' }).catch(() => {});
              }}
              type="button"
            >
              Partager
            </button>
            <button
              class="profile-pill-btn"
              onClick={() => props.onSwitchProfile()}
              type="button"
            >
              Changer de profil
            </button>
          </div>
        </div>
      </section>

      {/* Section: Titres en boucle */}
      <section class="shelf-block">
        <div class="shelf-header">
          <h3 class="shelf-title">Titres en boucle</h3>
        </div>

        <Show
          fallback={
            <div class="empty-box">
              Écoutez des titres avec ce profil pour voir apparaître vos
              morceaux joués en boucle.
            </div>
          }
          when={props.state.repeatTracks.length > 0}
        >
          <div class="repeat-list">
            <For each={props.state.repeatTracks.slice(0, 12)}>
              {(stat, idx) => (
                <button
                  class="repeat-row"
                  data-playing={
                    props.state.nowPlaying?.videoId === stat.track.id
                  }
                  onClick={() => props.onPlayTrack(stat.track)}
                  type="button"
                >
                  <span class="track-index">{idx() + 1}</span>
                  <div class="track-thumb">
                    <Show fallback={<span>♪</span>} when={stat.track.thumbnail}>
                      {(src) => <img alt={stat.track.title} src={src()} />}
                    </Show>
                  </div>
                  <div class="track-meta">
                    <div class="track-title">{stat.track.title}</div>
                    <div class="track-sub">
                      {stat.track.artist} • {stat.count} lecture
                      {stat.count > 1 ? 's' : ''}
                    </div>
                  </div>
                  <Show when={stat.track.album}>
                    <span class="repeat-album">{stat.track.album}</span>
                  </Show>
                </button>
              )}
            </For>
          </div>
        </Show>
      </section>

      {/* Section: Playlists du profil */}
      <section class="shelf-block">
        <div class="shelf-header">
          <h3 class="shelf-title">Playlists</h3>
          <button
            class="btn-secondary"
            onClick={() => props.onCreatePlaylist()}
            type="button"
          >
            + Nouvelle playlist
          </button>
        </div>

        <div class="cards-grid">
          <For each={props.state.localPlaylists}>
            {(pl) => (
              <div
                class="media-card"
                onClick={() =>
                  props.onOpenPlaylist(pl.id, 'local', {
                    subtitle: `${pl.tracks.length} titre${pl.tracks.length > 1 ? 's' : ''}`,
                    thumbnail: pl.thumbnail,
                    title: pl.title,
                  })
                }
              >
                <div class="media-thumb-box">
                  <Show
                    fallback={<div class="media-thumb-empty">♪</div>}
                    when={pl.thumbnail}
                  >
                    {(src) => <img alt={pl.title} src={src()} />}
                  </Show>
                </div>
                <div class="media-title">{pl.title}</div>
                <div class="media-sub">
                  Playlist locale • {pl.tracks.length} titre
                  {pl.tracks.length > 1 ? 's' : ''}
                </div>
              </div>
            )}
          </For>

          <For each={props.state.ytmPlaylists}>
            {(pl) => (
              <div
                class="media-card"
                onClick={() =>
                  props.onOpenPlaylist(pl.id, 'playlist', {
                    subtitle: pl.subtitle,
                    thumbnail: pl.thumbnail,
                    title: pl.title,
                  })
                }
              >
                <div class="media-thumb-box">
                  <Show
                    fallback={<div class="media-thumb-empty">♪</div>}
                    when={pl.thumbnail}
                  >
                    {(src) => <img alt={pl.title} src={src()} />}
                  </Show>
                </div>
                <div class="media-title">{pl.title}</div>
                <div class="media-sub">{pl.subtitle || 'YouTube Music'}</div>
              </div>
            )}
          </For>

          <For each={props.state.spotify.playlists}>
            {(pl) => (
              <div
                class="media-card"
                onClick={() =>
                  props.onOpenPlaylist(pl.id, 'spotify', {
                    subtitle: `Spotify • ${pl.trackCount} titres`,
                    thumbnail: pl.image,
                    title: pl.name,
                  })
                }
              >
                <div class="media-thumb-box">
                  <Show
                    fallback={<div class="media-thumb-empty">♪</div>}
                    when={pl.image}
                  >
                    {(src) => <img alt={pl.name} src={src()} />}
                  </Show>
                </div>
                <div class="media-title">{pl.name}</div>
                <div class="media-sub">Spotify • {pl.trackCount} titres</div>
              </div>
            )}
          </For>
        </div>
      </section>
    </div>
  );
};
