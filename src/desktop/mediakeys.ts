import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

/**
 * Media key simulation for Windows via PowerShell + Win32 keybd_event.
 *
 * Sends global media keys that any media player (including Netease Cloud Music)
 * responds to. This is the fallback when the desktop client's HTTP API is unreachable.
 */

const VK_MEDIA_PLAY_PAUSE = 0xb3;
const VK_MEDIA_NEXT_TRACK = 0xb0;
const VK_MEDIA_PREV_TRACK = 0xb1;

function sendMediaKey(vkCode: number): void {
  // Write a temp PowerShell script to avoid quote-escaping issues
  const psScript = `
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public class MediaKeySender {
    [DllImport("user32.dll")]
    public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
}
'@
[MediaKeySender]::keybd_event(${vkCode}, 0, 0, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 50
[MediaKeySender]::keybd_event(${vkCode}, 0, 2, [UIntPtr]::Zero)
`;
  const tmpFile = path.join(os.tmpdir(), `cmcp_mediakey_${Date.now()}.ps1`);
  fs.writeFileSync(tmpFile, psScript, 'utf-8');

  try {
    execSync(
      `powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "${tmpFile}"`,
      { timeout: 5000, stdio: 'ignore', windowsHide: true },
    );
  } finally {
    // Clean up temp file
    try { fs.unlinkSync(tmpFile); } catch {}
  }
}

export function playPause(): void {
  sendMediaKey(VK_MEDIA_PLAY_PAUSE);
}

export function next(): void {
  sendMediaKey(VK_MEDIA_NEXT_TRACK);
}

export function prev(): void {
  sendMediaKey(VK_MEDIA_PREV_TRACK);
}
