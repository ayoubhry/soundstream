import { session, net } from 'electron';
import { Innertube, Platform, type Types } from 'youtubei.js';

import * as config from '@/config';

import type { AuraTrackRef } from '@/config/defaults';

// Ensure youtubei.js n/sig transform evaluator works in Electron main process
Platform.shim.eval = (
  data: Types.BuildScriptResult,
  env: Record<string, Types.VMPrimative>,
) => {
  const properties = [];
  if (env.n) {
    properties.push(`n: exportedVars.nFunction("${env.n}")`);
  }
  if (env.sig) {
    properties.push(`sig: exportedVars.sigFunction("${env.sig}")`);
  }
  const code = `${data.output}\nreturn { ${properties.join(', ')} }`;
  // oxlint-disable-next-line typescript/no-unsafe-return,typescript/no-implied-eval,typescript/no-unsafe-call
  return new Function(code)();
};

export interface AuraChipItem {
  label: string;
  browseId: string;
  params: string;
  selected: boolean;
}

export interface AuraCatalogItem {
  kind: 'song' | 'video' | 'album' | 'playlist' | 'artist';
  id: string;
  browseId?: string;
  playlistId?: string;
  title: string;
  subtitle: string;
  thumbnail: string | null;
  durationSeconds?: number;
}

export interface AuraCatalogShelf {
  title: string;
  items: AuraCatalogItem[];
}

export interface AuraHomeFeedData {
  chips: AuraChipItem[];
  shelves: AuraCatalogShelf[];
}

export interface AuraSearchData {
  topResult: AuraCatalogItem | null;
  songs: AuraCatalogItem[];
  albums: AuraCatalogItem[];
  playlists: AuraCatalogItem[];
  artists: AuraCatalogItem[];
}

export interface AuraCollectionDetail {
  id: string;
  kind: 'playlist' | 'album' | 'artist';
  title: string;
  subtitle: string;
  thumbnail: string | null;
  tracks: AuraTrackRef[];
}

export interface AuraLyricLine {
  timeMs: number;
  text: string;
}

export interface AuraLyricsData {
  synced: AuraLyricLine[];
  plain: string | null;
  source: string;
}

export interface AuraTrackMetadata {
  videoId: string;
  likeCount: number | null;
  likeCountLabel: string;
  commentCountLabel: string;
  viewCountLabel: string;
  isExplicit: boolean;
  hasVideoStream: boolean;
  albumId: string | null;
  albumName: string | null;
  artistId: string | null;
  radioPlaylistId: string;
}

export interface AuraCommentItem {
  id: string;
  author: string;
  avatarUrl: string | null;
  publishedTime: string;
  text: string;
  likeCount: string;
  replyCount: number;
}

export interface AuraTrackCommentsResult {
  countLabel: string;
  comments: AuraCommentItem[];
}

let cachedInnertube: Innertube | null = null;
let cachedCookieHash = '';

