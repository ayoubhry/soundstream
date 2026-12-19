import fs from 'node:fs';
import path from 'node:path';

import { app } from 'electron';

import * as config from '@/config';

import type {
  AuraActivityConfig,
  AuraLocalPlaylist,
  AuraTrackPlayStat,
  AuraTrackRef,
} from '@/config/defaults';

export interface AuraDownloadItem {
  name: string;
  format: string;
  filePath: string;
  modifiedAt: number;
}

const AUDIO_EXTENSIONS = new Set([
  '.mp3',
  '.m4a',
  '.flac',
  '.opus',
  '.ogg',
  '.wav',
  '.webm',
]);

const MAX_HISTORY = 24;
const MAX_PLAY_STATS = 120;

export function getDownloadsFolder(): string {
  const dlCfg = config.get('plugins.downloader') as
    | { downloadFolder?: string }
    | undefined;
  return dlCfg?.downloadFolder || app.getPath('downloads');
}

export function scanDownloadedAudio(): AuraDownloadItem[] {
  const folder = getDownloadsFolder();
  try {
    if (!fs.existsSync(folder)) return [];
    const entries = fs.readdirSync(folder, { withFileTypes: true });
    const items: AuraDownloadItem[] = [];

    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!AUDIO_EXTENSIONS.has(ext)) continue;

      const fullPath = path.join(folder, entry.name);
      try {
        const stat = fs.statSync(fullPath);
        items.push({
          name: path.basename(entry.name, path.extname(entry.name)),
          format: ext.replace('.', '').toUpperCase(),
          filePath: fullPath,
          modifiedAt: stat.mtimeMs,
        });
      } catch {
        // Ignore unreadable entries
      }
    }

    items.sort((a, b) => b.modifiedAt - a.modifiedAt);
    return items.slice(0, 20);
  } catch {
    return [];
  }
}

export function getActivityConfig(): AuraActivityConfig {
  const saved = config.get('auraActivity') as
    | Partial<AuraActivityConfig>
    | undefined;
  return {
    recentHistory: Array.isArray(saved?.recentHistory)
      ? saved.recentHistory
      : [],
    favorites: Array.isArray(saved?.favorites) ? saved.favorites : [],
    playStats:
      saved?.playStats && typeof saved.playStats === 'object'
        ? saved.playStats
        : {},
    localPlaylists: Array.isArray(saved?.localPlaylists)
      ? saved.localPlaylists
      : [],
    showRightPanel: saved?.showRightPanel ?? true,
  };
}

export function recordPlayedTrack(track: AuraTrackRef): AuraActivityConfig {
  const current = getActivityConfig();
  if (!track.id || !track.title) return current;

  const now = Date.now();
  const entry: AuraTrackRef = {
    ...track,
    playedAt: now,
  };

  const deduped = current.recentHistory.filter((item) => item.id !== track.id);

  // Increment per-track play count for "Titres en boucle"
  const nextStats: Record<string, AuraTrackPlayStat> = {
    ...(current.playStats ?? {}),
  };
  const existing = nextStats[track.id];
  nextStats[track.id] = {
    track: {
      ...existing?.track,
      ...entry,
      album: entry.album ?? existing?.track?.album ?? null,
      thumbnail: entry.thumbnail ?? existing?.track?.thumbnail ?? null,
    },
    count: (existing?.count ?? 0) + 1,
    lastPlayedAt: now,
  };

  const statEntries = Object.entries(nextStats);
  if (statEntries.length > MAX_PLAY_STATS) {
    statEntries.sort(
      (a, b) =>
        b[1].count - a[1].count || b[1].lastPlayedAt - a[1].lastPlayedAt,
    );
    const trimmed = Object.fromEntries(statEntries.slice(0, MAX_PLAY_STATS));
    Object.keys(nextStats).forEach((k) => {
      if (!(k in trimmed)) delete nextStats[k];
    });
  }

  const next: AuraActivityConfig = {
    ...current,
    recentHistory: [entry, ...deduped].slice(0, MAX_HISTORY),
    playStats: nextStats,
  };
  config.set('auraActivity', next);
  return next;
}

