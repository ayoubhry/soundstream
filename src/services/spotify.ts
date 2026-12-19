import crypto from 'node:crypto';
import http from 'node:http';

import { BrowserWindow, net } from 'electron';

import * as config from '@/config';

import type {
  AuraSpotifyConfig,
  AuraSpotifyPlaylist,
  AuraTrackRef,
} from '@/config/defaults';

export const SPOTIFY_REDIRECT_URI = 'http://127.0.0.1:43891/callback';
const SPOTIFY_CALLBACK_PORT = 43891;
const SPOTIFY_SCOPES = [
  'user-read-private',
  'playlist-read-private',
  'playlist-read-collaborative',
  'user-library-read',
].join(' ');

const DEFAULT_SPOTIFY: AuraSpotifyConfig = {
  clientId: '',
  accessToken: null,
  refreshToken: null,
  expiresAt: 0,
  userId: null,
  userName: null,
  userAvatar: null,
  playlists: [],
  lastSyncedAt: null,
};

function base64UrlEncode(buf: Buffer): string {
  return buf
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

export function getSpotifyState(): AuraSpotifyConfig {
  const saved = config.get('auraSpotify') as
    | Partial<AuraSpotifyConfig>
    | undefined;
  return {
    ...DEFAULT_SPOTIFY,
    ...(saved ?? {}),
    playlists: Array.isArray(saved?.playlists) ? saved.playlists : [],
  };
}

export function setSpotifyClientId(clientId: string): AuraSpotifyConfig {
  const current = getSpotifyState();
  const next: AuraSpotifyConfig = {
    ...current,
    clientId: clientId.trim(),
  };
  config.set('auraSpotify', next);
  return next;
}

export function disconnectSpotify(): AuraSpotifyConfig {
  const current = getSpotifyState();
  const next: AuraSpotifyConfig = {
    ...DEFAULT_SPOTIFY,
    clientId: current.clientId,
  };
  config.set('auraSpotify', next);
  return next;
}

async function exchangeToken(
  clientId: string,
  params: Record<string, string>,
): Promise<{
  access_token: string;
  refresh_token?: string;
  expires_in: number;
}> {
  const body = new URLSearchParams({
    client_id: clientId,
    ...params,
  });

  const resp = await net.fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Spotify token error (${resp.status}): ${errText}`);
  }

  return (await resp.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
  };
}

async function getValidAccessToken(): Promise<string | null> {
  const current = getSpotifyState();
  if (!current.accessToken || !current.clientId) return null;

  if (Date.now() < current.expiresAt - 60_000) {
    return current.accessToken;
  }

  if (!current.refreshToken) {
    return null;
  }

  try {
    const refreshed = await exchangeToken(current.clientId, {
      grant_type: 'refresh_token',
      refresh_token: current.refreshToken,
    });
    const next: AuraSpotifyConfig = {
      ...current,
      accessToken: refreshed.access_token,
      refreshToken: refreshed.refresh_token ?? current.refreshToken,
      expiresAt: Date.now() + (refreshed.expires_in * 1000),
    };
    config.set('auraSpotify', next);
    return next.accessToken;
  } catch {
    return null;
  }
}

async function spotifyApiGet<T>(endpoint: string): Promise<T> {
  const token = await getValidAccessToken();
  if (!token) {
    throw new Error('Spotify account not connected');
  }

  const url = endpoint.startsWith('https://')
    ? endpoint
    : `https://api.spotify.com/v1${endpoint}`;

  const resp = await net.fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!resp.ok) {
    throw new Error(`Spotify API error: ${resp.status}`);
  }

  return (await resp.json()) as T;
}

export async function syncSpotifyPlaylists(): Promise<AuraSpotifyConfig> {
  const current = getSpotifyState();
  const me = await spotifyApiGet<{
    id: string;
    display_name?: string;
    images?: Array<{ url: string }>;
  }>('/me');

  const playlists: AuraSpotifyPlaylist[] = [];
  let nextUrl: string | null = '/me/playlists?limit=50';

  while (nextUrl && playlists.length < 150) {
    const page: {
      items?: Array<{
        id: string;
        name: string;
        description?: string;
        images?: Array<{ url: string }>;
        owner?: { display_name?: string };
        tracks?: { total?: number };
      }>;
      next?: string | null;
    } = await spotifyApiGet(nextUrl);

    for (const pl of page.items ?? []) {
      if (!pl?.id || !pl.name) continue;
      playlists.push({
        id: pl.id,
        name: pl.name,
        description: pl.description ?? '',
        image: pl.images?.[0]?.url ?? null,
        owner: pl.owner?.display_name ?? 'Spotify',
        trackCount: pl.tracks?.total ?? 0,
      });
    }
    nextUrl = page.next ?? null;
  }

  const nextState: AuraSpotifyConfig = {
    ...current,
    userId: me.id,
    userName: me.display_name || me.id,
    userAvatar: me.images?.[0]?.url ?? null,
    playlists,
    lastSyncedAt: Date.now(),
  };
  config.set('auraSpotify', nextState);
  return nextState;
}