function upgradeThumbnail(url?: string | null): string | null {
  if (!url) return null;
  return url
    .replace(/=w\d+-h\d+/i, '=w544-h544')
    .replace(/^http:\/\//i, 'https://');
}

type RawThumbnailEntry = { url?: string; width?: number; height?: number };

function pickLargestThumbUrl(list?: RawThumbnailEntry[] | null): string | null {
  if (!Array.isArray(list) || list.length === 0) return null;
  const sorted = [...list]
    .filter((entry) => typeof entry?.url === 'string' && entry.url.length > 0)
    .sort((a, b) => (b.width ?? 0) - (a.width ?? 0));
  return sorted[0]?.url ?? null;
}

function extractThumbnailUrl(raw: unknown): string | null {
  if (!raw || typeof raw !== 'object') return null;
  const node = raw as {
    src?: string;
    thumbnail?:
      | RawThumbnailEntry[]
      | {
          contents?: RawThumbnailEntry[];
          thumbnails?: RawThumbnailEntry[];
        };
    thumbnails?: RawThumbnailEntry[];
    thumbnail_renderer?: {
      musicThumbnailRenderer?: {
        thumbnail?: { thumbnails?: RawThumbnailEntry[] };
      };
    };
  };

  if (Array.isArray(node.thumbnail)) {
    const u = pickLargestThumbUrl(node.thumbnail);
    if (u) return upgradeThumbnail(u);
  } else if (node.thumbnail && typeof node.thumbnail === 'object') {
    const u =
      pickLargestThumbUrl(node.thumbnail.contents) ??
      pickLargestThumbUrl(node.thumbnail.thumbnails);
    if (u) return upgradeThumbnail(u);
  }

  const fallback =
    pickLargestThumbUrl(node.thumbnails) ??
    pickLargestThumbUrl(
      node.thumbnail_renderer?.musicThumbnailRenderer?.thumbnail?.thumbnails,
    ) ??
    node.src ??
    null;

  return upgradeThumbnail(fallback);
}

function textOf(node: unknown): string {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (typeof node === 'object' && node !== null) {
    const rec = node as { text?: string; toString?: () => string };
    if (typeof rec.text === 'string') return rec.text;
    if (typeof rec.toString === 'function') {
      const s = rec.toString();
      if (s && s !== '[object Object]') return s;
    }
  }
  return '';
}

function parseDurationText(text?: string): number | undefined {
  if (!text) return undefined;
  const match = text.match(/(\d+):(\d{2})(?::(\d{2}))?/);
  if (!match) return undefined;
  if (match[3]) {
    const hours = Number(match[1]) * 3600;
    const mins = Number(match[2]) * 60;
    return hours + mins + Number(match[3]);
  }
  const mins = Number(match[1]) * 60;
  return mins + Number(match[2]);
}

async function getSessionCookieHeader(): Promise<string> {
  try {
    const cookies = await session.defaultSession.cookies.get({
      url: 'https://music.youtube.com',
    });
    const hasAuth = cookies.some(
      (c) => c.name === '__Secure-3PSID' || c.name === 'SAPISID',
    );
    if (!hasAuth) return '';
    return cookies.map((c) => `${c.name}=${c.value}`).join('; ');
  } catch {
    return '';
  }
}

export function resetInnertubeClient() {
  cachedInnertube = null;
  cachedCookieHash = '';
}

async function getInnertube(): Promise<Innertube> {
  const cookieHeader = await getSessionCookieHeader();
  const lang = (config.get('options.language') ?? 'fr').slice(0, 2) || 'fr';
  const key = `${lang}:${cookieHeader.length}`;

  if (cachedInnertube && cachedCookieHash === key) {
    return cachedInnertube;
  }

  cachedInnertube = await Innertube.create({
    lang,
    location: lang === 'fr' ? 'FR' : 'US',
    generate_session_locally: true,
    ...(cookieHeader ? { cookie: cookieHeader } : {}),
  });
  cachedCookieHash = key;
  return cachedInnertube;
}

function normalizeTwoRowOrResponsiveItem(raw: unknown): AuraCatalogItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as {
    type?: string;
    item_type?: string;
    id?: string;
    title?: unknown;
    subtitle?: unknown;
    artists?: Array<{ name?: string }>;
    flex_columns?: Array<{ title?: unknown }>;
    fixed_columns?: Array<{ title?: unknown }>;
    thumbnail?: { contents?: Array<{ url?: string }> };
    thumbnails?: Array<{ url?: string }>;
    endpoint?: {
      payload?: {
        videoId?: string;
        browseId?: string;
        playlistId?: string;
        browseEndpointContextSupportedConfigs?: {
          browseEndpointContextMusicConfig?: { pageType?: string };
        };
      };
    };
  };

  if (item.type === 'Message') return null;

  const title =
    textOf(item.title) || textOf(item.flex_columns?.[0]?.title) || '';
  if (!title) return null;

  const payload = item.endpoint?.payload;
  const browseId = payload?.browseId;
  const playlistId = payload?.playlistId;
  const videoId = payload?.videoId;
  const pageType =
    payload?.browseEndpointContextSupportedConfigs
      ?.browseEndpointContextMusicConfig?.pageType;

  let kind: AuraCatalogItem['kind'] = 'song';
  if (
    item.item_type === 'album' ||
    pageType === 'MUSIC_PAGE_TYPE_ALBUM' ||
    browseId?.startsWith('MPREb_')
  ) {
    kind = 'album';
  } else if (
    item.item_type === 'playlist' ||
    pageType === 'MUSIC_PAGE_TYPE_PLAYLIST' ||
    browseId?.startsWith('VL') ||
    playlistId
  ) {
    kind = 'playlist';
  } else if (
    item.item_type === 'artist' ||
    pageType === 'MUSIC_PAGE_TYPE_ARTIST' ||
    browseId?.startsWith('UC')
  ) {
    kind = 'artist';
  } else if (item.item_type === 'video') {
    kind = 'video';
  }

  const resolvedId =
    kind === 'album' || kind === 'artist'
      ? (browseId ?? item.id ?? '')
      : kind === 'playlist'
        ? (playlistId ?? browseId ?? item.id ?? '')
        : (item.id ?? videoId ?? '');

  if (!resolvedId) return null;

  const artistNames =
    item.artists
      ?.map((a) => a.name)
      .filter(Boolean)
      .join(', ') ?? '';
  const subCol = textOf(item.flex_columns?.[1]?.title);
  const subtitle = textOf(item.subtitle) || subCol || artistNames || '';

  const fixedDuration = textOf(item.fixed_columns?.[0]?.title);
  const durationSeconds = parseDurationText(fixedDuration || subtitle);

  const thumbnail = extractThumbnailUrl(item);

  return {
    kind,
    id: resolvedId,
    browseId,
    playlistId,
    title,
    subtitle,
    thumbnail,
    durationSeconds,
  };
}

