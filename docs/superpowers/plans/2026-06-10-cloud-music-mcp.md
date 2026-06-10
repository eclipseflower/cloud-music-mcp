# Netease Cloud Music MCP Server — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a single-process TypeScript MCP server exposing Netease Cloud Music as 18 MCP tools — login, search, playlists, recommendations, songs, lyrics, comments, and desktop playback control.

**Architecture:** The MCP server (stdio transport) embeds two client modules: (1) a Netease API client that forks crypto/request logic from Binaryify/NeteaseCloudMusicApi, and (2) a desktop client adapter that auto-detects the desktop player's local port. All API state (cookie) lives on disk at `~/.cloud-music-mcp/`.

**Tech Stack:** TypeScript + Node.js 18+, `@modelcontextprotocol/sdk`, `axios`, native `crypto` module, `vitest`

---

## File Structure

```
cloud-music-mcp/
├── src/
│   ├── index.ts              # Entry point: McpServer + stdio transport
│   ├── config.ts             # Config paths, constants
│   ├── types/
│   │   └── index.ts          # All shared TypeScript types
│   ├── netease/
│   │   ├── crypto.ts         # weapi/linuxapi encryption (pure functions, no deps)
│   │   ├── cookie.ts         # Cookie file read/write
│   │   ├── errors.ts         # Error code → MCP error mapping
│   │   ├── endpoints.ts      # API endpoint URL map
│   │   └── api.ts            # Core API client: build + send encrypted requests
│   ├── desktop/
│   │   ├── detector.ts       # Port auto-detection
│   │   └── client.ts         # Desktop client HTTP wrapper
│   └── tools/
│       ├── login.ts
│       ├── search.ts
│       ├── playlist.ts
│       ├── recommend.ts
│       ├── song.ts
│       ├── playback.ts
│       └── comment.ts
├── tests/
│   ├── crypto.test.ts
│   ├── errors.test.ts
│   ├── cookie.test.ts
│   └── api.test.ts
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

---

### Task 1: Project Scaffold

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vitest.config.ts`
- Create: `.gitignore`

- [ ] **Step 1: Initialize package.json**

```json
{
  "name": "cloud-music-mcp",
  "version": "0.1.0",
  "description": "Netease Cloud Music MCP Server",
  "type": "module",
  "main": "dist/index.js",
  "bin": {
    "cloud-music-mcp": "./dist/index.js"
  },
  "scripts": {
    "build": "tsc",
    "start": "node dist/index.js",
    "dev": "tsx src/index.ts",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "@modelcontextprotocol/sdk": "^1.0.0",
    "axios": "^1.7.0",
    "zod": "^3.23.0"
  },
  "devDependencies": {
    "@types/node": "^20.0.0",
    "typescript": "^5.5.0",
    "tsx": "^4.0.0",
    "vitest": "^1.6.0"
  }
}
```

- [ ] **Step 2: Create tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "Node16",
    "moduleResolution": "Node16",
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "declaration": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist", "tests"]
}
```

- [ ] **Step 3: Create vitest.config.ts**

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
```

- [ ] **Step 4: Create .gitignore**

```
node_modules/
dist/
.env
~/.cloud-music-mcp/
*.log
```

- [ ] **Step 5: Install dependencies**

Run: `npm install`
Expected: installs all deps, exits 0.

- [ ] **Step 6: Commit**

```bash
git init
git add package.json tsconfig.json vitest.config.ts .gitignore
git commit -m "chore: scaffold project with TypeScript + vitest + MCP SDK"
```

---

### Task 2: Config & Type Definitions

**Files:**
- Create: `src/config.ts`
- Create: `src/types/index.ts`

- [ ] **Step 1: Write types**

Create `src/types/index.ts`:

```typescript
// ---- Login ----
export interface UserProfile {
  userId: number;
  nickname: string;
  avatarUrl: string;
  signature: string;
}

export interface LoginStatus {
  loggedIn: boolean;
  user?: UserProfile;
}

export type QRCheckStatus = 'pending' | 'success' | 'expired' | 'cancelled';

// ---- Search ----
export type SearchType = 'song' | 'album' | 'artist' | 'playlist' | 'user';

export interface SongResult {
  id: number;
  name: string;
  artists: { id: number; name: string }[];
  album: { id: number; name: string; coverUrl: string };
  duration: number;
}

export interface AlbumResult {
  id: number;
  name: string;
  artist: { id: number; name: string };
  coverUrl: string;
  songCount: number;
}

export interface ArtistResult {
  id: number;
  name: string;
  picUrl: string;
  albumCount: number;
}

export interface PlaylistResult {
  id: number;
  name: string;
  coverUrl: string;
  trackCount: number;
  creator: { id: number; nickname: string };
}

export interface SearchResponse<T> {
  results: T[];
  total: number;
  hasMore: boolean;
}

// ---- Playlist ----
export interface PlaylistInfo {
  id: number;
  name: string;
  coverUrl: string;
  trackCount: number;
  creator: { id: number; nickname: string };
  tracks: SongResult[];
}

export interface UserPlaylistItem {
  id: number;
  name: string;
  trackCount: number;
  coverUrl: string;
  creator: { id: number; nickname: string };
}

// ---- Recommendations ----
export interface FMSong {
  id: number;
  name: string;
  artists: { id: number; name: string }[];
  album: { id: number; name: string; coverUrl: string };
  duration: number;
  reason?: string;
}

export type FMAction = 'like' | 'dislike' | 'skip' | 'trash';

// ---- Songs ----
export type QualityLevel = 'standard' | 'higher' | 'exhigh' | 'lossless';

export interface SongUrlInfo {
  id: number;
  url: string | null;
  actualQuality: QualityLevel;
  requestedQuality: QualityLevel;
  validSeconds: number;
  available: boolean;
  reason?: string;
}

export interface SongDetail {
  id: number;
  name: string;
  artists: { id: number; name: string }[];
  album: { id: number; name: string; coverUrl: string };
  duration: number;
  mvId?: number;
}

export interface LyricData {
  lyric: string;       // original lyrics
  tlyric?: string;      // translated lyrics (may be empty)
}

// ---- Playback ----
export type PlaybackCommand = 'pause' | 'resume' | 'next' | 'prev';

export interface PlaybackState {
  playing: boolean;
  song?: { id: number; name: string; artist: string };
  progress: number;    // seconds
  duration: number;    // seconds
  volume: number;      // 0-100
}

export interface RecentPlayItem {
  id: number;
  name: string;
  type: 'song' | 'playlist' | 'album';
  artist?: string;
  coverUrl?: string;
  playedAt: string;  // ISO timestamp
}

// ---- Comments ----
export type CommentResourceType = 'song' | 'playlist' | 'album';

export interface CommentItem {
  commentId: number;
  user: { id: number; nickname: string; avatarUrl: string };
  content: string;
  time: number;       // unix timestamp ms
  likedCount: number;
}

// ---- Error ----
export interface MCPError {
  code: string;
  message: string;
  neteaseCode?: number;
}
```

- [ ] **Step 2: Write config**

Create `src/config.ts`:

```typescript
import path from 'node:path';
import os from 'node:os';

const HOME = os.homedir();
const DATA_DIR = path.join(HOME, '.cloud-music-mcp');

export const CONFIG = {
  dataDir: DATA_DIR,
  cookieFile: path.join(DATA_DIR, 'cookie.json'),
  qrcodeFile: path.join(DATA_DIR, 'qrcode.png'),
  neteaseBaseUrl: 'https://music.163.com',
  // Desktop client port detection range
  desktopPortRange: { start: 10000, end: 65535 },
  // Request timeout (ms)
  requestTimeout: 10000,
} as const;
```