export async function getSpotifyPlaylistTracks(
  playlistId: string,
): Promise<AuraTrackRef[]> {
  const tracks: AuraTrackRef[] = [];
  let nextUrl: string | null =
    `/playlists/${encodeURIComponent(playlistId)}/tracks?limit=100`;

  while (nextUrl && tracks.length < 300) {
    const page: {
      items?: Array<{
        track?: {
          id?: string;
          name?: string;
          duration_ms?: number;
          artists?: Array<{ name: string }>;
          album?: { name?: string; images?: Array<{ url: string }> };
        } | null;
      }>;
      next?: string | null;
    } = await spotifyApiGet(nextUrl);

    for (const entry of page.items ?? []) {
      const tr = entry.track;
      if (!tr?.name) continue;
      const artist =
        tr.artists?.map((a) => a.name).join(', ') || 'Spotify';
      tracks.push({
        id: `sp:${tr.id ?? `${tr.name}-${artist}`}`,
        title: tr.name,
        artist,
        album: tr.album?.name ?? null,
        thumbnail: tr.album?.images?.[0]?.url ?? null,
        durationSeconds: tr.duration_ms
          ? Math.round(tr.duration_ms / 1000)
          : undefined,
        source: 'spotify',
      });
    }
    nextUrl = page.next ?? null;
  }

  return tracks;
}

export async function connectSpotifyWithPkce(
  clientIdInput: string,
  parentWin: BrowserWindow | null,
): Promise<AuraSpotifyConfig> {
  const clientId = clientIdInput.trim();
  if (!clientId) {
    throw new Error(
      'Veuillez renseigner votre Client ID Spotify avant de vous connecter.',
    );
  }
  setSpotifyClientId(clientId);

  const codeVerifier = base64UrlEncode(crypto.randomBytes(64));
  const codeChallenge = base64UrlEncode(
    crypto.createHash('sha256').update(codeVerifier).digest(),
  );
  const expectedState = base64UrlEncode(crypto.randomBytes(16));

  const authUrl = new URL('https://accounts.spotify.com/authorize');
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('redirect_uri', SPOTIFY_REDIRECT_URI);
  authUrl.searchParams.set('scope', SPOTIFY_SCOPES);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  authUrl.searchParams.set('code_challenge', codeChallenge);
  authUrl.searchParams.set('state', expectedState);

  const code = await new Promise<string>((resolve, reject) => {
    let settled = false;
    let authWin: BrowserWindow | null = null;

    const cleanup = () => {
      try {
        server.close();
      } catch {
        // Ignore
      }
      if (authWin && !authWin.isDestroyed()) {
        authWin.close();
      }
      authWin = null;
    };

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const succeed = (authCode: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(authCode);
    };

    const server = http.createServer((req, res) => {
      try {
        const reqUrl = new URL(
          req.url ?? '/',
          `http://127.0.0.1:${SPOTIFY_CALLBACK_PORT}`,
        );
        if (reqUrl.pathname !== '/callback') {
          res.statusCode = 404;
          res.end('Not found');
          return;
        }

        const returnedError = reqUrl.searchParams.get('error');
        const returnedState = reqUrl.searchParams.get('state');
        const returnedCode = reqUrl.searchParams.get('code');

        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(
          '<!doctype html><html><body style="background:#150c20;color:#fff;font-family:sans-serif;display:grid;place-items:center;height:100vh;margin:0"><h2>Connexion Spotify validée — vous pouvez revenir sur Soundstream.</h2></body></html>',
        );

        if (returnedError) {
          fail(new Error(`Spotify auth refused: ${returnedError}`));
          return;
        }
        if (returnedState !== expectedState || !returnedCode) {
          fail(new Error('Invalid Spotify OAuth state or missing code'));
          return;
        }
        succeed(returnedCode);
      } catch (e) {
        fail(e instanceof Error ? e : new Error('Spotify callback error'));
      }
    });

    server.on('error', (err) => {
      fail(
        new Error(
          `Impossible d'ouvrir le port ${SPOTIFY_CALLBACK_PORT}: ${err.message}`,
        ),
      );
    });

    server.listen(SPOTIFY_CALLBACK_PORT, '127.0.0.1', () => {
      authWin = new BrowserWindow({
        width: 500,
        height: 680,
        title: 'Connexion Spotify — Soundstream',
        ...(parentWin && !parentWin.isDestroyed()
          ? { parent: parentWin, modal: false }
          : {}),
        backgroundColor: '#150c20',
        autoHideMenuBar: true,
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
        },
      });
      authWin.setMenu(null);
      authWin.on('closed', () => {
        if (!settled) {
          fail(new Error('Connexion Spotify annulée'));
        }
      });
      authWin.loadURL(authUrl.toString()).catch((err) => {
        fail(err instanceof Error ? err : new Error(String(err)));
      });
    });
  });

  const tokens = await exchangeToken(clientId, {
    grant_type: 'authorization_code',
    code,
    redirect_uri: SPOTIFY_REDIRECT_URI,
    code_verifier: codeVerifier,
  });

  const current = getSpotifyState();
  config.set('auraSpotify', {
    ...current,
    clientId,
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token ?? null,
    expiresAt: Date.now() + (tokens.expires_in * 1000),
  });

  return syncSpotifyPlaylists();
}