function parseShelvesFromList(sections: unknown): AuraCatalogShelf[] {
  if (!Array.isArray(sections)) return [];
  const shelves: AuraCatalogShelf[] = [];

  for (const sec of sections) {
    if (!sec || typeof sec !== 'object') continue;
    const section = sec as {
      header?: { title?: unknown };
      title?: unknown;
      contents?: unknown[];
    };
    const title = textOf(section.header?.title) || textOf(section.title);
    const items = (section.contents ?? [])
      .map(normalizeTwoRowOrResponsiveItem)
      .filter((x): x is AuraCatalogItem => x !== null);

    if (items.length > 0 && title) {
      shelves.push({ title, items });
    }
  }

  return shelves;
}

export async function getHomeFeed(params?: string): Promise<AuraHomeFeedData> {
  const yt = await getInnertube();
  let home;
  if (params) {
    const raw = await yt.actions.execute('/browse', {
      browseId: 'FEmusic_home',
      params,
      parse: true,
    });
    const parsedPage = raw as unknown as {
      header?: { chips?: unknown[] };
      contents?: { tabs?: Array<{ content?: { contents?: unknown[] } }> };
      sections?: unknown[];
    };
    const shelves = parseShelvesFromList(
      parsedPage.sections ??
        parsedPage.contents?.tabs?.[0]?.content?.contents ??
        [],
    );
    const rawChips = (parsedPage.header?.chips ?? []) as Array<{
      text?: unknown;
      is_selected?: boolean;
      endpoint?: { payload?: { browseId?: string; params?: string } };
    }>;
    const chips: AuraChipItem[] = rawChips
      .map((chip) => ({
        label: textOf(chip.text),
        browseId: chip.endpoint?.payload?.browseId ?? 'FEmusic_home',
        params: chip.endpoint?.payload?.params ?? '',
        selected: Boolean(chip.is_selected),
      }))
      .filter((c) => Boolean(c.label));
    return { chips, shelves };
  }

  home = await yt.music.getHomeFeed();
  const chips: AuraChipItem[] = (
    (
      home.header as unknown as {
        chips?: Array<{
          text?: unknown;
          is_selected?: boolean;
          endpoint?: { payload?: { browseId?: string; params?: string } };
        }>;
      }
    )?.chips ?? []
  )
    .map((chip) => ({
      label: textOf(chip.text),
      browseId: chip.endpoint?.payload?.browseId ?? 'FEmusic_home',
      params: chip.endpoint?.payload?.params ?? '',
      selected: Boolean(chip.is_selected),
    }))
    .filter((c) => Boolean(c.label));

  const shelves = parseShelvesFromList(home.sections);
  return { chips, shelves };
}