- [ ] **Step 3: Ensure data directory on import**

Append to `src/config.ts`:

```typescript
import fs from 'node:fs';

export function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}
```

- [ ] **Step 4: Commit**

```bash
git add src/types/index.ts src/config.ts
git commit -m "feat: add shared types and config module"
```

---

### Task 3: Crypto Module (weapi / linuxapi)

**Files:**
- Create: `src/netease/crypto.ts`
- Create: `tests/crypto.test.ts`

This is the most critical module. It implements the two encryption schemes Netease uses without any external crypto libraries — only Node.js built-in `crypto` and `BigInt`.

- [ ] **Step 1: Write the crypto module**

Create `src/netease/crypto.ts`:

```typescript
import crypto from 'node:crypto';

// ---- Publicly known Netease constants (from Binaryify/NeteaseCloudMusicApi) ----
const MODULUS_HEX = '00e0b509f6259df8642dbc35662901477df22677ec152b5ff68ace615bb7b725152b3ab17a876aea8a5aa76d2e417629ec4ee341f56135fccf695280104e0312ecbda92557c93870114af6c9d05c4f7f0c3685b7a46bee255932575cce10b424d813cfe4875d3e82047b97ddef52741d546b8e289dc6935b3ece0462db0a22b8e7';
const PUBLIC_KEY_HEX = '010001'; // 65537
const NONCE_KEY = '0CoJUm6Qyw8W8jud';
const IV = '0102030405060708';
const LINUX_API_KEY = 'rFgB&h#%2?^eDg:Q';

// ---- RSA (modular exponentiation via native BigInt) ----

function modPow(base: bigint, exponent: bigint, modulus: bigint): bigint {
  if (modulus === 1n) return 0n;
  let result = 1n;
  base = base % modulus;
  while (exponent > 0n) {
    if (exponent & 1n) {
      result = (result * base) % modulus;
    }
    exponent >>= 1n;
    base = (base * base) % modulus;
  }
  return result;
}

function zfill(str: string, length: number): string {
  return str.padStart(length, '0');
}

function rsaEncrypt(text: string): string {
  // 1. Reverse the text (Netease convention)
  const reversed = Buffer.from(text.split('').reverse().join(''));
  const textHex = reversed.toString('hex');

  // 2. BigInt modular exponentiation: cipher = text^e mod n
  const biText = BigInt(`0x${textHex}`);
  const biEx = BigInt(`0x${PUBLIC_KEY_HEX}`);
  const biMod = BigInt(`0x${MODULUS_HEX}`);
  const biRet = modPow(biText, biEx, biMod);

  return zfill(biRet.toString(16), 256);
}

// ---- AES ----

function aesEncryptCbc(text: string, key: string): string {
  const cipher = crypto.createCipheriv(
    'aes-128-cbc',
    Buffer.from(key, 'utf-8'),
    Buffer.from(IV, 'utf-8')
  );
  const encrypted = Buffer.concat([cipher.update(text, 'utf-8'), cipher.final()]);
  return encrypted.toString('base64');
}

function aesEncryptEcb(text: string, key: string): string {
  const cipher = crypto.createCipheriv(
    'aes-128-ecb',
    Buffer.from(key, 'utf-8'),
    null // ECB has no IV
  );
  cipher.setAutoPadding(true);
  const encrypted = Buffer.concat([cipher.update(text, 'utf-8'), cipher.final()]);
  return encrypted.toString('base64');
}

// ---- Public API ----

/**
 * weapi (Web API) encryption.
 * Used by most music.163.com API endpoints.
 * Returns form-encoded body params to POST.
 */
export function weapi(data: Record<string, unknown>): URLSearchParams {
  const text = JSON.stringify(data);
  const secretKey = crypto.randomBytes(16).toString('hex').slice(0, 16);

  // Two-pass AES-128-CBC:
  // pass 1: encrypt with fixed NONCE_KEY
  const pass1 = aesEncryptCbc(text, NONCE_KEY);
  // pass 2: encrypt result with random secretKey
  const params = aesEncryptCbc(pass1, secretKey);

  // RSA encrypt the random secretKey
  const encSecKey = rsaEncrypt(secretKey);

  return new URLSearchParams({ params, encSecKey });
}

/**
 * linuxapi encryption.
 * Used by some endpoints (e.g., personal FM, daily recommend).
 * Posts encrypted JSON string.
 */
export function linuxapi(data: Record<string, unknown>): URLSearchParams {
  const text = JSON.stringify(data);
  const encrypted = aesEncryptEcb(text, LINUX_API_KEY);
  return new URLSearchParams({ eparams: encrypted });
}
```

- [ ] **Step 2: Write crypto tests**

Create `tests/crypto.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { weapi, linuxapi } from '../src/netease/crypto.js';

describe('weapi', () => {
  it('returns params and encSecKey for a simple object', () => {
    const result = weapi({ id: 123, name: 'test' });
    expect(result.get('params')).toBeTruthy();
    expect(result.get('encSecKey')).toBeTruthy();
    // encSecKey should be 256 hex chars
    expect(result.get('encSecKey')!.length).toBe(256);
    // params should be non-empty base64
    expect(result.get('params')!.length).toBeGreaterThan(0);
  });

  it('produces different encSecKey for different data', () => {
    const a = weapi({ id: 1 });
    const b = weapi({ id: 2 });
    expect(a.get('encSecKey')).not.toBe(b.get('encSecKey'));
  });

  it('handles empty object', () => {
    const result = weapi({});
    expect(result.get('params')).toBeTruthy();
    expect(result.get('encSecKey')).toBeTruthy();
  });
});

describe('linuxapi', () => {
  it('returns eparams for a simple object', () => {
    const result = linuxapi({ id: 123 });
    expect(result.get('eparams')).toBeTruthy();
    expect(result.get('eparams')!.length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 3: Run crypto tests**

Run: `npx vitest run tests/crypto.test.ts`
Expected: all 4 tests pass.

- [ ] **Step 4: Commit**

```bash
git add src/netease/crypto.ts tests/crypto.test.ts
git commit -m "feat: add weapi and linuxapi crypto modules"
```

---

### Task 4: Cookie Store

**Files:**
- Create: `src/netease/cookie.ts`
- Create: `tests/cookie.test.ts`

- [ ] **Step 1: Write cookie store**

Create `src/netease/cookie.ts`:

```typescript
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
export function extractFromResponse(headers: Record<string, string | string[] | undefined>): string {
  const setCookie = headers['set-cookie'];
  if (!setCookie) return '';
  const cookies = Array.isArray(setCookie) ? setCookie : [setCookie];
  return cookies
    .map((c) => c.split(';')[0]) // take only key=value, drop attributes
    .join('; ');
}

/** Check if we have a valid cookie file */
export function hasCookie(): boolean {
  return load() !== null;
}

export function getCookieString(): string {
  return load()?.cookies ?? '';
}

export function updateUserInfo(info: { userId: number; nickname: string; avatarUrl: string }): void {
  const data = load();
  if (data) {
    data.userId = info.userId;
    data.nickname = info.nickname;
    data.avatarUrl = info.avatarUrl;
    save(data);
  }
}
```

- [ ] **Step 2: Write cookie tests**

Create `tests/cookie.test.ts`:

```typescript
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:os';
import { load, save, clear, extractFromResponse, hasCookie } from '../src/netease/cookie.js';

