import http from 'node:http';
import { detectPort } from './detector.js';
import type { PlaybackState, PlaybackCommand } from '../types/index.js';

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
            reject(
              new Error(
                `Failed to parse desktop client response: ${body.slice(0, 200)}`,
              ),
            );
          }
        });
      },
    );
    req.on('error', (err) =>
      reject(new Error(`Desktop client error: ${err.message}`)),
    );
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
        ? {
            id: data.track.id,
            name: data.track.name,
            artist: data.track.artist,
          }
        : undefined,
      progress: data.progress ?? 0,
      duration: data.duration ?? 0,
      volume: data.volume ?? 0,
    };
  } catch (err: unknown) {
    const msg = (err as Error).message;
    if (msg === 'DESKTOP_CLIENT_NOT_FOUND') {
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