export async function getExploreFeed(): Promise<AuraCatalogShelf[]> {
  const yt = await getInnertube();
  const explore = await yt.music.getExplore();
  return parseShelvesFromList(explore.sections);
}

export async function searchCatalog(query: string): Promise<AuraSearchData> {
  const trimmed = query.trim();
  if (!trimmed) {
    return {
      topResult: null,
      songs: [],
      albums: [],
      playlists: [],
      artists: [],
    };
  }

  const yt = await getInnertube();
  const res = await yt.music.search(trimmed);

  let topResult: AuraCatalogItem | null = null;
  const songs: AuraCatalogItem[] = [];
  const albums: AuraCatalogItem[] = [];
  const playlists: AuraCatalogItem[] = [];
  const artists: AuraCatalogItem[] = [];

  for (const sec of res.contents ?? []) {
    const section = sec as { type?: string; contents?: unknown[] };
    if (section.type === 'MusicCardShelf' && !topResult) {
      const cardItem = normalizeTwoRowOrResponsiveItem(section);
      if (cardItem) topResult = cardItem;
    }

    for (const raw of section.contents ?? []) {
      const item = normalizeTwoRowOrResponsiveItem(raw);
      if (!item) continue;

      if (!topResult) topResult = item;

      switch (item.kind) {
        case 'album':
          if (!albums.some((x) => x.id === item.id)) albums.push(item);
          break;
        case 'playlist':
          if (!playlists.some((x) => x.id === item.id)) playlists.push(item);
          break;
        case 'artist':
          if (!artists.some((x) => x.id === item.id)) artists.push(item);
          break;
        default:
          if (!songs.some((x) => x.id === item.id)) songs.push(item);
          break;
      }
    }
  }

  return {
    topResult,
    songs: songs.slice(0, 20),
    albums: albums.slice(0, 12),
    playlists: playlists.slice(0, 12),
    artists: artists.slice(0, 12),
  };
}

export async function findPlayableTrack(
  title: string,
  artist: string,
): Promise<AuraTrackRef | null> {
  const yt = await getInnertube();
  const search = await yt.music.search(`${title} ${artist}`.trim());
  for (const sec of search.contents ?? []) {
    const section = sec as { contents?: unknown[] };
    for (const raw of section.contents ?? []) {
      const item = normalizeTwoRowOrResponsiveItem(raw);
      if (item && (item.kind === 'song' || item.kind === 'video') && item.id) {
        return {
          id: item.id,
          title: item.title || title,
          artist: artist || item.subtitle,
          thumbnail: item.thumbnail,
          durationSeconds: item.durationSeconds,
          source: 'ytm',
        };
      }
    }
  }
  return null;
}