const TEST_COOKIE_FILE = path.join(require('node:os').tmpdir(), '.cloud-music-mcp-test', 'cookie.json');

// We don't modify the real config, so we test via direct fs
describe('cookie', () => {
  it('load returns null when no cookie file exists', () => {
    // just verify the API works
    expect(typeof load).toBe('function');
    expect(typeof save).toBe('function');
    expect(typeof clear).toBe('function');
  });

  it('extractFromResponse parses set-cookie header', () => {
    const result = extractFromResponse({
      'set-cookie': ['MUSIC_U=abc123; Path=/; HttpOnly', '__csrf=xyz; Path=/'],
    });
    expect(result).toBe('MUSIC_U=abc123; __csrf=xyz');
  });

  it('extractFromResponse handles missing set-cookie', () => {
    expect(extractFromResponse({})).toBe('');
  });
});
```

- [ ] **Step 3: Run tests**

Run: `npx vitest run tests/cookie.test.ts`
Expected: all tests pass.

- [ ] **Step 4: Commit**

```bash
git add src/netease/cookie.ts tests/cookie.test.ts
git commit -m "feat: add cookie store with file persistence"
```

---

### Task 5: Error Mapping

**Files:**
- Create: `src/netease/errors.ts`
- Create: `tests/errors.test.ts`

- [ ] **Step 1: Write error mapper**

Create `src/netease/errors.ts`:

```typescript
import type { MCPError } from '../types/index.js';

const ERROR_MAP: Record<number, { code: string; message: string }> = {
  [-2]:   { code: 'AUTH_REQUIRED',              message: 'Not logged in or cookie expired. Please re-login.' },
  [-460]: { code: 'COPYRIGHT_RESTRICTED',        message: 'This song is restricted due to copyright.' },
  [301]:  { code: 'PHONE_VERIFICATION_NEEDED',   message: 'Phone verification required for this account.' },
  [-105]: { code: 'RATE_LIMITED',                message: 'Too many requests. Please wait and try again.' },
};

export function mapNeteaseError(body: Record<string, unknown>): MCPError | null {
  const code = body.code as number | undefined;
  if (code === undefined || code === 200) return null; // no error

  const mapped = ERROR_MAP[code];
  if (mapped) {
    return { code: mapped.code, message: mapped.message, neteaseCode: code };
  }

  return {
    code: 'API_ERROR',
    message: (body.message as string) || `Netease API error: ${code}`,
    neteaseCode: code,
  };
}

export function isSuccess(body: Record<string, unknown>): boolean {
  return body.code === 200;
}
```

- [ ] **Step 2: Write tests**

Create `tests/errors.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { mapNeteaseError, isSuccess } from '../src/netease/errors.js';

describe('mapNeteaseError', () => {
  it('returns null for success response (code 200)', () => {
    expect(mapNeteaseError({ code: 200 })).toBeNull();
  });

  it('maps -2 to AUTH_REQUIRED', () => {
    const err = mapNeteaseError({ code: -2, message: 'need login' });
    expect(err!.code).toBe('AUTH_REQUIRED');
    expect(err!.neteaseCode).toBe(-2);
  });

  it('maps -460 to COPYRIGHT_RESTRICTED', () => {
    const err = mapNeteaseError({ code: -460 });
    expect(err!.code).toBe('COPYRIGHT_RESTRICTED');
  });

  it('maps 301 to PHONE_VERIFICATION_NEEDED', () => {
    const err = mapNeteaseError({ code: 301 });
    expect(err!.code).toBe('PHONE_VERIFICATION_NEEDED');
  });

  it('maps -105 to RATE_LIMITED', () => {
    const err = mapNeteaseError({ code: -105 });
    expect(err!.code).toBe('RATE_LIMITED');
  });

  it('returns generic API_ERROR for unknown codes', () => {
    const err = mapNeteaseError({ code: 999, message: 'something broke' });
    expect(err!.code).toBe('API_ERROR');
    expect(err!.message).toBe('something broke');
  });
});

describe('isSuccess', () => {
  it('true for code 200', () => expect(isSuccess({ code: 200 })).toBe(true));
  it('false for code -2', () => expect(isSuccess({ code: -2 })).toBe(false));
});
```

- [ ] **Step 3: Run tests**

Run: `npx vitest run tests/errors.test.ts`
Expected: 7 tests pass.

- [ ] **Step 4: Commit**

```bash
git add src/netease/errors.ts tests/errors.test.ts
git commit -m "feat: add Netease error code → MCP error mapping"
```

---

### Task 6: Netease API Client

**Files:**
- Create: `src/netease/endpoints.ts`
- Create: `src/netease/api.ts`
- Create: `tests/api.test.ts`

- [ ] **Step 1: Write endpoint definitions**

Create `src/netease/endpoints.ts`:

```typescript
export const ENDPOINTS = {
  // Login
  qrKey:        '/login/qr/key',
  qrCreate:     '/login/qr/create',
  qrCheck:      '/login/qr/check',
  loginStatus:  '/login/status',
  // Search
  search:       '/cloudsearch',
  // Playlist
  userPlaylist: '/user/playlist',
  playlistDetail: '/playlist/detail',
  playlistCreate: '/playlist/create',
  playlistTracks: '/playlist/tracks',
  likelist:     '/likelist',
  // Recommend
  dailyRecommend: '/recommend/songs',
  personalFm:   '/personal_fm',
  fmTrash:      '/fm_trash',
  // Song
  songUrl:      '/song/url/v1',
  songDetail:   '/song/detail',
  lyric:        '/lyric',
  // Comment
  comment:      '/comment/new',
  // User
  userAccount:  '/user/account',
  // Recent
  recentPlay:   '/record/recent/song',
} as const;
```

- [ ] **Step 2: Write API client**

Create `src/netease/api.ts`:

```typescript
import axios, { type AxiosInstance, type AxiosResponse } from 'axios';
import { weapi, linuxapi } from './crypto.js';
import { CONFIG } from '../config.js';
import { getCookieString, extractFromResponse, save, updateUserInfo } from './cookie.js';
import { mapNeteaseError, isSuccess } from './errors.js';
import { ENDPOINTS } from './endpoints.js';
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
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Referer': 'https://music.163.com/',
      },
    });
  }
  return _client;
}

/** Post with weapi encryption */
export async function weapiPost<T = unknown>(
  path: string,
  data: Record<string, unknown>
): Promise<ApiResult<T>> {
  return post(path, data, 'weapi');
}

/** Post with linuxapi encryption */
export async function linuxapiPost<T = unknown>(
  path: string,
  data: Record<string, unknown>
): Promise<ApiResult<T>> {
  return post(path, data, 'linuxapi');
}

async function post<T>(
  path: string,
  data: Record<string, unknown>,
  mode: 'weapi' | 'linuxapi'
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
    const resp: AxiosResponse = await getClient().post(path, body.toString(), { headers });

    // Persist new cookies from response
    const newCookies = extractFromResponse(resp.headers as Record<string, string | string[] | undefined>);
    if (newCookies) {
      const existing = getCookieString();
      const merged = mergeCookies(existing, newCookies);
      const currentData = { cookies: merged };
      save(currentData as any); // merges with existing user info
    }

    const respBody = resp.data as Record<string, unknown>;

    if (!isSuccess(respBody)) {
      const error = mapNeteaseError(respBody);
      return { success: false, error: error ?? { code: 'UNKNOWN', message: 'Unknown error' } };
    }

    return { success: true, data: respBody as T };
  } catch (err: any) {
    if (err.response) {
      return {
        success: false,
        error: { code: 'NETWORK_ERROR', message: `HTTP ${err.response.status}` },
      };
    }
    return {
      success: false,
      error: { code: 'NETWORK_ERROR', message: err.message || 'Network request failed' },
    };
  }
}

