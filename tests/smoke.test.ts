import { describe, it, expect } from 'vitest';
import { weapi } from '../src/netease/crypto.js';
import { CONFIG, ensureDataDir } from '../src/config.js';
import { mapNeteaseError } from '../src/netease/errors.js';
import { mergeCookies } from '../src/netease/api.js';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

describe('smoke', () => {
  it('data directory is creatable', () => {
    const testDir = path.join(os.tmpdir(), '.cmcp-smoke-test');
    try {
      fs.mkdirSync(testDir, { recursive: true });
    } catch {}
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

  it('error mapper works', () => {
    expect(mapNeteaseError({ code: 200 })).toBeNull();
    expect(mapNeteaseError({ code: -2 })!.code).toBe('AUTH_REQUIRED');
  });

  it('cookie merge works', () => {
    const merged = mergeCookies('a=1; b=2', 'b=3; c=4');
    expect(merged).toContain('a=1');
    expect(merged).toContain('b=3');
    expect(merged).toContain('c=4');
  });
});