export async function getCollectionDetail(
  rawId: string,
  kindHint?: 'playlist' | 'album' | 'artist',
): Promise<AuraCollectionDetail | null> {
  const yt = await getInnertube();

  const resolvedKind =
    kindHint ??
    (rawId.startsWith('MPREb_')
      ? 'album'
      : rawId.startsWith('UC')
        ? 'artist'
        : 'playlist');

  if (resolvedKind === 'album') {
    const album = await yt.music.getAlbum(rawId);
    const header = album.header as unknown as {
      title?: unknown;
      subtitle?: unknown;
      thumbnails?: Array<{ url?: string }>;
      thumbnail?: { contents?: Array<{ url?: string }> };
    };
    const albumThumb = extractThumbnailUrl(header);
    const albumTitle = textOf(header?.title) || 'Album';
    const tracks: AuraTrackRef[] = (album.contents ?? [])
      .map((t): AuraTrackRef | null => {
        const norm = normalizeTwoRowOrResponsiveItem(t);
        if (!norm) return null;
        return {
          id: norm.id,
          title: norm.title,
          artist: norm.subtitle || textOf(header?.subtitle),
          album: albumTitle,
          thumbnail: norm.thumbnail ?? albumThumb,
          durationSeconds: norm.durationSeconds,
          source: 'ytm',
        };
      })
      .filter((x): x is AuraTrackRef => x !== null);

    return {
      id: rawId,
      kind: 'album',
      title: albumTitle,
      subtitle: textOf(header?.subtitle),
      thumbnail: albumThumb,
      tracks,
    };
  }

  if (resolvedKind === 'artist') {
    const artist = await yt.music.getArtist(rawId);
    const header = artist.header as unknown as {
      name?: unknown;
      title?: unknown;
      thumbnail?: { contents?: Array<{ url?: string }> };
      thumbnails?: Array<{ url?: string }>;
    };
    const tracks: AuraTrackRef[] = [];
    for (const sec of artist.sections ?? []) {
      const s = sec as { contents?: unknown[] };
      for (const raw of s.contents ?? []) {
        const norm = normalizeTwoRowOrResponsiveItem(raw);
        if (norm && (norm.kind === 'song' || norm.kind === 'video')) {
          tracks.push({
            id: norm.id,
            title: norm.title,
            artist:
              textOf(header?.name) || textOf(header?.title) || norm.subtitle,
            thumbnail: norm.thumbnail,
            durationSeconds: norm.durationSeconds,
            source: 'ytm',
          });
        }
      }
    }
    return {
      id: rawId,
      kind: 'artist',
      title: textOf(header?.name) || textOf(header?.title) || 'Artiste',
      subtitle: 'Artiste',
      thumbnail: extractThumbnailUrl(header),
      tracks: tracks.slice(0, 30),
    };
  }

  const cleanPlaylistId = rawId.startsWith('VL') ? rawId.slice(2) : rawId;
  const pl = await yt.music.getPlaylist(cleanPlaylistId);
  const header = pl.header as unknown as {
    title?: unknown;
    subtitle?: unknown;
    thumbnails?: Array<{ url?: string }>;
    thumbnail?: { contents?: Array<{ url?: string }> };
  };
  const plThumb = extractThumbnailUrl(header);
  const tracks: AuraTrackRef[] = (pl.items ?? [])
    .map((item): AuraTrackRef | null => {
      const norm = normalizeTwoRowOrResponsiveItem(item);
      if (!norm) return null;
      return {
        id: norm.id,
        title: norm.title,
        artist: norm.subtitle || 'YouTube Music',
        thumbnail: norm.thumbnail ?? plThumb,
        durationSeconds: norm.durationSeconds,
        source: 'ytm',
      };
    })
    .filter((x): x is AuraTrackRef => x !== null);

  return {
    id: cleanPlaylistId,
    kind: 'playlist',
    title: textOf(header?.title) || 'Playlist',
    subtitle: textOf(header?.subtitle),
    thumbnail: plThumb,
    tracks,
  };
}

export async function getYtmLibraryPlaylists(): Promise<
  Array<{
    id: string;
    title: string;
    subtitle: string;
    thumbnail: string | null;
  }>
> {
  try {
    const cookieHeader = await getSessionCookieHeader();
    if (!cookieHeader) return [];
    const yt = await getInnertube();
    const lib = await yt.music.getLibrary();
    const playlists: Array<{
      id: string;
      title: string;
      subtitle: string;
      thumbnail: string | null;
    }> = [];

    for (const sec of lib.contents ?? []) {
      const s = sec as unknown as { items?: unknown[]; contents?: unknown[] };
      for (const raw of s.items ?? s.contents ?? []) {
        const item = normalizeTwoRowOrResponsiveItem(raw);
        if (item && (item.kind === 'playlist' || item.kind === 'album')) {
          playlists.push({
            id: item.id,
            title: item.title,
            subtitle: item.subtitle,
            thumbnail: item.thumbnail,
          });
        }
      }
    }
    return playlists;
  } catch {
    return [];
  }
}

function parseLrc(lrc: string): AuraLyricLine[] {
  const lines: AuraLyricLine[] = [];
  for (const row of lrc.split('\n')) {
    const match = row.match(/\[(\d+):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)/);
    if (!match) continue;
    const min = Number(match[1]);
    const sec = Number(match[2]);
    const msPart = match[3] ? match[3].padEnd(3, '0') : '000';
    const minMs = min * 60_000;
    const secMs = sec * 1000;
    const timeMs = minMs + secMs + Number(msPart);
    const text = match[4]?.trim() || '♪';
    lines.push({ timeMs, text });
  }
  return lines;
}