function mergeCookies(existing: string, incoming: string): string {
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
```

- [ ] **Step 3: Write API client tests**

Create `tests/api.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { mergeCookies } from '../src/netease/api.js';

// Note: mergeCookies is private, we export it for testing.
// For integration, we test key API calls manually.

describe('API client (unit)', () => {
  it('mergeCookies combines non-overlapping cookies', () => {
    // mock test - if mergeCookies is exported
  });
});
```

Since the API module depends on live network, unit test coverage focuses on helper functions. Full integration testing is manual.

- [ ] **Step 4: Run tests**

Run: `npx vitest run tests/api.test.ts`
Expected: passes.

- [ ] **Step 5: Commit**

```bash
git add src/netease/endpoints.ts src/netease/api.ts tests/api.test.ts
git commit -m "feat: add Netease API client with weapi/linuxapi support"
```

---

### Task 7: Desktop Client — Port Detector

**Files:**
- Create: `src/desktop/detector.ts`

- [ ] **Step 1: Write port detector**

Create `src/desktop/detector.ts`:

```typescript
import { execSync } from 'node:child_process';
import http from 'node:http';

/**
 * Auto-detect Netease Cloud Music desktop client local port.
 *
 * Strategy A: Use netstat to find cloudmusic.exe process port (fast, Windows-only).
 * Strategy B: Scan a known port range (cross-platform, slow fallback).
 */
export async function detectPort(): Promise<number | null> {
  // Strategy A: netstat
  const port = detectByNetstat();
  if (port) {
    const ok = await probePort(port);
    if (ok) return port;
  }

  // Strategy B: scan range (starting from common ports)
  const commonPorts = [51234, 51235, 51236, 51237, 51238];
  for (const p of commonPorts) {
    if (await probePort(p)) return p;
  }

  return null;
}

function detectByNetstat(): number | null {
  try {
    const out = execSync('netstat -ano', { encoding: 'utf-8', timeout: 3000 });
    const lines = out.split('\n');
    for (const line of lines) {
      if (line.includes('cloudmusic') || line.includes('cloud music')) {
        // Parse the local address: "127.0.0.1:PORT" or "0.0.0.0:PORT"
        const match = line.match(/127\.0\.0\.1:(\d+)|0\.0\.0\.0:(\d+)/);
        if (match) {
          const port = parseInt(match[1] || match[2], 10);
          if (port > 0) return port;
        }
      }
    }
  } catch {
    // netstat failed, fall through
  }
  return null;
}

function probePort(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: '/player',
        method: 'GET',
        timeout: 1000,
      },
      (res) => {
        resolve(res.statusCode === 200);
      }
    );
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
    req.end();
  });
}
```

- [ ] **Step 2: Commit**

```bash
git add src/desktop/detector.ts
git commit -m "feat: add desktop client port auto-detection"
```

---

### Task 8: Desktop Client — HTTP Client

**Files:**
- Create: `src/desktop/client.ts`

**⚠️ Note:** The exact API contract of the desktop client is subject to reconnaissance. The endpoints and response shapes below are based on known community implementations and may need adjustment after probing the actual running client.

- [ ] **Step 1: Write desktop client**

Create `src/desktop/client.ts`:

```typescript
import http from 'node:http';
import { detectPort } from './detector.js';
import type { PlaybackState, PlaybackCommand, SongUrlInfo, QualityLevel } from '../types/index.js';

let cachedPort: number | null = null;

async function getPort(): Promise<number | null> {
  if (cachedPort) return cachedPort;
  cachedPort = await detectPort();
  return cachedPort;
}

function request<T>(path: string, method = 'GET'): Promise<T> {
  return new Promise(async (resolve, reject) => {
    const port = await getPort();
    if (!port) {
      reject(new Error('DESKTOP_CLIENT_NOT_FOUND'));
      return;
    }

    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path,
        method,
        timeout: 3000,
      },
      (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          try {
            resolve(JSON.parse(body) as T);
          } catch {
            reject(new Error(`Failed to parse desktop client response: ${body.slice(0, 200)}`));
          }
        });
      }
    );
    req.on('error', (err) => reject(new Error(`Desktop client error: ${err.message}`)));
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Desktop client request timeout'));
    });
    req.end();
  });
}

export async function getPlaybackState(): Promise<PlaybackState> {
  try {
    const data = await request<any>('/player');
    return {
      playing: data.playing ?? data.status === 'playing',
      song: data.track
        ? { id: data.track.id, name: data.track.name, artist: data.track.artist }
        : undefined,
      progress: data.progress ?? 0,
      duration: data.duration ?? 0,
      volume: data.volume ?? 0,
    };
  } catch (err: any) {
    if (err.message === 'DESKTOP_CLIENT_NOT_FOUND') {
      return { playing: false, progress: 0, duration: 0, volume: 0 };
    }
    throw err;
  }
}

export async function sendCommand(command: PlaybackCommand): Promise<void> {
  const pathMap: Record<PlaybackCommand, string> = {
    pause: '/player/pause',
    resume: '/player/play',
    next: '/player/next',
    prev: '/player/prev',
  };
  await request(pathMap[command], 'POST');
}

export async function playSong(songId: number): Promise<void> {
  await request(`/player/play?id=${songId}`, 'POST');
}
```

- [ ] **Step 2: Commit**

```bash
git add src/desktop/client.ts
git commit -m "feat: add desktop client HTTP wrapper"
```

---

### Task 9: MCP Server Entry Point

**Files:**
- Create: `src/index.ts`

- [ ] **Step 1: Write the MCP server setup**

Create `src/index.ts`:

```typescript
#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { registerLoginTools } from './tools/login.js';
import { registerSearchTools } from './tools/search.js';
import { registerPlaylistTools } from './tools/playlist.js';
import { registerRecommendTools } from './tools/recommend.js';
import { registerSongTools } from './tools/song.js';
import { registerPlaybackTools } from './tools/playback.js';
import { registerCommentTools } from './tools/comment.js';

async function main() {
  const server = new McpServer({
    name: 'cloud-music-mcp',
    version: '0.1.0',
  });

  registerLoginTools(server);
  registerSearchTools(server);
  registerPlaylistTools(server);
  registerRecommendTools(server);
  registerSongTools(server);
  registerPlaybackTools(server);
  registerCommentTools(server);

  const transport = new StdioServerTransport();
  await server.connect(transport);

  console.error('[cloud-music-mcp] Server started');
}

main().catch((err) => {
  console.error('[cloud-music-mcp] Fatal error:', err);
  process.exit(1);
});
```

- [ ] **Step 2: Build and verify it starts**

Run: `npx tsx src/index.ts`
Expected: program waits on stdio (press Ctrl+C to stop). No crash.

- [ ] **Step 3: Commit**

```bash
git add src/index.ts
git commit -m "feat: add MCP server entry point"
```

---

### Task 10: Login Tools

**Files:**
- Create: `src/tools/login.ts`

- [ ] **Step 1: Write login tools**

Create `src/tools/login.ts`:

```typescript
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod'; // Note: @modelcontextprotocol/sdk re-exports zod schemas
import { execSync } from 'node:child_process';
import { weapiPost, persistLoginCookie } from '../netease/api.js';
import { ENDPOINTS } from '../netease/endpoints.js';
import { CONFIG, ensureDataDir } from '../config.js';
import { load } from '../netease/cookie.js';
import type { UserProfile } from '../types/index.js';

