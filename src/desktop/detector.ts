import { execSync } from 'node:child_process';
import http from 'node:http';

/**
 * Auto-detect Netease Cloud Music desktop client local port.
 *
 * Strategy A: Use netstat to find cloudmusic.exe process port (fast, Windows).
 * Strategy B: Scan common port range (cross-platform fallback).
 */
export async function detectPort(): Promise<number | null> {
  // Strategy A: netstat
  const port = detectByNetstat();
  if (port) {
    const ok = await probePort(port);
    if (ok) return port;
  }

  // Strategy B: scan common ports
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
      const lower = line.toLowerCase();
      if (lower.includes('cloudmusic') || lower.includes('cloud music')) {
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
      },
    );
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
    req.end();
  });
}
