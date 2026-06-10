import fs from 'node:fs';
import { CONFIG, ensureDataDir } from '../config.js';

interface CookieData {
  cookies: string;
  musicU?: string;
  userId?: number;
  nickname?: string;
  avatarUrl?: string;
}

let _cache: CookieData | null = null;

export function load(): CookieData | null {
  if (_cache) return _cache;
  try {
    ensureDataDir();
    const raw = fs.readFileSync(CONFIG.cookieFile, 'utf-8');
    _cache = JSON.parse(raw) as CookieData;
    return _cache;
  } catch {
    return null;
  }
}

export function save(data: CookieData): void {
  ensureDataDir();
  _cache = data;
  fs.writeFileSync(CONFIG.cookieFile, JSON.stringify(data, null, 2), 'utf-8');
}

export function clear(): void {
  _cache = null;
  try {
    fs.unlinkSync(CONFIG.cookieFile);
  } catch {
    // file doesn't exist, fine
  }
}

/** Extract cookie string from axios response headers */
export function extractFromResponse(
  headers: Record<string, string | string[] | undefined>,
): string {
  const setCookie = headers['set-cookie'];
  if (!setCookie) return '';
  const cookies = Array.isArray(setCookie) ? setCookie : [setCookie];
  return cookies
    .map((c) => c.split(';')[0])
    .join('; ');
}

/** Check if we have a valid cookie file */
export function hasCookie(): boolean {
  return load() !== null;
}

export function getCookieString(): string {
  return load()?.cookies ?? '';
}

export function updateUserInfo(info: {
  userId: number;
  nickname: string;
  avatarUrl: string;
}): void {
  const data = load();
  if (data) {
    data.userId = info.userId;
    data.nickname = info.nickname;
    data.avatarUrl = info.avatarUrl;
    save(data);
  }
}