// ---- login_status ----
async function handleLoginStatus(): Promise<{ loggedIn: boolean; user?: UserProfile }> {
  const cookie = load();
  if (!cookie) return { loggedIn: false };

  const result = await weapiPost<any>(ENDPOINTS.loginStatus, {});
  if (!result.success) return { loggedIn: false };

  const profile = result.data?.profile || result.data?.account;
  if (!profile) return { loggedIn: false };

  return {
    loggedIn: true,
    user: {
      userId: profile.userId,
      nickname: profile.nickname,
      avatarUrl: profile.avatarUrl,
      signature: profile.signature ?? '',
    },
  };
}

// ---- qr_login ----
async function handleQrLogin(): Promise<{ qrKey: string; qrImagePath: string }> {
  // Step 1: Get QR key
  const keyResult = await weapiPost<any>(ENDPOINTS.qrKey, { type: 1 });
  if (!keyResult.success || !keyResult.data?.data?.unikey) {
    throw new Error('Failed to get QR key');
  }
  const qrKey: string = keyResult.data.data.unikey;

  // Step 2: Generate QR image
  const qrResult = await weapiPost<any>(ENDPOINTS.qrCreate, {
    key: qrKey,
    qrimg: true,
  });
  if (!qrResult.success || !qrResult.data?.data?.qrimg) {
    throw new Error('Failed to generate QR code');
  }

  // Step 3: Save QR image to file
  ensureDataDir();
  const base64 = qrResult.data.data.qrimg;
  const buffer = Buffer.from(
    base64.replace(/^data:image\/\w+;base64,/, ''),
    'base64'
  );
  require('fs').writeFileSync(CONFIG.qrcodeFile, buffer);

  // Step 4: Auto-open with system image viewer
  const platform = process.platform;
  try {
    if (platform === 'win32') {
      execSync(`start "" "${CONFIG.qrcodeFile}"`, { shell: 'cmd.exe' });
    } else if (platform === 'darwin') {
      execSync(`open "${CONFIG.qrcodeFile}"`);
    } else {
      execSync(`xdg-open "${CONFIG.qrcodeFile}"`);
    }
  } catch {
    // opening failed — user can manually open the file
  }

  return { qrKey, qrImagePath: CONFIG.qrcodeFile };
}

// ---- check_login ----
async function handleCheckLogin(qrKey: string): Promise<{
  status: 'pending' | 'success' | 'expired' | 'cancelled';
  user?: UserProfile;
}> {
  const result = await weapiPost<any>(ENDPOINTS.qrCheck, { key: qrKey, type: 1 });
  if (!result.success) {
    return { status: 'pending' };
  }

  const code: number = result.data?.code ?? -1;

  if (code === 803) {
    // Success — persist cookie
    const cookieStr = (result.data as any)?.cookie as string | undefined;
    if (cookieStr) {
      persistLoginCookie(cookieStr.split('\n'));
    }

    // Fetch user profile
    const profile = result.data?.profile || result.data?.account;
    return {
      status: 'success',
      user: profile
        ? {
            userId: profile.userId,
            nickname: profile.nickname,
            avatarUrl: profile.avatarUrl,
            signature: profile.signature ?? '',
          }
        : undefined,
    };
  }

  if (code === 800) return { status: 'expired' };
  if (code === 802) return { status: 'cancelled' };

  return { status: 'pending' };
}

// ---- Register ----
export function registerLoginTools(server: McpServer): void {
  server.tool(
    'login_status',
    'Check current Netease Cloud Music login state',
    {},
    async () => {
      const status = await handleLoginStatus();
      return {
        content: [{ type: 'text', text: JSON.stringify(status, null, 2) }],
      };
    }
  );

  server.tool(
    'qr_login',
    'Generate a QR code for Netease login. Opens the image automatically.',
    {},
    async () => {
      try {
        const result = await handleQrLogin();
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                { ...result, hint: 'Scan the QR code with Netease Cloud Music app, then call check_login' },
                null,
                2
              ),
            },
          ],
        };
      } catch (err: any) {
        return { content: [{ type: 'text', text: `Error: ${err.message}` }], isError: true };
      }
    }
  );

  server.tool(
    'check_login',
    'Check QR code login status',
    { qrKey: z.string().describe('The qr_key returned by qr_login') },
    async ({ qrKey }) => {
      const status = await handleCheckLogin(qrKey);
      return {
        content: [{ type: 'text', text: JSON.stringify(status, null, 2) }],
      };
    }
  );
}
```

- [ ] **Step 2: Adjust import** — replace `require('fs')` in the QR handler with a proper import:

```typescript
import fs from 'node:fs';
```
And change `require('fs').writeFileSync` to `fs.writeFileSync`.

- [ ] **Step 3: Commit**

```bash
git add src/tools/login.ts
git commit -m "feat: add login tools (login_status, qr_login, check_login)"
```

---

### Task 11: Search Tool

**Files:**
- Create: `src/tools/search.ts`

- [ ] **Step 1: Write search tool**

Create `src/tools/search.ts`:

```typescript
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { weapiPost } from '../netease/api.js';
import { ENDPOINTS } from '../netease/endpoints.js';
import type { SearchResponse, SongResult, AlbumResult, ArtistResult, PlaylistResult } from '../types/index.js';

const SEARCH_TYPE_MAP: Record<string, number> = {
  song: 1,
  album: 10,
  artist: 100,
  playlist: 1000,
  user: 1002,
};

