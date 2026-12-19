import { type JSX, Show } from 'solid-js';

export interface AvatarPreset {
  id: string;
  label: string;
  bg: string;
  fg: string;
}

export const AVATAR_PRESETS: AvatarPreset[] = [
  { id: 'obsidian', label: 'Carbone', bg: '#262630', fg: '#F5F5F7' },
  { id: 'slate', label: 'Ardoise', bg: '#2D3748', fg: '#E2E8F0' },
  { id: 'sand', label: 'Sable', bg: '#4A3F35', fg: '#F5EFE6' },
  { id: 'forest', label: 'Sapin', bg: '#22382F', fg: '#D1FAE5' },
  { id: 'crimson', label: 'Bordeaux', bg: '#4A232B', fg: '#FFE4E6' },
  { id: 'ochre', label: 'Ambre', bg: '#4A3720', fg: '#FEF3C7' },
];

export function getPresetById(id?: string | null): AvatarPreset {
  return AVATAR_PRESETS.find((p) => p.id === id) ?? AVATAR_PRESETS[0];
}

export const ProfileAvatarImg = (props: {
  name: string;
  avatarDataUrl: string | null | undefined;
  avatarPresetId?: string | null;
  class?: string;
}): JSX.Element => {
  const preset = () => getPresetById(props.avatarPresetId);
  const initial = () => (props.name || 'A').trim().slice(0, 1).toUpperCase();

  return (
    <div
      class={props.class}
      style={
        props.avatarDataUrl
          ? undefined
          : {
              'background-color': preset().bg,
              'color': preset().fg,
            }
      }
    >
      <Show fallback={<span>{initial()}</span>} when={props.avatarDataUrl}>
        {(src) => <img alt={props.name} src={src()} />}
      </Show>
    </div>
  );
};
