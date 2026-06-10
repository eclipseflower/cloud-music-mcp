import axios, { type AxiosInstance, type AxiosResponse } from 'axios';
import { weapi, linuxapi } from './crypto.js';
import { CONFIG } from '../config.js';
import { getCookieString, extractFromResponse, save } from './cookie.js';
import { mapNeteaseError, isSuccess } from './errors.js';
import type { MCPError } from '../types/index.js';

export interface ApiResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: MCPError;
}

let _client: AxiosInstance | null = null;

function getClient(): AxiosInstance {
  if (!_client) {
    _client = axios.create({
      baseURL: CONFIG.neteaseBaseUrl,
      timeout: CONFIG.requestTimeout,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Referer': 'https://music.163.com/',
      },
    });
  }
  return _client;
}

/** Post with weapi encryption */
export async function weapiPost<T = unknown>(
  path: string,
  data: Record<string, unknown>,
): Promise<ApiResult<T>> {
  return post(path, data, 'weapi');
}

/** Post with linuxapi encryption */
export async function linuxapiPost<T = unknown>(
  path: string,
  data: Record<string, unknown>,
): Promise<ApiResult<T>> {
  return post(path, data, 'linuxapi');
}

async function post<T>(
  path: string,
  data: Record<string, unknown>,
  mode: 'weapi' | 'linuxapi',
): Promise<ApiResult<T>> {
  const body = mode === 'weapi' ? weapi(data) : linuxapi(data);

  const headers: Record<string, string> = {
    'Content-Type': 'application/x-www-form-urlencoded',
  };
  const cookie = getCookieString();
  if (cookie) {
    headers['Cookie'] = cookie;
  }

  try {
    const resp: AxiosResponse = await getClient().post(path, body.toString(), {
      headers,
    });

    // Persist new cookies from response
    const newCookies = extractFromResponse(
      resp.headers as Record<string, string | string[] | undefined>,
    );
    if (newCookies) {
      const existing = getCookieString();
      const merged = mergeCookies(existing, newCookies);
      const currentData = { cookies: merged };
      save(currentData);
    }

    const respBody = resp.data as Record<string, unknown>;

    if (!isSuccess(respBody)) {
      const error = mapNeteaseError(respBody);
      return {
        success: false,
        error: error ?? { code: 'UNKNOWN', message: 'Unknown error' },
      };
    }

    return { success: true, data: respBody as T };
  } catch (err: unknown) {
    const axiosErr = err as { response?: { status: number }; message?: string };
    if (axiosErr.response) {
      return {
        success: false,
        error: {
          code: 'NETWORK_ERROR',
          message: `HTTP ${axiosErr.response.status}`,
        },
      };
    }
    return {
      success: false,
      error: {
        code: 'NETWORK_ERROR',
        message: axiosErr.message || 'Network request failed',
      },
    };
  }
}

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

/** Called after successful login to persist cookie from set-cookie headers */
export function persistLoginCookie(setCookieHeaders: string[]): void {
  const cookieStr = setCookieHeaders.map((c) => c.split(';')[0]).join('; ');
  save({ cookies: cookieStr });
}