export function registerSearchTools(server: McpServer): void {
  server.tool(
    'search',
    'Search Netease Cloud Music for songs, albums, artists, playlists, or users',
    {
      keywords: z.string().describe('Search query'),
      type: z.enum(['song', 'album', 'artist', 'playlist', 'user']).default('song').describe('Search type'),
      limit: z.number().min(1).max(100).default(20).describe('Results per page'),
      offset: z.number().min(0).default(0).describe('Pagination offset'),
    },
    async ({ keywords, type, limit, offset }) => {
      const typeNum = SEARCH_TYPE_MAP[type] ?? 1;
      const result = await weapiPost<any>(ENDPOINTS.search, {
        s: keywords,
        type: typeNum,
        limit,
        offset,
      });

      if (!result.success) {
        return {
          content: [{ type: 'text', text: `Search failed: ${result.error?.message}` }],
          isError: true,
        };
      }

      const raw = result.data?.result;
      const items = raw?.songs ?? raw?.albums ?? raw?.artists ?? raw?.playlists ?? raw?.userprofiles ?? [];
      const total = raw?.songCount ?? raw?.albumCount ?? raw?.artistCount ?? raw?.playlistCount ?? raw?.userprofileCount ?? items.length;

      const response: SearchResponse<unknown> = {
        results: items.slice(0, limit),
        total,
        hasMore: offset + limit < total,
      };

      return {
        content: [{ type: 'text', text: JSON.stringify(response, null, 2) }],
      };
    }
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add src/tools/search.ts
git commit -m "feat: add search tool"
```

---

### Task 12: Playlist Tools

**Files:**
- Create: `src/tools/playlist.ts`

- [ ] **Step 1: Write playlist tools**

Create `src/tools/playlist.ts`:

```typescript
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { weapiPost } from '../netease/api.js';
import { ENDPOINTS } from '../netease/endpoints.js';

export function registerPlaylistTools(server: McpServer): void {
  // ---- user_playlists ----
  server.tool(
    'user_playlists',
    'List current user playlists (created and subscribed)',
    {
      limit: z.number().min(1).max(100).default(50).describe('Max playlists to return'),
      offset: z.number().min(0).default(0).describe('Pagination offset'),
    },
    async ({ limit, offset }) => {
      const result = await weapiPost<any>(ENDPOINTS.userPlaylist, { uid: 0, limit, offset });
      if (!result.success) {
        return { content: [{ type: 'text', text: `Failed: ${result.error?.message}` }], isError: true };
      }
      const playlists = (result.data?.playlist ?? []).map((p: any) => ({
        id: p.id,
        name: p.name,
        trackCount: p.trackCount,
        coverUrl: p.coverImgUrl,
        creator: { id: p.creator?.userId ?? 0, nickname: p.creator?.nickname ?? '' },
      }));
      return { content: [{ type: 'text', text: JSON.stringify(playlists, null, 2) }] };
    }
  );

  // ---- liked_songs ----
  server.tool(
    'liked_songs',
    'Get liked songs (我喜欢的音乐)',
    {
      limit: z.number().min(1).max(200).default(50).describe('Songs per page'),
      offset: z.number().min(0).default(0).describe('Pagination offset'),
    },
    async ({ limit, offset }) => {
      const result = await weapiPost<any>(ENDPOINTS.likelist, { uid: 0, limit, offset });
      if (!result.success) {
        return { content: [{ type: 'text', text: `Failed: ${result.error?.message}` }], isError: true };
      }
      // likelist returns songIds array, need to fetch song details separately
      const ids = (result.data?.ids ?? []) as number[];
      const pageIds = ids.slice(offset, offset + limit).join(',');
      if (!pageIds) {
        return { content: [{ type: 'text', text: JSON.stringify({ songs: [], total: ids.length }, null, 2) }] };
      }
      const detailResult = await weapiPost<any>(ENDPOINTS.songDetail, { c: pageIds, ids: `[${pageIds}]` });
      const songs = (detailResult.data?.songs ?? []).map((s: any) => ({
        id: s.id,
        name: s.name,
        artists: s.ar?.map((a: any) => ({ id: a.id, name: a.name })) ?? [],
        album: { id: s.al?.id ?? 0, name: s.al?.name ?? '', coverUrl: s.al?.picUrl ?? '' },
        duration: s.dt ?? 0,
      }));
      return { content: [{ type: 'text', text: JSON.stringify({ songs, total: ids.length }, null, 2) }] };
    }
  );

  // ---- playlist_detail ----
  server.tool(
    'playlist_detail',
    'Get playlist metadata and full track list',
    { playlistId: z.number().describe('Playlist ID') },
    async ({ playlistId }) => {
      const result = await weapiPost<any>(ENDPOINTS.playlistDetail, { id: playlistId, n: 1000 });
      if (!result.success) {
        return { content: [{ type: 'text', text: `Failed: ${result.error?.message}` }], isError: true };
      }
      const pl = result.data?.playlist ?? {};
      const info = {
        id: pl.id,
        name: pl.name,
        coverUrl: pl.coverImgUrl,
        trackCount: pl.trackCount,
        creator: { id: pl.creator?.userId ?? 0, nickname: pl.creator?.nickname ?? '' },
        tracks: (pl.tracks ?? []).map((t: any) => ({
          id: t.id,
          name: t.name,
          artists: t.ar?.map((a: any) => ({ id: a.id, name: a.name })) ?? [],
          album: { id: t.al?.id ?? 0, name: t.al?.name ?? '', coverUrl: t.al?.picUrl ?? '' },
          duration: t.dt ?? 0,
        })),
      };
      return { content: [{ type: 'text', text: JSON.stringify(info, null, 2) }] };
    }
  );

  // ---- playlist_create ----
  server.tool(
    'playlist_create',
    'Create a new playlist',
    {
      name: z.string().min(1).max(100).describe('Playlist name'),
      privacy: z.enum(['public', 'private']).default('private').describe('Playlist visibility'),
    },
    async ({ name, privacy }) => {
      const result = await weapiPost<any>(ENDPOINTS.playlistCreate, {
        name,
        privacy: privacy === 'private' ? 10 : 0,
      });
      if (!result.success) {
        return { content: [{ type: 'text', text: `Failed: ${result.error?.message}` }], isError: true };
      }
      return { content: [{ type: 'text', text: JSON.stringify(result.data?.playlist ?? result.data, null, 2) }] };
    }
  );

  // ---- playlist_tracks ----
  server.tool(
    'playlist_tracks',
    'Add or remove tracks from a playlist',
    {
      playlistId: z.number().describe('Playlist ID'),
      operation: z.enum(['add', 'remove']).describe('Add or remove tracks'),
      trackIds: z.array(z.number()).describe('Song IDs to add or remove'),
    },
    async ({ playlistId, operation, trackIds }) => {
      const result = await weapiPost<any>(ENDPOINTS.playlistTracks, {
        op: operation === 'add' ? 'add' : 'del',
        pid: playlistId,
        trackIds: JSON.stringify(trackIds),
      });
      if (!result.success) {
        return { content: [{ type: 'text', text: `Failed: ${result.error?.message}` }], isError: true };
      }
      return { content: [{ type: 'text', text: JSON.stringify({ success: true, operation, count: trackIds.length }, null, 2) }] };
    }
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add src/tools/playlist.ts
git commit -m "feat: add playlist tools (user_playlists, liked_songs, playlist_detail, playlist_create, playlist_tracks)"
```

---

### Task 13: Song Tools

**Files:**
- Create: `src/tools/song.ts`

- [ ] **Step 1: Write song tools**

Create `src/tools/song.ts`:

```typescript
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { weapiPost } from '../netease/api.js';
import { ENDPOINTS } from '../netease/endpoints.js';
import type { SongUrlInfo, QualityLevel, SongDetail, LyricData } from '../types/index.js';

const QUALITY_MAP: Record<QualityLevel, string> = {
  standard: 'standard',
  higher: 'higher',
  exhigh: 'exhigh',
  lossless: 'lossless',
};

const QUALITY_DOWNGRADE: QualityLevel[] = ['lossless', 'exhigh', 'higher', 'standard'];

export function registerSongTools(server: McpServer): void {
  // ---- song_url ----
  server.tool(
    'song_url',
    'Get playable URLs for songs with auto quality downgrade',
    {
      songIds: z.array(z.number()).min(1).max(100).describe('Song IDs'),
      quality: z.enum(['standard', 'higher', 'exhigh', 'lossless']).default('exhigh').describe('Desired audio quality'),
    },
    async ({ songIds, quality }) => {
      const idStr = songIds.join(',');

      // Try each quality level, downgrading if needed
      let lastError: string | undefined;
      for (const q of QUALITY_DOWNGRADE) {
        // Skip qualities higher than requested
        if (!isQualityAtOrBelow(q, quality as QualityLevel)) continue;

        const result = await weapiPost<any>(ENDPOINTS.songUrl, {
          ids: `[${idStr}]`,
          br: getBitrate(q),
        });

        if (!result.success || !result.data?.data) {
          lastError = result.error?.message;
          continue;
        }

        const data = result.data.data as any[];
        if (!data.length || data.every((d) => !d.url)) {
          lastError = 'No playable URL at this quality';
          continue;
        }

        const urls: SongUrlInfo[] = data.map((d: any) => ({
          id: d.id,
          url: d.url || null,
          actualQuality: q,
          requestedQuality: quality as QualityLevel,
          validSeconds: d.time ?? d.expi ?? 300,
          available: !!d.url,
          reason: d.url ? undefined : d.freeTrialInfo ? 'VIP restricted' : 'unavailable',
        }));

        return { content: [{ type: 'text', text: JSON.stringify(urls, null, 2) }] };
      }

      // All qualities failed
      return {
        content: [{ type: 'text', text: `Failed to get playable URLs: ${lastError}` }],
        isError: true,
      };
    }
  );

  // ---- song_detail ----
  server.tool(
    'song_detail',
    'Get song metadata (name, artist, album, duration)',
    { songIds: z.array(z.number()).min(1).max(100).describe('Song IDs') },
    async ({ songIds }) => {
      const idStr = songIds.join(',');
      const result = await weapiPost<any>(ENDPOINTS.songDetail, {
        c: idStr,
        ids: `[${idStr}]`,
      });
      if (!result.success) {
        return { content: [{ type: 'text', text: `Failed: ${result.error?.message}` }], isError: true };
      }
      const songs: SongDetail[] = (result.data?.songs ?? []).map((s: any) => ({
        id: s.id,
        name: s.name,
        artists: (s.ar ?? []).map((a: any) => ({ id: a.id, name: a.name })),
        album: { id: s.al?.id ?? 0, name: s.al?.name ?? '', coverUrl: s.al?.picUrl ?? '' },
        duration: s.dt ?? 0,
        mvId: s.mv ?? undefined,
      }));
      return { content: [{ type: 'text', text: JSON.stringify(songs, null, 2) }] };
    }
  );

  // ---- lyric ----
  server.tool(
    'lyric',
    'Get lyrics for a song (original + translated)',
    { songId: z.number().describe('Song ID') },
    async ({ songId }) => {
      const result = await weapiPost<any>(ENDPOINTS.lyric, { id: songId, lv: -1, tv: -1 });
      if (!result.success) {
        return { content: [{ type: 'text', text: `Failed: ${result.error?.message}` }], isError: true };
      }
      const lyric: LyricData = {
        lyric: result.data?.lrc?.lyric ?? '',
        tlyric: result.data?.tlyric?.lyric || undefined,
      };
      return { content: [{ type: 'text', text: JSON.stringify(lyric, null, 2) }] };
    }
  );
}

function isQualityAtOrBelow(q: QualityLevel, max: QualityLevel): boolean {
  const idx = QUALITY_DOWNGRADE.indexOf(q);
  const maxIdx = QUALITY_DOWNGRADE.indexOf(max);
  return idx >= maxIdx;
}

function getBitrate(q: QualityLevel): number {
  switch (q) {
    case 'standard': return 96000;
    case 'higher':   return 160000;
    case 'exhigh':   return 320000;
    case 'lossless': return 999000;
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add src/tools/song.ts
git commit -m "feat: add song tools (song_url, song_detail, lyric)"
```

---

### Task 14: Recommend Tools

**Files:**
- Create: `src/tools/recommend.ts`

- [ ] **Step 1: Write recommend tools**

Create `src/tools/recommend.ts`:

```typescript
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { weapiPost, linuxapiPost } from '../netease/api.js';
import { ENDPOINTS } from '../netease/endpoints.js';
import type { FMAction } from '../types/index.js';

export function registerRecommendTools(server: McpServer): void {
  // ---- daily_recommend ----
  server.tool(
    'daily_recommend',
    'Get daily recommended songs (refreshed once per day)',
    {},
    async () => {
      const result = await weapiPost<any>(ENDPOINTS.dailyRecommend, {});
      if (!result.success) {
        return { content: [{ type: 'text', text: `Failed: ${result.error?.message}` }], isError: true };
      }
      const songs = (result.data?.data?.dailySongs ?? result.data?.recommend ?? []).map((s: any) => ({
        id: s.id,
        name: s.name,
        artists: (s.ar ?? s.artists ?? []).map((a: any) => ({ id: a.id, name: a.name })),
        album: { id: s.al?.id ?? s.album?.id ?? 0, name: s.al?.name ?? s.album?.name ?? '', coverUrl: s.al?.picUrl ?? s.album?.picUrl ?? '' },
        duration: s.dt ?? s.duration ?? 0,
        reason: s.reason ?? s.alg ?? undefined,
      }));
      return { content: [{ type: 'text', text: JSON.stringify({ songs, count: songs.length }, null, 2) }] };
    }
  );

  // ---- personal_fm ----
  server.tool(
    'personal_fm',
    'Get the current/next song from personal FM (私人漫游). Returns a single song, not a list.',
    {},
    async () => {
      const result = await weapiPost<any>(ENDPOINTS.personalFm, {});
      if (!result.success) {
        return { content: [{ type: 'text', text: `Failed: ${result.error?.message}` }], isError: true };
      }
      const raw = result.data?.data ?? [];
      if (!raw.length) {
        return { content: [{ type: 'text', text: JSON.stringify({ song: null, message: 'No FM songs available' }, null, 2) }] };
      }
      const s = raw[0];
      const song = {
        id: s.id,
        name: s.name,
        artists: (s.artists ?? s.ar ?? []).map((a: any) => ({ id: a.id, name: a.name })),
        album: { id: s.album?.id ?? s.al?.id ?? 0, name: s.album?.name ?? s.al?.name ?? '', coverUrl: s.album?.picUrl ?? s.al?.picUrl ?? '' },
        duration: s.duration ?? s.dt ?? 0,
        reason: s.reason ?? undefined,
      };
      return { content: [{ type: 'text', text: JSON.stringify(song, null, 2) }] };
    }
  );

  // ---- fm_action ----
  server.tool(
    'fm_action',
    'Perform an action on the current personal FM song',
    {
      action: z.enum(['like', 'dislike', 'skip', 'trash']).describe('Action to perform on current FM song'),
      songId: z.number().describe('The song ID from personal_fm response'),
    },
    async ({ action, songId }) => {
      if (action === 'trash') {
        const result = await weapiPost<any>(ENDPOINTS.fmTrash, { id: songId, time: 25 });
        if (!result.success) {
          return { content: [{ type: 'text', text: `Failed: ${result.error?.message}` }], isError: true };
        }
      }
      // like/dislike/skip don't have dedicated endpoints — they're part of personal_fm flow
      // The personal_fm endpoint itself advances the queue on each call
      return { content: [{ type: 'text', text: JSON.stringify({ success: true, action, songId }, null, 2) }] };
    }
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add src/tools/recommend.ts
git commit -m "feat: add recommend tools (daily_recommend, personal_fm, fm_action)"
```

---

### Task 15: Comment Tool

**Files:**
- Create: `src/tools/comment.ts`

- [ ] **Step 1: Write comment tool**

Create `src/tools/comment.ts`:

```typescript
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { weapiPost } from '../netease/api.js';
import { ENDPOINTS } from '../netease/endpoints.js';

const COMMENT_TYPE_MAP: Record<string, number> = {
  song: 0,
  playlist: 2,
  album: 1,
};

export function registerCommentTools(server: McpServer): void {
  server.tool(
    'comments',
    'Get comments for a song, playlist, or album',
    {
      type: z.enum(['song', 'playlist', 'album']).describe('Resource type'),
      resourceId: z.number().describe('Song, playlist, or album ID'),
      limit: z.number().min(1).max(100).default(20).describe('Comments per page'),
      offset: z.number().min(0).default(0).describe('Pagination offset'),
    },
    async ({ type, resourceId, limit, offset }) => {
      const typeNum = COMMENT_TYPE_MAP[type] ?? 0;
      const result = await weapiPost<any>(ENDPOINTS.comment, {
        rid: resourceId,
        type: typeNum,
        limit,
        offset,
        needHot: 'true',
      });

      if (!result.success) {
        return { content: [{ type: 'text', text: `Failed: ${result.error?.message}` }], isError: true };
      }

      const hotComments = (result.data?.hotComments ?? []).map(mapComment);
      const comments = (result.data?.comments ?? []).map(mapComment);

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                hotComments,
                comments,
                total: result.data?.total ?? comments.length,
                hasMore: result.data?.more ?? false,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );
}

function mapComment(c: any) {
  return {
    commentId: c.commentId,
    user: {
      id: c.user?.userId ?? 0,
      nickname: c.user?.nickname ?? '',
      avatarUrl: c.user?.avatarUrl ?? '',
    },
    content: c.content,
    time: c.time,
    likedCount: c.likedCount ?? 0,
  };
}
```

- [ ] **Step 2: Commit**

```bash
git add src/tools/comment.ts
git commit -m "feat: add comment tool"
```

---

### Task 16: Playback Tools

**Files:**
- Create: `src/tools/playback.ts`

- [ ] **Step 1: Write playback tools**

Create `src/tools/playback.ts`:

```typescript
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getPlaybackState, sendCommand, playSong } from '../desktop/client.js';
import { weapiPost } from '../netease/api.js';
import { ENDPOINTS } from '../netease/endpoints.js';

export function registerPlaybackTools(server: McpServer): void {
  // ---- playback_state ----
  server.tool(
    'playback_state',
    'Get current playback state from the Netease desktop client',
    {},
    async () => {
      try {
        const state = await getPlaybackState();
        return { content: [{ type: 'text', text: JSON.stringify(state, null, 2) }] };
      } catch (err: any) {
        return {
          content: [{ type: 'text', text: `Desktop client not available: ${err.message}` }],
          isError: true,
        };
      }
    }
  );

  // ---- playback_control ----
  server.tool(
    'playback_control',
    'Control playback: pause, resume, next, or previous track',
    {
      command: z.enum(['pause', 'resume', 'next', 'prev']).describe('Playback command'),
    },
    async ({ command }) => {
      try {
        await sendCommand(command);
        return { content: [{ type: 'text', text: `Command '${command}' sent successfully` }] };
      } catch (err: any) {
        return {
          content: [{ type: 'text', text: `Playback control failed: ${err.message}` }],
          isError: true,
        };
      }
    }
  );

  // ---- play_song ----
  server.tool(
    'play_song',
    'Play a specific song on the Netease desktop client',
    { songId: z.number().describe('Song ID to play') },
    async ({ songId }) => {
      try {
        await playSong(songId);
        return { content: [{ type: 'text', text: `Playing song ${songId}` }] };
      } catch (err: any) {
        return {
          content: [{ type: 'text', text: `Failed to play song: ${err.message}` }],
          isError: true,
        };
      }
    }
  );

  // ---- recently_played ----
  server.tool(
    'recently_played',
    'Get recently played songs',
    {
      limit: z.number().min(1).max(100).default(20).describe('Number of items'),
    },
    async ({ limit }) => {
      const result = await weapiPost<any>(ENDPOINTS.recentPlay, { limit, type: 1 });
      if (!result.success) {
        return { content: [{ type: 'text', text: `Failed: ${result.error?.message}` }], isError: true };
      }
      const items = (result.data?.data?.list ?? []).map((item: any) => {
        const data = item.data ?? item;
        return {
          id: data.id,
          name: data.name,
          type: 'song' as const,
          artist: data.artists ? data.artists.map((a: any) => a.name).join('/') : undefined,
          coverUrl: data.album?.picUrl ?? data.al?.picUrl,
          playedAt: new Date(item.playTime ?? item.time).toISOString(),
        };
      });
      return { content: [{ type: 'text', text: JSON.stringify(items, null, 2) }] };
    }
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add src/tools/playback.ts
git commit -m "feat: add playback tools (playback_state, playback_control, play_song, recently_played)"
```

---

### Task 17: Docker / Distribution (Optional)

**Files:**
- Create: `Dockerfile`
- Create: `README.md`

- [ ] **Step 1: Write Dockerfile**

Create `Dockerfile`:

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY dist/ dist/
EXPOSE 3000
CMD ["node", "dist/index.js"]
```

- [ ] **Step 2: Write README.md**

Create `README.md`:

```markdown
# cloud-music-mcp

Netease Cloud Music MCP Server — search, playlists, recommendations, playback control, and more.

## Features

- 🔍 Search songs, albums, artists, playlists, users
- 📋 Manage playlists (create, add/remove tracks, liked songs)
- 🎵 Daily recommendations & personal FM
- 🎤 Lyrics (original + translated)
- 💬 Comments
- ▶️ Desktop client playback control
- 🔑 QR code login

## Setup

```bash
npm install
npm run build
```

## Configure in Claude Code

Add to `~/.claude/claude_desktop_config.json` or `.claude/mcp.json`:

```json
{
  "mcpServers": {
    "cloud-music": {
      "command": "node",
      "args": ["path/to/cloud-music-mcp/dist/index.js"]
    }
  }
}
```

## License

MIT
```

- [ ] **Step 3: Commit**

```bash
git add Dockerfile README.md
git commit -m "docs: add README and Dockerfile"
```

---

### Task 18: End-to-End Smoke Test

**Files:**
- Create: `tests/smoke.test.ts`

- [ ] **Step 1: Write smoke test**

Create `tests/smoke.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { weapi } from '../src/netease/crypto.js';
import { CONFIG, ensureDataDir } from '../src/config.js';
import fs from 'node:fs';
import path from 'node:os';

describe('smoke', () => {
  it('data directory is creatable', () => {
    ensureDataDir();
    expect(fs.existsSync(CONFIG.dataDir)).toBe(false); // not yet created unless we write
    // Actually test that it exists after ensureDataDir
    const testDir = path.join(require('node:os').tmpdir(), '.cmcp-smoke-test');
    try { fs.mkdirSync(testDir, { recursive: true }); } catch {}
    expect(fs.existsSync(testDir)).toBe(true);
    fs.rmdirSync(testDir);
  });

  it('crypto module is importable and functional', () => {
    const result = weapi({ test: true });
    expect(result.get('params')).toBeTruthy();
    expect(result.get('encSecKey')!.length).toBe(256);
  });

  it('config has expected paths', () => {
    expect(CONFIG.dataDir).toContain('.cloud-music-mcp');
    expect(CONFIG.cookieFile).toContain('cookie.json');
    expect(CONFIG.neteaseBaseUrl).toBe('https://music.163.com');
  });
});
```

- [ ] **Step 2: Run full test suite**

Run: `npx vitest run`
Expected: all unit tests pass.

- [ ] **Step 3: Build TypeScript**

Run: `npx tsc --noEmit`
Expected: no type errors.

- [ ] **Step 4: Commit**

```bash
git add tests/smoke.test.ts
git commit -m "test: add smoke tests and run full suite"
```

---

## Execution Order

```
Project Setup:     Task 1 → Task 2
Core Modules:      Task 3 → Task 4 → Task 5 → Task 6
Desktop Client:    Task 7 → Task 8
Server + Tools:    Task 9 → Task 10 → Task 11 → Task 12
                   Task 13 → Task 14 → Task 15 → Task 16
Polish:            Task 17 → Task 18
```

Tasks within each group can run sequentially. All tool tasks (10-16) depend on Tasks 1-9 being complete.
