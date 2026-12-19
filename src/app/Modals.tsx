import { createSignal, For, type JSX, Show, untrack } from 'solid-js';

import { AVATAR_PRESETS, ProfileAvatarImg } from './AvatarPresets';

import type { AppFullState, AppPluginSummary, AuraTrackRef } from './types';

export const ProfileModal = (props: {
  state: AppFullState;
  onClose: () => void;
  onToast: (msg: string) => void;
}): JSX.Element => {
  const initialProfile = untrack(() => props.state.profile);
  const [displayName, setDisplayName] = createSignal(
    initialProfile.displayName,
  );
  const [subtitle, setSubtitle] = createSignal(
    initialProfile.subtitle || 'Profil local',
  );
  const [presetId, setPresetId] = createSignal(
    initialProfile.avatarPresetId || 'obsidian',
  );

  const handleSave = async () => {
    await window.auraApp.updateProfile({
      avatarPresetId: presetId(),
      badge: '',
      displayName: displayName(),
      subtitle: subtitle(),
    });
    props.onToast('Profil Soundstream mis à jour !');
    props.onClose();
  };

  return (
    <div class="modal-backdrop" onClick={() => props.onClose()}>
      <div class="modal-card" onClick={(e) => e.stopPropagation()}>
        <div class="modal-header">
          <h2>Modifier mon profil</h2>
          <button
            class="ctrl-btn"
            onClick={() => props.onClose()}
            type="button"
          >
            ✕
          </button>
        </div>

        <div class="modal-body">
          <div class="account-row">
            <div
              style={{
                'align-items': 'center',
                'display': 'flex',
                'gap': '14px',
              }}
            >
              <ProfileAvatarImg
                avatarDataUrl={props.state.profile.avatarDataUrl}
                avatarPresetId={presetId()}
                class="launcher-modal-avatar"
                name={displayName() || 'A'}
              />
              <div>
                <div style={{ 'font-size': '14px', 'font-weight': '600' }}>
                  Photo de profil
                </div>
                <div
                  style={{ 'color': 'var(--aura-muted)', 'font-size': '12px' }}
                >
                  PNG, JPG ou WEBP importé localement
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                class="btn-secondary"
                onClick={() => {
                  window.auraApp.pickAvatar().catch(() => {});
                }}
                type="button"
              >
                Importer
              </button>
              <Show when={props.state.profile.avatarDataUrl}>
                <button
                  class="btn-secondary"
                  onClick={() => {
                    window.auraApp
                      .updateProfile({ avatarDataUrl: null })
                      .catch(() => {});
                  }}
                  type="button"
                >
                  Retirer
                </button>
              </Show>
            </div>
          </div>

          <div class="field-group">
            <label class="field-label">Couleur d'avatar (sans photo)</label>
            <div class="preset-avatars-row">
              <For each={AVATAR_PRESETS}>
                {(preset) => (
                  <button
                    class="preset-avatar-chip"
                    data-active={
                      !props.state.profile.avatarDataUrl &&
                      presetId() === preset.id
                    }
                    onClick={() => {
                      setPresetId(preset.id);
                      if (props.state.profile.avatarDataUrl) {
                        window.auraApp
                          .updateProfile({
                            avatarDataUrl: null,
                            avatarPresetId: preset.id,
                          })
                          .catch(() => {});
                      }
                    }}
                    style={{
                      'background-color': preset.bg,
                      'color': preset.fg,
                    }}
                    title={preset.label}
                    type="button"
                  >
                    {(displayName() || 'A').slice(0, 1).toUpperCase()}
                  </button>
                )}
              </For>
            </div>
          </div>

          <div class="field-group">
            <label class="field-label">Nom du profil</label>
            <input
              class="aura-input"
              onInput={(e) => setDisplayName(e.currentTarget.value)}
              placeholder="Votre prénom ou pseudo..."
              type="text"
              value={displayName()}
            />
          </div>

          <div class="field-group">
            <label class="field-label">Description courte</label>
            <input
              class="aura-input"
              onInput={(e) => setSubtitle(e.currentTarget.value)}
              placeholder="Profil principal..."
              type="text"
              value={subtitle()}
            />
          </div>
        </div>

        <div class="modal-footer">
          <button
            class="btn-secondary"
            onClick={() => props.onClose()}
            type="button"
          >
            Annuler
          </button>
          <button
            class="btn-accent"
            onClick={() => {
              handleSave().catch(() => {});
            }}
            type="button"
          >
            Enregistrer
          </button>
        </div>
      </div>
    </div>
  );
};