export async function getTrackLyrics(
  videoId: string,
  title: string,
  artist: string,
): Promise<AuraLyricsData> {
  // 1. Try LRCLib first for crisp synced lyrics
  try {
    const cleanTitle = title.replace(/\([^)]*\)|\[[^\]]*\]/g, '').trim();
    const primaryArtist = artist.split(/[,•&]/)[0]?.trim() || '';
    const url = `https://lrclib.net/api/get?track_name=${encodeURIComponent(cleanTitle || title)}&artist_name=${encodeURIComponent(primaryArtist)}`;
    const resp = await net.fetch(url, {
      headers: { 'User-Agent': 'Soundstream/1.0.0' },
    });
    if (resp.ok) {
      const data = (await resp.json()) as {
        syncedLyrics?: string;
        plainLyrics?: string;
      };
      if (data.syncedLyrics) {
        return {
          synced: parseLrc(data.syncedLyrics),
          plain: data.plainLyrics ?? null,
          source: 'LRCLib',
        };
      }
      if (data.plainLyrics) {
        return {
          synced: [],
          plain: data.plainLyrics,
          source: 'LRCLib',
        };
      }
    }
  } catch {
    // Fallback to YTM lyrics
  }

  // 2. Fallback to YouTube Music built-in lyrics via Innertube
  if (videoId) {
    try {
      const yt = await getInnertube();
      const lyrics = await yt.music.getLyrics(videoId);
      const plain = textOf(lyrics?.description);
      if (plain) {
        return {
          synced: [],
          plain,
          source: 'Soundstream',
        };
      }
    } catch {
      // No lyrics found
    }
  }

  return { synced: [], plain: null, source: '' };
}

