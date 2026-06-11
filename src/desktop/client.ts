import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { playPause, next as mediaNext, prev as mediaPrev } from './mediakeys.js';
import { songDetail } from '../netease/api.js';
import type { PlaybackState, PlaybackCommand } from '../types/index.js';

// ---- current track tracking ----
let currentTrack: { id: number; name: string; artist: string } | null = null;
let currentProgress = 0;
let currentDuration = 0;

// ---- Desktop client helpers ----
function isDesktopClientRunning(): boolean {
  if (process.platform !== 'win32') return false;
  try {
    const result = execSync(
      'powershell -NoProfile -Command "(Get-Process cloudmusic -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne [IntPtr]::Zero }).Id"',
      { encoding: 'utf-8', timeout: 5000, windowsHide: true },
    ).trim();
    return result.length > 0;
  } catch {
    return false;
  }
}

function getDesktopClientWindowTitle(): string | null {
  try {
    // Write to temp file to preserve UTF-8 (PowerShell stdout defaults to system codepage)
    const tmpFile = path.join(os.tmpdir(), `cmcp_title_${Date.now()}.txt`);
    execSync(
      `powershell -NoProfile -Command "[Console]::OutputEncoding=[Text.Encoding]::UTF8;(Get-Process cloudmusic -ErrorAction SilentlyContinue|Where-Object{$_.MainWindowHandle -ne [IntPtr]::Zero}|Select-Object -First 1).MainWindowTitle|Out-File -Encoding utf8 '${tmpFile}'"`,
      { timeout: 5000, windowsHide: true },
    );
    const title = fs.readFileSync(tmpFile, 'utf-8').trim();
    try { fs.unlinkSync(tmpFile); } catch {}
    return title || null;
  } catch {
    return null;
  }
}

/**
 * Build an orpheus:// protocol URL with base64-encoded JSON payload.
 * Format discovered from @SpongeBaby-124/CloudMusic_Auto_Player.
 *
 * JSON payload: {"type":"song","id":"<songId>","cmd":"play"}
 * → base64 encode → orpheus://<base64>
 */
function buildOrpheusUrl(type: string, id: string, cmd: string): string {
  const payload = JSON.stringify({ type, id, cmd });
  const encoded = Buffer.from(payload, 'utf-8').toString('base64');
  return `orpheus://${encoded}`;
}

function launchOrpheusUrl(url: string): void {
  execSync(`cmd /c start "" "${url}"`, {
    timeout: 5000,
    stdio: 'ignore',
    windowsHide: true,
  });

  // Minimize Netease window so it doesn't steal focus
  const psScript = `
$proc = Get-Process cloudmusic -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne [IntPtr]::Zero } | Select-Object -First 1
if ($proc) {
  Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public class NCMin {
    [DllImport("user32.dll")]
    public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
}
'@
  Start-Sleep -Milliseconds 600
  [NCMin]::ShowWindow($proc.MainWindowHandle, 6)
}
`;
  const tmpFile = path.join(os.tmpdir(), `cmcp_min_${Date.now()}.ps1`);
  fs.writeFileSync(tmpFile, psScript, 'utf-8');
  try {
    execSync(
      `powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "${tmpFile}"`,
      { timeout: 5000, stdio: 'ignore', windowsHide: true },
    );
  } finally {
    try { fs.unlinkSync(tmpFile); } catch {}
  }
}

// ---- Playback control (global media keys) ----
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

// ---- Play song via orpheus protocol → desktop client ----
export async function playSong(songId: number): Promise<{
  songName: string;
  method: 'orpheus';
}> {
  // Get song info from API
  const detail = await songDetail({ ids: String(songId) });
  if (!detail.success || !detail.data?.songs?.length) {
    throw new Error(`Song ${songId} not found`);
  }
  const song = detail.data.songs[0];
  const songName = `${song.name} - ${(song.ar || []).map((a: any) => a.name).join('/')}`;

  // Check if desktop client is running
  if (!isDesktopClientRunning()) {
    throw new Error(
      'Netease Cloud Music is not running. Please start it first.',
    );
  }

  // Build orpheus URL and launch
  const orpheusUrl = buildOrpheusUrl('song', String(songId), 'play');
  launchOrpheusUrl(orpheusUrl);

  currentTrack = {
    id: song.id,
    name: song.name,
    artist: (song.ar || []).map((a: any) => a.name).join('/'),
  };
  currentDuration = song.dt || 0;
  currentProgress = 0;

  return { songName, method: 'orpheus' };
}

// ---- Playback state ----
export async function getPlaybackState(): Promise<PlaybackState> {
  try {
    const running = isDesktopClientRunning();
    if (!running) {
      return { playing: false, progress: 0, duration: 0, volume: 0 };
    }

    const title = getDesktopClientWindowTitle();
    // Parse window title "songName - artistName" if available
    let song = currentTrack ?? undefined;
    if (title && title !== '网易云音乐') {
      const parts = title.split(' - ');
      if (parts.length >= 2) {
        song = {
          id: currentTrack?.id ?? 0,
          name: parts.slice(0, -1).join(' - '),
          artist: parts[parts.length - 1],
        };
      }
    }

    return {
      playing: true,
      song,
      progress: currentProgress,
      duration: currentDuration,
      volume: 0,
    };
  } catch {}

  return { playing: false, progress: 0, duration: 0, volume: 0 };
}