export const PlaylistModal = (props: {
  state: AppFullState;
  trackToSave?: AuraTrackRef | null;
  onClose: () => void;
  onToast: (msg: string) => void;
}): JSX.Element => {
  const [newName, setNewName] = createSignal('');
  const [busy, setBusy] = createSignal(false);

  const handleCreate = async (e: Event) => {
    e.preventDefault();
    const title = newName().trim();
    if (!title || busy()) return;
    setBusy(true);
    try {
      await window.auraApp.createLocalPlaylist(
        title,
        props.trackToSave ?? undefined,
      );
      props.onToast(
        props.trackToSave
          ? `Playlist « ${title} » créée avec le titre !`
          : `Playlist « ${title} » créée !`,
      );
      props.onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleAddToExisting = async (playlistId: string, plTitle: string) => {
    if (!props.trackToSave) return;
    const added = await window.auraApp.addTrackToPlaylist(
      playlistId,
      props.trackToSave,
    );
    props.onToast(
      added ? `Ajouté à « ${plTitle} » !` : `Déjà présent dans « ${plTitle} ».`,
    );
    props.onClose();
  };

  return (
    <div class="modal-backdrop" onClick={() => props.onClose()}>
      <div class="modal-card" onClick={(e) => e.stopPropagation()}>
        <div class="modal-header">
          <h2>
            {props.trackToSave
              ? 'Enregistrer dans une playlist'
              : 'Nouvelle playlist'}
          </h2>
          <button
            class="ctrl-btn"
            onClick={() => props.onClose()}
            type="button"
          >
            ✕
          </button>
        </div>

        <div class="modal-body">
          <Show when={props.trackToSave}>
            {(track) => (
              <div class="account-box">
                <div style={{ 'font-size': '13px', 'font-weight': '600' }}>
                  {track().title}
                </div>
                <div
                  style={{ 'color': 'var(--aura-muted)', 'font-size': '12px' }}
                >
                  {track().artist}
                </div>
              </div>
            )}
          </Show>

          <Show
            when={props.trackToSave && props.state.localPlaylists.length > 0}
          >
            <div class="field-group">
              <label class="field-label">Playlists de ce profil</label>
              <div class="tracks-list">
                <For each={props.state.localPlaylists}>
                  {(pl) => (
                    <button
                      class="track-row"
                      onClick={() => {
                        handleAddToExisting(pl.id, pl.title).catch(() => {});
                      }}
                      type="button"
                    >
                      <div class="track-thumb">
                        <Show fallback={<span>♪</span>} when={pl.thumbnail}>
                          {(src) => <img alt={pl.title} src={src()} />}
                        </Show>
                      </div>
                      <div class="track-meta">
                        <div class="track-title">{pl.title}</div>
                        <div class="track-sub">
                          {pl.tracks.length} titre
                          {pl.tracks.length > 1 ? 's' : ''}
                        </div>
                      </div>
                      <span
                        style={{
                          'color': 'var(--aura-muted)',
                          'font-size': '12px',
                        }}
                      >
                        + Ajouter
                      </span>
                    </button>
                  )}
                </For>
              </div>
            </div>
          </Show>

          <form
            class="field-group"
            onSubmit={(e) => {
              handleCreate(e).catch(() => {});
            }}
          >
            <label class="field-label">Créer une nouvelle playlist</label>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                autofocus
                class="aura-input"
                maxlength="64"
                onInput={(e) => setNewName(e.currentTarget.value)}
                placeholder="Nom de la playlist..."
                type="text"
                value={newName()}
              />
              <button class="btn-accent" disabled={busy()} type="submit">
                Créer
              </button>
            </div>
          </form>
        </div>

        <div class="modal-footer">
          <button
            class="btn-secondary"
            onClick={() => props.onClose()}
            type="button"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};

export const AccountsModal = (props: {
  state: AppFullState;
  onClose: () => void;
  onToast: (msg: string) => void;
}): JSX.Element => {
  const [spotifyClientId, setSpotifyClientId] = createSignal(
    untrack(() => props.state.spotify.clientId),
  );
  const [busySpotify, setBusySpotify] = createSignal(false);
  const [spotifyError, setSpotifyError] = createSignal('');

  const handleConnectSpotify = async () => {
    setSpotifyError('');
    setBusySpotify(true);
    try {
      await window.auraApp.spotifyConnect(spotifyClientId());
      props.onToast('Spotify connecté et playlists synchronisées !');
    } catch (err) {
      setSpotifyError(
        err instanceof Error ? err.message : 'Erreur de connexion Spotify',
      );
    } finally {
      setBusySpotify(false);
    }
  };

  const handleSyncSpotify = async () => {
    setSpotifyError('');
    setBusySpotify(true);
    try {
      await window.auraApp.spotifySync();
      props.onToast('Playlists Spotify synchronisées !');
    } catch (err) {
      setSpotifyError(
        err instanceof Error ? err.message : 'Échec de synchronisation Spotify',
      );
    } finally {
      setBusySpotify(false);
    }
  };

  return (
    <div class="modal-backdrop" onClick={() => props.onClose()}>
      <div class="modal-card" onClick={(e) => e.stopPropagation()}>
        <div class="modal-header">
          <h2>Comptes connectés &amp; Synchronisation</h2>
          <button
            class="ctrl-btn"
            onClick={() => props.onClose()}
            type="button"
          >
            ✕
          </button>
        </div>

        <div class="modal-body">
          {/* YouTube Music Account Card */}
          <div class="account-box">
            <div class="account-row">
              <div>
                <div style={{ 'font-size': '14.5px', 'font-weight': '700' }}>
                  YouTube Music (Moteur Audio)
                </div>
                <div
                  style={{ 'font-size': '12px', 'color': 'var(--aura-muted)' }}
                >
                  {props.state.ytm.connected
                    ? 'Compte lié — recommandations et playlists personnelles synchronisées.'
                    : 'Mode autonome actif sans compte. Liez un compte pour retrouver vos playlists.'}
                </div>
              </div>
              <Show
                fallback={
                  <button
                    class="btn-accent"
                    onClick={() => window.auraApp.ytmLogin()}
                    type="button"
                  >
                    Lier mon compte
                  </button>
                }
                when={props.state.ytm.connected}
              >
                <button
                  class="btn-secondary"
                  onClick={() => {
                    window.auraApp.ytmDisconnect().catch(() => {});
                  }}
                  type="button"
                >
                  Déconnecter
                </button>
              </Show>
            </div>

            <Show when={props.state.ytm.needsConsent}>
              <div class="account-row" style={{ 'padding-top': '4px' }}>
                <span style={{ 'font-size': '12px', 'color': '#fde68a' }}>
                  La session audio nécessite une validation initiale des
                  cookies.
                </span>
                <button
                  class="btn-secondary"
                  onClick={() => window.auraApp.ytmConsent()}
                  type="button"
                >
                  Valider maintenant
                </button>
              </div>
            </Show>
          </div>

          {/* Spotify OAuth PKCE Card */}
          <div class="account-box">
            <div class="account-row">
              <div>
                <div
                  style={{
                    'display': 'flex',
                    'align-items': 'center',
                    'gap': '8px',
                    'font-size': '14.5px',
                    'font-weight': '700',
                  }}
                >
                  <span
                    class="pl-dot spotify"
                    style={{ height: '9px', width: '9px' }}
                  />
                  <span>Spotify (OAuth + Playlists)</span>
                </div>
                <div
                  style={{ 'font-size': '12px', 'color': 'var(--aura-muted)' }}
                >
                  {props.state.spotify.accessToken
                    ? `Connecté en tant que ${props.state.spotify.userName ?? 'Spotify'} • ${props.state.spotify.playlists.length} playlists synchronisées`
                    : 'Connectez votre compte Spotify via OAuth PKCE pour importer vos playlists dans Soundstream.'}
                </div>
              </div>
              <Show when={props.state.spotify.accessToken}>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    class="btn-secondary"
                    disabled={busySpotify()}
                    onClick={() => {
                      handleSyncSpotify().catch(() => {});
                    }}
                    type="button"
                  >
                    Synchroniser
                  </button>
                  <button
                    class="btn-secondary"
                    onClick={() => {
                      window.auraApp.spotifyDisconnect().catch(() => {});
                    }}
                    type="button"
                  >
                    Déconnecter
                  </button>
                </div>
              </Show>
            </div>

            <div class="field-group">
              <label class="field-label">
                Spotify Client ID (Application Web API)
              </label>
              <input
                class="aura-input"
                onInput={(e) => setSpotifyClientId(e.currentTarget.value)}
                placeholder="Ex: 4a1b2c3d4e5f..."
                type="text"
                value={spotifyClientId()}
              />
            </div>

            <div class="account-row">
              <div
                style={{ 'font-size': '11.5px', 'color': 'var(--aura-muted)' }}
              >
                Redirect URI à ajouter sur{' '}
                <span style={{ color: '#fff' }}>developer.spotify.com</span> :{' '}
                <code>{props.state.spotifyRedirectUri}</code>
              </div>
              <button
                class="btn-secondary"
                onClick={() => {
                  window.auraApp
                    .copyText(props.state.spotifyRedirectUri)
                    .then(() => props.onToast('Redirect URI copiée !'))
                    .catch(() => {});
                }}
                style={{ 'font-size': '11px', 'padding': '5px 9px' }}
                type="button"
              >
                Copier URI
              </button>
            </div>

            <Show when={spotifyError()}>
              <div style={{ 'color': '#fda4af', 'font-size': '12px' }}>
                {spotifyError()}
              </div>
            </Show>

            <Show when={!props.state.spotify.accessToken}>
              <button
                class="btn-accent"
                disabled={busySpotify()}
                onClick={() => {
                  handleConnectSpotify().catch(() => {});
                }}
                style={{ 'align-self': 'flex-start' }}
                type="button"
              >
                {busySpotify()
                  ? 'Connexion en cours...'
                  : 'Connecter mon compte Spotify'}
              </button>
            </Show>
          </div>
        </div>

        <div class="modal-footer">
          <button
            class="btn-secondary"
            onClick={() => props.onClose()}
            type="button"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};

export const SettingsModal = (props: {
  state: AppFullState;
  plugins: AppPluginSummary[];
  onRefreshPlugins: () => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}): JSX.Element => {
  const [tab, setTab] = createSignal<'general' | 'plugins' | 'share'>(
    'general',
  );
  const [pagesUrl, setPagesUrl] = createSignal(
    untrack(() => props.state.share.pagesBaseUrl),
  );
  const [repo, setRepo] = createSignal(
    untrack(() => props.state.share.githubRepo),
  );

  const handleSaveShare = async () => {
    await window.auraApp.updateShareConfig({
      githubRepo: repo(),
      pagesBaseUrl: pagesUrl(),
    });
    props.onToast('Configuration de partage enregistrée !');
  };

  return (
    <div class="modal-backdrop" onClick={() => props.onClose()}>
      <div class="modal-card" onClick={(e) => e.stopPropagation()}>
        <div class="modal-header">
          <h2>Paramètres Soundstream</h2>
          <button
            class="ctrl-btn"
            onClick={() => props.onClose()}
            type="button"
          >
            ✕
          </button>
        </div>

        <div class="modal-body">
          <div class="tabs-bar">
            <button
              class="tab-pill"
              data-active={tab() === 'general'}
              onClick={() => setTab('general')}
              type="button"
            >
              Général &amp; Audio
            </button>
            <button
              class="tab-pill"
              data-active={tab() === 'plugins'}
              onClick={() => setTab('plugins')}
              type="button"
            >
              Extensions ({props.plugins.filter((p) => p.enabled).length})
            </button>
            <button
              class="tab-pill"
              data-active={tab() === 'share'}
              onClick={() => setTab('share')}
              type="button"
            >
              Partage &amp; GitHub Pages
            </button>
          </div>

          <Show when={tab() === 'general'}>
            <label class="toggle-row">
              <div>
                <div style={{ 'font-size': '13px', 'font-weight': '600' }}>
                  Réduire dans la zone de notification
                </div>
                <div
                  style={{
                    'font-size': '11.5px',
                    'color': 'var(--aura-muted)',
                  }}
                >
                  Garde la musique active lors de la fermeture de la fenêtre
                </div>
              </div>
              <input
                checked={props.state.appOptions.tray}
                onChange={(e) => {
                  window.auraApp
                    .updateOptions({ tray: e.currentTarget.checked })
                    .catch(() => {});
                }}
                type="checkbox"
              />
            </label>

            <label class="toggle-row">
              <div>
                <div style={{ 'font-size': '13px', 'font-weight': '600' }}>
                  Lancer Soundstream avec Windows
                </div>
              </div>
              <input
                checked={props.state.appOptions.startAtLogin}
                onChange={(e) => {
                  window.auraApp
                    .updateOptions({ startAtLogin: e.currentTarget.checked })
                    .catch(() => {});
                }}
                type="checkbox"
              />
            </label>

            <label class="toggle-row">
              <div>
                <div style={{ 'font-size': '13px', 'font-weight': '600' }}>
                  Ouvrir le mini-lecteur flottant au démarrage
                </div>
              </div>
              <input
                checked={props.state.appOptions.autoStartMiniPlayer}
                onChange={(e) => {
                  window.auraApp
                    .updateOptions({
                      autoStartMiniPlayer: e.currentTarget.checked,
                    })
                    .catch(() => {});
                }}
                type="checkbox"
              />
            </label>

            <label class="toggle-row">
              <div>
                <div style={{ 'font-size': '13px', 'font-weight': '600' }}>
                  Reprendre le dernier titre au lancement
                </div>
              </div>
              <input
                checked={props.state.appOptions.resumeOnStart}
                onChange={(e) => {
                  window.auraApp
                    .updateOptions({ resumeOnStart: e.currentTarget.checked })
                    .catch(() => {});
                }}
                type="checkbox"
              />
            </label>

            <label class="toggle-row">
              <div>
                <div style={{ 'font-size': '13px', 'font-weight': '600' }}>
                  Bass Boost Audio
                </div>
              </div>
              <input
                checked={props.state.bassBoostEnabled}
                onChange={() => {
                  window.auraApp.toggleBassBooster().catch(() => {});
                }}
                type="checkbox"
              />
            </label>

            <div class="toggle-row">
              <div>
                <div style={{ 'font-size': '13px', 'font-weight': '600' }}>
                  Dossier des téléchargements MP3
                </div>
                <div
                  style={{
                    'font-size': '11.5px',
                    'color': 'var(--aura-muted)',
                  }}
                >
                  {props.state.downloadsDir}
                </div>
              </div>
              <button
                class="btn-secondary"
                onClick={() => {
                  window.auraApp.pickDownloadFolder().catch(() => {});
                }}
                type="button"
              >
                Modifier
              </button>
            </div>
          </Show>

          <Show when={tab() === 'plugins'}>
            <For each={props.plugins}>
              {(plugin) => (
                <label class="toggle-row">
                  <div style={{ 'min-width': '0', 'flex': '1' }}>
                    <div style={{ 'font-size': '13px', 'font-weight': '600' }}>
                      {plugin.name}
                    </div>
                    <div
                      style={{
                        'font-size': '11.5px',
                        'color': 'var(--aura-muted)',
                      }}
                    >
                      {plugin.description}
                    </div>
                  </div>
                  <input
                    checked={plugin.enabled}
                    onChange={(e) => {
                      const next = e.currentTarget.checked;
                      window.auraApp
                        .setPluginEnabled(plugin.id, next)
                        .then(() => {
                          props.onRefreshPlugins();
                          if (plugin.restartNeeded) {
                            props.onToast(
                              'Redémarrez Soundstream pour appliquer ce plugin.',
                            );
                          }
                        })
                        .catch(() => {});
                    }}
                    type="checkbox"
                  />
                </label>
              )}
            </For>
          </Show>

          <Show when={tab() === 'share'}>
            <div class="field-group">
              <label class="field-label">
                URL GitHub Pages pour les liens de partage
              </label>
              <input
                class="aura-input"
                onInput={(e) => setPagesUrl(e.currentTarget.value)}
                placeholder="https://moncompte.github.io/Soundstream/"
                type="url"
                value={pagesUrl()}
              />
            </div>

            <div class="field-group">
              <label class="field-label">Dépôt GitHub (utilisateur/repo)</label>
              <input
                class="aura-input"
                onInput={(e) => setRepo(e.currentTarget.value)}
                placeholder="moncompte/Soundstream"
                type="text"
                value={repo()}
              />
            </div>

            <div style={{ 'font-size': '12px', 'color': 'var(--aura-muted)' }}>
              Les liens générés pointent vers votre dossier <code>/docs</code>{' '}
              sur GitHub Pages, ouvrent automatiquement{' '}
              <code>soundstream://</code> si l'app est installée et proposent la
              dernière Release GitHub sinon.
            </div>

            <button
              class="btn-accent"
              onClick={() => {
                handleSaveShare().catch(() => {});
              }}
              style={{ 'align-self': 'flex-start' }}
              type="button"
            >
              Enregistrer
            </button>
          </Show>
        </div>

        <div class="modal-footer">
          <button
            class="btn-secondary"
            onClick={() => window.auraApp.openAbout()}
            type="button"
          >
            À propos de Soundstream
          </button>
          <button
            class="btn-accent"
            onClick={() => props.onClose()}
            type="button"
          >
            Terminer
          </button>
        </div>
      </div>
    </div>
  );
};
