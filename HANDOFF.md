# Handoff: Netease Cloud Music MCP Server

**Date:** 2026-06-10 (session 2)
**Project:** `H:\cloud-music-mcp`
**Status:** Build passes, 20/20 tests pass. Desktop reconnaissance done. Ready for MCP registration & first-use testing.

---

## Session 2 Progress

### Completed
- **Build & test verification**: `tsc` clean, `vitest` 20/20 passing
- **MCP SDK API verification**: `server.tool(name, description, paramsSchema, cb)` signatures match `@modelcontextprotocol/sdk` v1.x
- **Desktop client reconnaissance**: Confirmed client is CEF-based (not Electron), port 20017 found. HTTP API behaves unexpectedly — GET `/player` times out, POST returns 405 for all paths. Protocol is undocumented and compiled into native DLLs.
- **Media key fallback**: Added `src/desktop/mediakeys.ts` using Win32 `keybd_event` for Play/Pause/Next/Prev. Updated `src/desktop/client.ts` to try HTTP first, fall back to media keys.
- **Server starts**: `[cloud-music-mcp] Server started` confirmed

### Desktop Reconnaissance Summary

| Item | Finding |
|------|---------|
| Client process | `cloudmusic.exe` (3 PIDs: 664, 23000, 93212) |
| Framework | CEF (Chromium Embedded Framework), not Electron |
| Install path | `C:\Softwares\NetEase\CloudMusic` |
| Listening port | `127.0.0.1:20017` (TCP) |
| GET / | HTTP 404 (server confirmed) |
| GET /player | Timeout (connection held, no response) |
| POST /player, /play, /pause, etc. | HTTP 405 |
| WS upgrade | No response |
| Source code | Compiled into DLLs (`cloudmusic.dll`, `libcef.dll`, etc.) |

**Conclusion**: The desktop client's local HTTP API is undocumented and behaves non-standard. The media key fallback (Win32 `keybd_event`) provides reliable playback control for Pause/Resume/Next/Prev.

### Files Changed
- `src/desktop/mediakeys.ts` — NEW: media key simulation via PowerShell/Win32
- `src/desktop/client.ts` — UPDATED: HTTP-first with media key fallback

---

## What Remains

### 1. MCP Registration & First-Run Test (NEXT STEP)

Register the server in Claude Code MCP config and test:

```json
// Add to ~/.claude/mcp.json or ./.claude/mcp.json:
{
  "mcpServers": {
    "cloud-music": {
      "command": "node",
      "args": ["H:\\cloud-music-mcp\\dist\\index.js"]
    }
  }
}
```

Then test:
- `login_status` → expect `{ loggedIn: false }`
- `qr_login` → should generate QR image and open it
- `check_login` → poll with key from qr_login
- `search`, `daily_recommend`, etc.

### 2. Potential Issues (from original handoff)

| Issue | Where | Status |
|-------|-------|--------|
| MCP SDK API mismatch | `src/index.ts`, all tools | ✅ Verified compatible |
| Zod import | all tools | ✅ No issue — `zod` is a direct dependency |
| Desktop protocol wrong | `src/desktop/client.ts` | ⚠️ Confirmed wrong, added media key fallback |
| `personal_fm` cookie flow | `src/tools/recommend.ts` | ❓ Needs real-login test |
| `check_login` cookie parsing | `src/tools/login.ts` | ❓ `code: 803` response format needs verification |

### 3. Future Enhancements

- FM like/dislike/skip actions (currently only `trash` is wired)
- Investigate the desktop client's remote control protocol more deeply (e.g., capture traffic from the "手机遥控" mobile remote feature)
- Add media key state detection (currently can't read playback state from desktop)
- Browser extension for web-player state

---

## Project Structure

```
src/
├── index.ts              # MCP server entry point
├── config.ts             # Config paths, data dir
├── types/index.ts        # Shared TypeScript types
├── netease/
│   ├── api.ts            # Axios client with weapi/linuxapi
│   ├── crypto.ts         # weapi + linuxapi AES/RSA crypto
│   ├── cookie.ts         # Cookie file persistence
│   ├── endpoints.ts      # API endpoint URLs
│   └── errors.ts         # Error code mapping
├── desktop/
│   ├── client.ts         # HTTP client + media key fallback
│   ├── detector.ts       # Port detection (netstat)
│   └── mediakeys.ts      # Win32 media key simulation
└── tools/
    ├── login.ts          # login_status, qr_login, check_login
    ├── search.ts         # search
    ├── playlist.ts       # user_playlists, liked_songs, playlist_detail, playlist_create, playlist_tracks
    ├── recommend.ts      # daily_recommend, personal_fm, fm_action
    ├── song.ts           # song_url, song_detail, lyric
    ├── playback.ts       # playback_state, playback_control, play_song, recently_played
    └── comment.ts        # comments

tests/
├── smoke.test.ts         # 5 tests
├── crypto.test.ts        # 4 tests
├── cookie.test.ts        # 3 tests
└── errors.test.ts        # 8 tests
```