export function getRepeatTracks(limit = 20): AuraTrackPlayStat[] {
  const current = getActivityConfig();
  const stats = Object.values(current.playStats ?? {});
  if (stats.length > 0) {
    return stats
      .sort((a, b) => b.count - a.count || b.lastPlayedAt - a.lastPlayedAt)
      .slice(0, limit);
  }
  return current.recentHistory.slice(0, limit).map((track) => ({
    track,
    count: 1,
    lastPlayedAt: track.playedAt ?? Date.now(),
  }));
}

export function getTotalPlayCount(): number {
  const current = getActivityConfig();
  const stats = Object.values(current.playStats ?? {});
  if (stats.length === 0) return current.recentHistory.length;
  return stats.reduce((sum, item) => sum + item.count, 0);
}

export function getLocalPlaylists(): AuraLocalPlaylist[] {
  return getActivityConfig().localPlaylists ?? [];
}

export function createLocalPlaylist(
  title: string,
  initialTrack?: AuraTrackRef,
): AuraLocalPlaylist {
  const current = getActivityConfig();
  const cleanTitle = title.trim().slice(0, 64) || 'Nouvelle playlist';
  const id = `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const tracks = initialTrack?.id ? [initialTrack] : [];
  const pl: AuraLocalPlaylist = {
    id,
    title: cleanTitle,
    description: 'Playlist locale Soundstream',
    thumbnail: initialTrack?.thumbnail ?? null,
    tracks,
    createdAt: Date.now(),
  };
  const next: AuraActivityConfig = {
    ...current,
    localPlaylists: [pl, ...(current.localPlaylists ?? [])],
  };
  config.set('auraActivity', next);
  return pl;
}

export function addTrackToLocalPlaylist(
  playlistId: string,
  track: AuraTrackRef,
): boolean {
  if (!playlistId || !track?.id) return false;
  const current = getActivityConfig();
  const playlists = current.localPlaylists ?? [];
  const idx = playlists.findIndex((p) => p.id === playlistId);
  if (idx === -1) return false;

  const target = playlists[idx];
  const exists = target.tracks.some((t) => t.id === track.id);
  const updatedTracks = exists ? target.tracks : [track, ...target.tracks];
  const updatedPl: AuraLocalPlaylist = {
    ...target,
    thumbnail: target.thumbnail ?? track.thumbnail ?? null,
    tracks: updatedTracks,
  };
  const nextList = [...playlists];
  nextList[idx] = updatedPl;
  config.set('auraActivity', {
    ...current,
    localPlaylists: nextList,
  });
  return !exists;
}

export function deleteLocalPlaylist(playlistId: string): boolean {
  const current = getActivityConfig();
  const playlists = current.localPlaylists ?? [];
  const filtered = playlists.filter((p) => p.id !== playlistId);
  if (filtered.length === playlists.length) return false;
  config.set('auraActivity', {
    ...current,
    localPlaylists: filtered,
  });
  return true;
}

export function clearHistory(): AuraActivityConfig {
  const current = getActivityConfig();
  const next: AuraActivityConfig = {
    ...current,
    recentHistory: [],
  };
  config.set('auraActivity', next);
  return next;
}

export function toggleFavoriteTrack(track: AuraTrackRef): {
  activity: AuraActivityConfig;
  isFavorite: boolean;
} {
  const current = getActivityConfig();
  const exists = current.favorites.some((item) => item.id === track.id);
  const favorites = exists
    ? current.favorites.filter((item) => item.id !== track.id)
    : [{ ...track, playedAt: Date.now() }, ...current.favorites].slice(0, 100);
  const next: AuraActivityConfig = {
    ...current,
    favorites,
  };
  config.set('auraActivity', next);
  return { activity: next, isFavorite: !exists };
}

export function setRightPanelVisible(visible: boolean): AuraActivityConfig {
  const current = getActivityConfig();
  const next: AuraActivityConfig = {
    ...current,
    showRightPanel: visible,
  };
  config.set('auraActivity', next);
  return next;
}
