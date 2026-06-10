import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';

const HOME = os.homedir();
const DATA_DIR = path.join(HOME, '.cloud-music-mcp');

export const CONFIG = {
  dataDir: DATA_DIR,
  cookieFile: path.join(DATA_DIR, 'cookie.json'),
  qrcodeFile: path.join(DATA_DIR, 'qrcode.png'),
  neteaseBaseUrl: 'https://music.163.com',
  desktopPortRange: { start: 10000, end: 65535 },
  requestTimeout: 10000,
} as const;

export function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}