function formatCompactCount(num?: number | null): string {
  if (typeof num !== 'number' || !Number.isFinite(num) || num <= 0) return '';
  if (num >= 1_000_000) {
    return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '').replace('.', ',')} M`;
  }
  if (num >= 1_000) {
    if (num >= 100_000) return `${Math.round(num / 1000)} k`;
    return `${(num / 1000).toFixed(1).replace(/\.0$/, '').replace('.', ',')} k`;
  }
  return String(num);
}

export async function getTrackMetadata(
  videoId: string,
): Promise<AuraTrackMetadata> {
  const fallback: AuraTrackMetadata = {
    videoId,
    likeCount: null,
    likeCountLabel: '',
    commentCountLabel: '',
    viewCountLabel: '',
    isExplicit: false,
    hasVideoStream: false,
    albumId: null,
    albumName: null,
    artistId: null,
    radioPlaylistId: `RDAMVM${videoId}`,
  };
  if (!videoId) return fallback;

  try {
    const yt = await getInnertube();
    const [vRes, upRes, comRes] = await Promise.allSettled([
      yt.getBasicInfo(videoId),
      yt.music.getUpNext(videoId, false),
      yt.getComments(videoId),
    ]);

    let likeCount: number | null = null;
    let viewCount: number | null = null;
    let artistId: string | null = null;
    let hasVideoStream = false;

    if (vRes.status === 'fulfilled' && vRes.value) {
      const bi = vRes.value.basic_info;
      if (typeof bi?.like_count === 'number') likeCount = bi.like_count;
      if (typeof bi?.view_count === 'number') viewCount = bi.view_count;
      if (typeof bi?.channel_id === 'string') artistId = bi.channel_id;
      const fmts = vRes.value.streaming_data?.formats ?? [];
      const adaptive = vRes.value.streaming_data?.adaptive_formats ?? [];
      hasVideoStream = [...fmts, ...adaptive].some(
        (f) => typeof f.width === 'number' && f.width > 0,
      );
    }

    let albumId: string | null = null;
    let albumName: string | null = null;
    let isExplicit = false;
    let radioPlaylistId = `RDAMVM${videoId}`;

    if (upRes.status === 'fulfilled' && upRes.value) {
      const up = upRes.value as {
        playlist_id?: string;
        contents?: Array<{
          video_id?: string;
          album?: { id?: string; name?: string };
          artists?: Array<{ name?: string; channel_id?: string }>;
          badges?: Array<{ icon_type?: string }>;
        }>;
      };
      if (up.playlist_id) radioPlaylistId = up.playlist_id;
      const cur =
        up.contents?.find((c) => c.video_id === videoId) ?? up.contents?.[0];
      if (cur) {
        albumId = cur.album?.id ?? null;
        albumName = cur.album?.name ?? null;
        if (!artistId && cur.artists?.[0]?.channel_id) {
          artistId = cur.artists[0].channel_id;
        }
        isExplicit = Boolean(
          cur.badges?.some((b) =>
            String(b.icon_type || '')
              .toUpperCase()
              .includes('EXPLICIT'),
          ),
        );
      }
    }

    let commentCountLabel = '';
    if (comRes.status === 'fulfilled' && comRes.value) {
      const ch = comRes.value.header as unknown as {
        comments_count?: unknown;
        count?: unknown;
      };
      const raw = textOf(ch?.comments_count) || textOf(ch?.count);
      commentCountLabel = raw.replace(/\s*commentaires?/i, '').trim();
    }

    return {
      videoId,
      likeCount,
      likeCountLabel: formatCompactCount(likeCount),
      commentCountLabel,
      viewCountLabel: viewCount ? `${formatCompactCount(viewCount)} vues` : '',
      isExplicit,
      hasVideoStream,
      albumId,
      albumName,
      artistId,
      radioPlaylistId,
    };
  } catch {
    return fallback;
  }
}

export async function getTrackComments(
  videoId: string,
): Promise<AuraTrackCommentsResult> {
  if (!videoId) return { countLabel: '', comments: [] };
  try {
    const yt = await getInnertube();
    const res = await yt.getComments(videoId);
    const ch = res.header as unknown as {
      comments_count?: unknown;
      count?: unknown;
    };
    const countLabel = (textOf(ch?.comments_count) || textOf(ch?.count))
      .replace(/\s*commentaires?/i, '')
      .trim();

    const comments: AuraCommentItem[] = [];
    for (const thread of res.contents ?? []) {
      const c = (
        thread as unknown as {
          comment?: {
            comment_id?: string;
            content?: unknown;
            published_time?: unknown;
            like_count?: unknown;
            reply_count?: unknown;
            author?: {
              name?: string;
              thumbnails?: Array<{ url?: string }>;
            };
          };
        }
      )?.comment;
      if (!c) continue;
      const text = textOf(c.content).trim();
      if (!text) continue;
      const replyNum =
        typeof c.reply_count === 'number'
          ? c.reply_count
          : Number(textOf(c.reply_count)) || 0;
      comments.push({
        id: c.comment_id || `${comments.length}`,
        author: c.author?.name || 'Auditeur',
        avatarUrl: c.author?.thumbnails?.[0]?.url ?? null,
        publishedTime: textOf(c.published_time),
        text,
        likeCount: textOf(c.like_count),
        replyCount: replyNum,
      });
      if (comments.length >= 40) break;
    }

    return { countLabel, comments };
  } catch {
    return { countLabel: '', comments: [] };
  }
}

export async function getTrackRelated(
  videoId: string,
): Promise<AuraCatalogShelf[]> {
  if (!videoId) return [];
  try {
    const yt = await getInnertube();
    const rel = await yt.music.getRelated(videoId);
    const shelves: AuraCatalogShelf[] = [];
    const rawShelves = rel && 'contents' in rel ? rel.contents : [];
    for (const rawShelf of rawShelves ?? []) {
      const s = rawShelf as unknown as {
        header?: { title?: unknown };
        title?: unknown;
        contents?: unknown[];
        items?: unknown[];
      };
      const title = textOf(s.header?.title ?? s.title);
      const rawItems = s.contents ?? s.items ?? [];
      const items = rawItems
        .map(normalizeTwoRowOrResponsiveItem)
        .filter((x): x is AuraCatalogItem => x !== null);
      if (items.length > 0) {
        shelves.push({
          title: title || 'Similaires',
          items,
        });
      }
    }
    return shelves;
  } catch {
    return [];
  }
}
