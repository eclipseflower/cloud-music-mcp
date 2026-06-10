import { execSync, spawn, type ChildProcess } from 'node:child_process';
import { detectPort } from './detector.js';
import { playPause, next as mediaNext, prev as mediaPrev } from './mediakeys.js';
import { songUrlV1, songDetail } from '../netease/api.js';
import type { PlaybackState, PlaybackCommand } from '../types/index.js';

// ---- mpv process management ----
let mpvProcess: ChildProcess | null = null;
let currentTrack: { id: number; name: string; artist: string } | null = null;
let currentProgress = 0;
let currentDuration = 0;

function findMpv(): boolean {
  if (mpvProcess && mpvProcess.exitCode === null) return true;
  mpvProcess = null;
  return false;
}

function killMpv(): void {
  if (mpvProcess) {
    try { mpvProcess.kill(); } catch {}
    mpvProcess = null;
  }
  // Also kill any orphan mpv processes
  try {
    if (process.platform === 'win32') {
      execSync('taskkill /f /im mpv.exe 2>nul', { stdio: 'ignore' });
    }
  } catch {}
}

// ---- Playback control (media keys, works with any media player) ----
export async function sendCommand(command: PlaybackCommand): Promise<void> {
  switch (command) {
    case 'pause':
    case 'resume':
      playPause();
      break;
    case 'next':
      mediaNext();
      break;
    case 'prev':
      mediaPrev();
      break;
  }
}

// ---- Play song via mpv ----
export async function playSong(songId: number): Promise<{
  songName: string;
  method: 'mpv' | 'desktop';
}> {
  // Get song info
  const detail = await songDetail({ ids: String(songId) });
  if (!detail.success || !detail.data?.songs?.length) {
    throw new Error(`Song ${songId} not found`);
  }
  const song = detail.data.songs[0];
  const songName = `${song.name} - ${(song.ar || []).map((a: any) => a.name).join('/')}`;

  // Get playable URL
  const urlResult = await songUrlV1({ id: String(songId), level: 'exhigh' });
  if (!urlResult.success || !urlResult.data) {
    throw new Error(`No playable URL for ${songName}: ${urlResult.error?.message || 'unavailable'}`);
  }

  const urlData = Array.isArray(urlResult.data) ? urlResult.data : (urlResult.data as any).data;
  const urlItem = Array.isArray(urlData) ? urlData[0] : null;
  const playUrl = urlItem?.url;

  if (!playUrl) {
    throw new Error(`${songName} is not playable (may require VIP or is unavailable)`);
  }

  // Kill existing mpv and start new one
  killMpv();

  // Spawn mpv in background
  mpvProcess = spawn('mpv', [
    '--no-video',
    '--really-quiet',
    '--input-ipc-server=\\\\.\\pipe\\cmcp-mpv',
    playUrl,
  ], {
    detached: true,
    stdio: 'ignore',
  });
  mpvProcess.unref();

  currentTrack = {
    id: song.id,
    name: song.name,
    artist: (song.ar || []).map((a: any) => a.name).join('/'),
  };
  currentDuration = song.dt || 0;
  currentProgress = 0;

  return { songName, method: 'mpv' };
}

// ---- Playback state ----
export async function getPlaybackState(): Promise<PlaybackState> {
  const mpvAlive = findMpv();

  if (mpvAlive && currentTrack) {
    return {
      playing: true,
      song: currentTrack,
      progress: currentProgress,
      duration: currentDuration,
      volume: 0,
    };
  }

  // Fallback: try desktop client
  try {
    const port = await detectPort();
    if (port) {
      // Desktop client is running but we can't read state
      return {
        playing: true, // assume playing since client is running
        progress: 0,
        duration: 0,
        volume: 0,
      };
    }
  } catch {}

  return {
    playing: false,
    progress: 0,
    duration: 0,
    volume: 0,
  };
}
