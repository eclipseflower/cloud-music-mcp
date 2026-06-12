/**
 * Netease API wrapper around @neteasecloudmusicapienhanced/api.
 *
 * The maintained package handles all crypto (weapi/eapi/linuxapi),
 * cookie management, Chinese IP rotation, and API protocol changes.
 * This module provides a typed interface for the MCP tool layer.
 */
import type { MCPError } from '../types/index.js';
import { load, save } from './cookie.js';

// ---- Cookie persistence ----
// The maintained package reads NETEASE_COOKIE from process.env.
// On startup, restore saved cookies from disk.

function restoreCookies(): void {
  const cookieData = load();
  if (cookieData?.cookies) {
    process.env.NETEASE_COOKIE = cookieData.cookies;
  }
}

function persistCookies(cookieStr: string): void {
  save({ cookies: cookieStr });
  process.env.NETEASE_COOKIE = cookieStr;
}

// Restore cookies on module load
restoreCookies();

// The maintained package (CJS) — dynamic import for ESM compatibility
let _api: any = null;
async function getApi(): Promise<any> {
  if (!_api) {
    const mod = await import('@neteasecloudmusicapienhanced/api');
    _api = mod.default || mod;
  }
  return _api;
}

export interface ApiResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: MCPError;
}

interface PackageResponse {
  status: number;
  body: {
    code: number;
    message?: string;
    msg?: string;
    data?: any;
    [key: string]: unknown;
  };
  cookie?: string[];
}

function mapPackageResponse<T>(resp: PackageResponse): ApiResult<T> {
  // Some endpoints wrap the real response in body.data (e.g., login_status)
  const inner = resp.body.data as Record<string, unknown> | undefined;
  const code = resp.body.code ?? (inner?.code as number | undefined);
  if (code === 200) {
    return { success: true, data: (resp.body.data ?? resp.body) as T };
  }
  return {
    success: false,
    error: {
      code: 'API_ERROR',
      message: (resp.body.message as string) || (resp.body.msg as string) || `Code: ${code}`,
      neteaseCode: code,
    },
  };
}

// ---- Login ----

export async function loginStatus(): Promise<ApiResult<any>> {
  const api = await getApi();
  const resp = await api.login_status();
  return mapPackageResponse(resp);
}

export async function loginQrKey(): Promise<ApiResult<{ unikey: string }>> {
  const api = await getApi();
  const resp = await api.login_qr_key({ type: 1 });
  return mapPackageResponse(resp);
}

export async function loginQrCreate(qrKey: string): Promise<ApiResult<{ qrimg: string }>> {
  const api = await getApi();
  const resp = await api.login_qr_create({ key: qrKey, qrimg: true });
  return mapPackageResponse(resp);
}

export async function loginQrCheck(qrKey: string): Promise<ApiResult<any>> {
  const api = await getApi();
  const resp = await api.login_qr_check({ key: qrKey, type: 1 });
  if (resp.body.code === 803) {
    // Login success — persist cookies to disk and env
    if (resp.cookie) {
      const cookieStr = Array.isArray(resp.cookie)
        ? resp.cookie.map((c: string) => c.split(';')[0]).join('; ')
        : resp.cookie;
      persistCookies(cookieStr);
    }
    return { success: true, data: resp.body };
  }
  return mapPackageResponse(resp);
}

// ---- Search ----

export async function search(params: {
  keywords: string;
  type?: number;
  limit?: number;
  offset?: number;
}): Promise<ApiResult<any>> {
  const api = await getApi();
  const resp = await api.cloudsearch(params);
  return mapPackageResponse(resp);
}

// ---- Playlist ----

export async function userPlaylist(params: {
  uid?: number;
  limit?: number;
  offset?: number;
}): Promise<ApiResult<any>> {
  const api = await getApi();
  const resp = await api.user_playlist(params);
  return mapPackageResponse(resp);
}

export async function likelist(params: {
  uid?: number;
  limit?: number;
  offset?: number;
}): Promise<ApiResult<any>> {
  const api = await getApi();
  const resp = await api.likelist(params);
  return mapPackageResponse(resp);
}

