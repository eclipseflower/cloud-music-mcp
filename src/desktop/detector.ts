import { execSync } from 'node:child_process';
import http from 'node:http';

/**
 * Auto-detect Netease Cloud Music desktop client local port.
 *
 * Strategy A (Windows): Use PowerShell to find cloudmusic.exe PID, then netstat to get port.
 * Strategy B (cross-platform): Scan known port range.
 */
export async function detectPort(): Promise<number | null> {
  // Strategy A: Find process PID then extract listening port
  const port = detectByPS();
  if (port) {
    const ok = await probePort(port);
    if (ok) return port;
  }

  // Strategy B: scan common ports (including the one we discovered: 20017)
  const commonPorts = [20017, 51234, 51235, 51236, 51237, 51238];
  for (const p of commonPorts) {
    if (await probePort(p)) return p;
  }

  return null;
}

function detectByPS(): number | null {
  try {
    // Use PowerShell to get PID of cloudmusic.exe
    const pidResult = execSync(
      'powershell -NoProfile -Command "(Get-Process -Name cloudmusic -ErrorAction SilentlyContinue).Id"',
      { encoding: 'utf-8', timeout: 5000 },
    ).trim();

    if (!pidResult) return null;

    // Get the first PID (there may be multiple)
    const pid = pidResult.split(/[\r\n]+/)[0].trim();
    if (!pid) return null;

    // Use netstat to find the listening port for this PID
    const netstatOut = execSync(`netstat -ano`, {
      encoding: 'utf-8',
      timeout: 3000,
    });

    const regex = new RegExp(
      `127\\.0\\.0\\.1:(\\d+)\\s+\\S+\\s+LISTENING\\s+${pid}\\b`,
    );
    const match = netstatOut.match(regex);
    if (match) {
      return parseInt(match[1], 10);
    }

    return null;
  } catch {
    return null;
  }
}

function probePort(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: '/',
        method: 'GET',
        timeout: 1500,
      },
      (res) => {
        // The desktop client returns 404 on GET /, which confirms it's there
        resolve(res.statusCode !== undefined);
      },
    );
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      // Timeout is also a sign the server is there (just doesn't respond to GET)
      resolve(true);
    });
    req.end();
  });
}
