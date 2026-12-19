import { createSignal, For, type JSX, Show } from 'solid-js';

import { AVATAR_PRESETS, ProfileAvatarImg } from './AvatarPresets';

import type { AuraProfileSummary } from './types';

export const ProfileLauncher = (props: {
  profiles: AuraProfileSummary[];
  activeProfileId: string;
  canClose: boolean;
  onSelectProfile: (id: string) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}): JSX.Element => {
  const [manageMode, setManageMode] = createSignal(false);
  const [createMode, setCreateMode] = createSignal<'quick' | 'account' | null>(
    null,
  );
  const [editingProfile, setEditingProfile] =
    createSignal<AuraProfileSummary | null>(null);

  // Shared modal fields for add/create/edit
  const [formName, setFormName] = createSignal('');
  const [formSubtitle, setFormSubtitle] = createSignal('Profil Soundstream');
  const [formAvatarUrl, setFormAvatarUrl] = createSignal<string | null>(null);
  const [formPresetId, setFormPresetId] = createSignal<string>('slate');
  const [formBassBoost, setFormBassBoost] = createSignal(false);
  const [formLinkYtm, setFormLinkYtm] = createSignal(false);
  const [busy, setBusy] = createSignal(false);

  const openCreateModal = (mode: 'quick' | 'account') => {
    setFormName('');
    setFormSubtitle(
      mode === 'account' ? 'Compte Soundstream' : 'Profil secondaire',
    );
    setFormAvatarUrl(null);
    setFormPresetId('sand');
    setFormBassBoost(false);
    setFormLinkYtm(false);
    setEditingProfile(null);
    setCreateMode(mode);
  };

  const openEditModal = (p: AuraProfileSummary) => {
    setFormName(p.displayName);
    setFormSubtitle(p.subtitle || 'Profil local');
    setFormAvatarUrl(p.avatarDataUrl ?? null);
    setFormPresetId(p.avatarPresetId ?? 'obsidian');
    setCreateMode(null);
    setEditingProfile(p);
  };

  const pickPhoto = async () => {
    const dataUrl = await window.auraApp.pickAvatarDataUrl();
    if (dataUrl) {
      setFormAvatarUrl(dataUrl);
    }
  };

  const submitCreateOrEdit = async (e: Event) => {
    e.preventDefault();
    const cleanName = formName().trim();
    if (!cleanName || busy()) return;
    setBusy(true);

    try {
      const targetEdit = editingProfile();
      if (targetEdit) {
        await window.auraApp.updateProfileById(targetEdit.id, {
          avatarDataUrl: formAvatarUrl(),
          avatarPresetId: formPresetId(),
          displayName: cleanName,
          subtitle: formSubtitle(),
        });
        props.onToast(`Profil « ${cleanName} » mis à jour.`);
        setEditingProfile(null);
        return;
      }

      const created = await window.auraApp.createProfile({
        avatarDataUrl: formAvatarUrl(),
        avatarPresetId: formPresetId(),
        bassBoostEnabled: formBassBoost(),
        displayName: cleanName,
        subtitle: formSubtitle(),
      });
      setCreateMode(null);
      props.onSelectProfile(created.id);
      if (formLinkYtm()) {
        setTimeout(() => {
          window.auraApp.ytmLogin();
        }, 450);
      }
      props.onToast(`Bienvenue sur Soundstream, ${created.displayName} !`);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (p: AuraProfileSummary) => {
    if (props.profiles.length <= 1) {
      props.onToast('Impossible de supprimer le dernier profil.');
      return;
    }
    const ok = await window.auraApp.deleteProfile(p.id);
    if (ok) {
      props.onToast(`Profil « ${p.displayName} » supprimé.`);
    }
  };

  return (
    <div class="launcher-overlay">
      <div class="launcher-topbar">
        <div class="launcher-brand">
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

        <Show when={props.canClose}>
          <button
            class="btn-secondary"
            onClick={() => props.onClose()}
            style={{ '-webkit-app-region': 'no-drag' }}
            type="button"
          >
            Retour au lecteur
          </button>
        </Show>
      </div>

      <div class="launcher-center">
        <h1 class="launcher-title">Qui écoute Soundstream ?</h1>
        <p class="launcher-subtitle">
          Sélectionnez votre profil ou créez un compte pour personnaliser votre
          musique.
        </p>

        <div class="launcher-grid">
          <For each={props.profiles}>
            {(prof) => (
              <div
                class="launcher-card"
                data-active={prof.id === props.activeProfileId}
                onClick={() => {
                  if (manageMode()) {
                    openEditModal(prof);
                  } else {
                    props.onSelectProfile(prof.id);
                  }
                }}
              >
                <div class="launcher-avatar-wrap">
                  <ProfileAvatarImg
                    avatarDataUrl={prof.avatarDataUrl}
                    avatarPresetId={prof.avatarPresetId}
                    class="launcher-avatar-box"
                    name={prof.displayName}
                  />
                  <Show when={manageMode()}>
                    <div class="launcher-manage-mask">
                      <span class="launcher-edit-badge">Modifier</span>
                    </div>
                  </Show>
                  <Show when={manageMode() && props.profiles.length > 1}>
                    <button
                      aria-label="Supprimer le profil"
                      class="launcher-delete-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(prof).catch(() => {});
                      }}
                      title="Supprimer ce profil"
                      type="button"
                    >
                      ✕
                    </button>
                  </Show>
                </div>
                <div class="launcher-card-name">{prof.displayName}</div>
                <div class="launcher-card-meta">
                  {prof.ytmConnected ? 'YouTube Music lié' : prof.subtitle}
                </div>
              </div>
            )}
          </For>

          <button
            class="launcher-card launcher-add-card"
            onClick={() => openCreateModal('quick')}
            type="button"
          >
            <div class="launcher-dashed-box">
              <svg
                fill="none"
                height="28"
                stroke="currentColor"
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                viewBox="0 0 24 24"
                width="28"
              >
                <line x1="12" x2="12" y1="5" y2="19" />
                <line x1="5" x2="19" y1="12" y2="12" />
              </svg>
            </div>
            <div class="launcher-card-name">Ajouter un profil</div>
          </button>

          <div
            class="launcher-card launcher-signup-card"
            onClick={() => openCreateModal('account')}
          >
            <div class="launcher-signup-icon">
              <svg
                fill="none"
                height="26"
                stroke="currentColor"
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="1.8"
                viewBox="0 0 24 24"
                width="26"
              >
                <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="8.5" cy="7" r="4" />
                <line x1="20" x2="20" y1="8" y2="14" />
                <line x1="23" x2="17" y1="11" y2="11" />
              </svg>
            </div>
            <div class="launcher-card-name">Créer un compte</div>
            <p class="launcher-signup-text">
              Nouveau sur Soundstream ? Créez votre espace d'écoute isolé.
            </p>
            <button class="launcher-signup-btn" type="button">
              S'inscrire
            </button>
          </div>
        </div>

        <button
          class="btn-secondary"
          onClick={() => setManageMode(!manageMode())}
          style={{ 'margin-top': '28px', 'padding': '9px 20px' }}
          type="button"
        >
          {manageMode() ? 'Terminé' : 'Gérer les profils'}
        </button>
      </div>

      {/* Add / Create Account / Edit Profile Modal */}
      <Show when={createMode() !== null || editingProfile() !== null}>
        <div
          class="modal-backdrop"
          onClick={() => {
            setCreateMode(null);
            setEditingProfile(null);
          }}
        >
          <form
            class="modal-card"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              submitCreateOrEdit(e).catch(() => {});
            }}
          >
            <div class="modal-header">
              <h2>
                {editingProfile()
                  ? 'Modifier le profil'
                  : createMode() === 'account'
                    ? 'Créer un compte Soundstream'
                    : 'Ajouter un profil'}
              </h2>
              <button
                class="ctrl-btn"
                onClick={() => {
                  setCreateMode(null);
                  setEditingProfile(null);
                }}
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
                    avatarDataUrl={formAvatarUrl()}
                    avatarPresetId={formPresetId()}
                    class="launcher-modal-avatar"
                    name={formName() || 'A'}
                  />
                  <div>
                    <div
                      style={{ 'font-size': '13.5px', 'font-weight': '600' }}
                    >
                      Avatar du profil
                    </div>
                    <div
                      style={{
                        'color': 'var(--aura-muted)',
                        'font-size': '12px',
                      }}
                    >
                      Image personnalisée ou couleur prédéfinie
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    class="btn-secondary"
                    onClick={() => {
                      pickPhoto().catch(() => {});
                    }}
                    type="button"
                  >
                    Choisir une photo
                  </button>
                  <Show when={formAvatarUrl()}>
                    <button
                      class="btn-secondary"
                      onClick={() => setFormAvatarUrl(null)}
                      type="button"
                    >
                      Retirer
                    </button>
                  </Show>
                </div>
              </div>

              <div class="field-group">
                <label class="field-label">Avatar prédéfini</label>
                <div class="preset-avatars-row">
                  <For each={AVATAR_PRESETS}>
                    {(preset) => (
                      <button
                        class="preset-avatar-chip"
                        data-active={
                          !formAvatarUrl() && formPresetId() === preset.id
                        }
                        onClick={() => {
                          setFormAvatarUrl(null);
                          setFormPresetId(preset.id);
                        }}
                        style={{
                          'background-color': preset.bg,
                          'color': preset.fg,
                        }}
                        title={preset.label}
                        type="button"
                      >
                        {(formName() || 'A').slice(0, 1).toUpperCase()}
                      </button>
                    )}
                  </For>
                </div>
              </div>

              <div class="field-group">
                <label class="field-label">Prénom ou pseudo</label>
                <input
                  autofocus
                  class="aura-input"
                  maxlength="32"
                  onInput={(e) => setFormName(e.currentTarget.value)}
                  placeholder="Ex. Sarah, Studio, Salon..."
                  required
                  type="text"
                  value={formName()}
                />
              </div>

              <div class="field-group">
                <label class="field-label">Sous-titre (optionnel)</label>
                <input
                  class="aura-input"
                  maxlength="48"
                  onInput={(e) => setFormSubtitle(e.currentTarget.value)}
                  placeholder="Ex. Profil principal, Mix nuit..."
                  type="text"
                  value={formSubtitle()}
                />
              </div>

              <Show when={!editingProfile()}>
                <label class="toggle-row">
                  <div>
                    <div style={{ 'font-size': '13px', 'font-weight': '600' }}>
                      Activer Bass Boost par défaut
                    </div>
                  </div>
                  <input
                    checked={formBassBoost()}
                    onChange={(e) => setFormBassBoost(e.currentTarget.checked)}
                    type="checkbox"
                  />
                </label>

                <Show when={createMode() === 'account'}>
                  <label class="toggle-row">
                    <div>
                      <div
                        style={{ 'font-size': '13px', 'font-weight': '600' }}
                      >
                        Lier un compte YouTube Music après création
                      </div>
                      <div
                        style={{
                          'color': 'var(--aura-muted)',
                          'font-size': '11.5px',
                        }}
                      >
                        Synchronise vos playlists et historique YTM dans ce
                        profil uniquement.
                      </div>
                    </div>
                    <input
                      checked={formLinkYtm()}
                      onChange={(e) => setFormLinkYtm(e.currentTarget.checked)}
                      type="checkbox"
                    />
                  </label>
                </Show>
              </Show>
            </div>

            <div class="modal-footer">
              <button
                class="btn-secondary"
                onClick={() => {
                  setCreateMode(null);
                  setEditingProfile(null);
                }}
                type="button"
              >
                Annuler
              </button>
              <button class="btn-accent" disabled={busy()} type="submit">
                {editingProfile() ? 'Enregistrer' : 'Valider et ouvrir'}
              </button>
            </div>
          </form>
        </div>
      </Show>
    </div>
  );
};