export async function playlistDetail(params: {
  id: number;
  s?: number;
}): Promise<ApiResult<any>> {
  const api = await getApi();
  const resp = await api.playlist_detail(params);
  return mapPackageResponse(resp);
}

export async function playlistCreate(params: {
  name: string;
  privacy?: number;
}): Promise<ApiResult<any>> {
  const api = await getApi();
  const resp = await api.playlist_create(params);
  return mapPackageResponse(resp);
}

export async function playlistTracksAdd(params: {
  pid: number;
  tracks: string;
}): Promise<ApiResult<any>> {
  const api = await getApi();
  const resp = await api.playlist_track_add(params);
  return mapPackageResponse(resp);
}

export async function playlistTracksDelete(params: {
  pid: number;
  tracks: string;
}): Promise<ApiResult<any>> {
  const api = await getApi();
  const resp = await api.playlist_track_delete(params);
  return mapPackageResponse(resp);
}

// ---- Recommend ----

export async function recommendSongs(): Promise<ApiResult<any>> {
  const api = await getApi();
  const resp = await api.recommend_songs({});
  return mapPackageResponse(resp);
}

export async function personalFm(): Promise<ApiResult<any>> {
  const api = await getApi();
  const resp = await api.personal_fm({});
  return mapPackageResponse(resp);
}

export async function fmTrash(songId: number): Promise<ApiResult<any>> {
  const api = await getApi();
  const resp = await api.fm_trash({ id: songId, time: 25 });
  return mapPackageResponse(resp);
}

export async function fmLike(songId: number, like: boolean): Promise<ApiResult<any>> {
  const api = await getApi();
  const resp = await api.like({ id: songId, like, alg: 'itembased', time: 3 });
  return mapPackageResponse(resp);
}

// ---- Song ----

export async function songUrlV1(params: {
  id: string;
  level?: string;
}): Promise<ApiResult<any>> {
  const api = await getApi();
  // Try song_url first (weapi), fall back to song_url_v1 (xeapi)
  try {
    const resp = await api.song_url({ id: params.id, br: params.level === 'lossless' ? 999000 : params.level === 'exhigh' ? 320000 : 128000 });
    if (resp.body.code === 200) {
      return mapPackageResponse(resp);
    }
  } catch {}
  const resp = await api.song_url_v1({ id: params.id, level: params.level || 'exhigh' });
  return mapPackageResponse(resp);
}

export async function songDetail(params: {
  ids: string;
}): Promise<ApiResult<any>> {
  const api = await getApi();
  // Remove brackets if present — package expects raw comma-separated
  const cleanIds = params.ids.replace(/^\[|\]$/g, '');
  const resp = await api.song_detail({ ids: cleanIds });
  return mapPackageResponse(resp);
}

export async function lyric(songId: number): Promise<ApiResult<any>> {
  const api = await getApi();
  const resp = await api.lyric({ id: songId });
  return mapPackageResponse(resp);
}

// ---- Comment ----

export async function comment(params: {
  id: number;
  type: number;
  pageSize?: number;
  pageNo?: number;
  sortType?: number;
}): Promise<ApiResult<any>> {
  const api = await getApi();
  const resp = await api.comment_new(params);
  return mapPackageResponse(resp);
}

// ---- Recent ----

export async function recordRecentSong(params: {
  limit?: number;
}): Promise<ApiResult<any>> {
  const api = await getApi();
  const resp = await api.record_recent_song(params);
  return mapPackageResponse(resp);
}

// ---- Cookie utilities ----

export function mergeCookies(existing: string, incoming: string): string {
  const map = new Map<string, string>();
  for (const c of [existing, incoming]) {
    for (const part of c.split(';')) {
      const trimmed = part.trim();
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx > 0) {
        map.set(trimmed.slice(0, eqIdx), trimmed);
      }
    }
  }
  return Array.from(map.values()).join('; ');
}
