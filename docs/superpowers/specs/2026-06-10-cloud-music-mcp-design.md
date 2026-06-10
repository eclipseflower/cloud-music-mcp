# 网易云音乐 MCP Server — Design Spec

**Date:** 2026-06-10
**Status:** Approved
**Author:** Claude Code + hzwuyong1
**Target:** Single-process MCP server providing Netease Cloud Music capabilities to AI assistants.

---

## 1. Purpose & Scope

A TypeScript MCP server that exposes Netease Cloud Music functionality to Claude (or any MCP-compatible AI). The user's primary use case is a **personal music assistant** — search for music, manage playlists, get recommendations, control playback on the desktop client, and browse comments.

The server runs as a single process on the user's machine, talks to the Netease Cloud Music API via embedded crypto/request modules (adapted from the community-maintained `NeteaseCloudMusicApi`), and communicates with the Netease desktop client's local HTTP port for playback control.

### Out of scope (v1)

- Browser extension for web-player playback state
- Social features (follow/unfollow, private messages, artist subscriptions)
- Upload/creation features (upload songs, submit comments/lyrics)

---

## 2. Architecture

```
┌─────────────────────────────────────────┐
│              Claude / AI                │
└─────────────────┬───────────────────────┘
                  │ MCP Protocol (stdio)
┌─────────────────▼───────────────────────┐
│           MCP Server (单进程)            │
│  ┌──────────────┐  ┌──────────────────┐ │
│  │ 网易云API模块  │  │ 桌面客户端API模块  │ │
│  │ - 加密/解密   │  │ - 播放状态获取    │ │
│  │ - 请求构造    │  │ - 播放控制操作    │ │
│  │ - Cookie管理  │  │ - 端口自动检测    │ │
│  │ - 登录态维护  │  │                  │ │
│  └──────┬───────┘  └────────┬─────────┘ │
│         │                   │           │
│         │ HTTP              │ HTTP      │
│         ▼                   ▼           │
│   music.163.com     127.0.0.1:PORT     │
└─────────────────────────────────────────┘

State file: ~/.cloud-music-mcp/
  ├── config.json     # 用户配置
  └── cookie.json     # 登录凭证
```

### 2.1 Module: Netease API

Adapts the crypto and request-building logic from `Binaryify/NeteaseCloudMusicApi`. No subprocess — the code is imported directly.

**Responsibilities:**
- Encrypt request bodies (weapi, linuxapi) with the correct AES/RSA params
- Attach cookies and headers
- Send HTTP requests to `music.163.com` endpoints
- Decrypt responses where needed
- Maintain cookie jar (load from file on startup, persist on change)

**Key design decisions:**
- **No forked process.** The Binaryify project is a standalone HTTP server; we pull in only the `module/` and `util/` modules, not the Express server.
- **Cookie state is a file.** Avoids needing an in-memory store that breaks on restart.
- **API errors returned as structured MCP errors**, not raw HTTP bodies.

### 2.2 Module: Desktop Client API

Talks to the Netease Cloud Music desktop client's local service. **⚠️ Subject to reconnaissance** — the exact protocol (HTTP REST vs WebSocket vs IPC) needs to be verified by probing the running client before implementation. References: scan open-source projects (e.g., `listenz` on GitHub) for known protocol details.

**Responsibilities:**
- Auto-detect the desktop client's local port (scan known port ranges)
- Poll current playback state (`/player`)
- Send playback commands (`/player/pause`, `/player/next`, `/player/prev`, `/player/play`)
- Send play-song command with song ID

**Key design decisions:**
- **Port auto-detection.** The desktop client listens on a dynamic port. We scan known ranges on startup and cache the port.
- **Graceful degradation.** If the desktop client isn't running, playback tools return a clear error instead of crashing — the rest of the MCP tools still work.
- **No persistent connection.** Stateless HTTP polling; no WebSocket or long-poll.

---

## 3. MCP Tool Definitions

### 3.1 Login

| Tool | Description |
|------|-------------|
| `login_status` | Check current login state. Returns `{ logged_in: boolean, user?: { nickname, avatar_url, uid } }`. Reads from cookie file, verifies cookie freshness. |
| `qr_login` | Generate a QR code PNG, save to `~/.cloud-music-mcp/qrcode.png`, and auto-open it with the system image viewer. Returns `{ qr_key, qr_image_path }`. |
| `check_login` | Poll login status for the given qr_key. Returns `{ status: "pending" \| "success" \| "expired" \| "cancelled", user? }`. On success, persists cookie to file. |

**Flow:** Claude first calls `login_status` → if not logged in → `qr_login` → user scans QR → `check_login` → cookie persisted → ready to use.

### 3.2 Search

| Tool | Description |
|------|-------------|
| `search` | Unified search. Params: `keywords`, `type` (song/album/artist/playlist/user), `limit`, `offset`. Returns typed result list. |

### 3.3 Playlists

| Tool | Description |
|------|-------------|
| `user_playlists` | List current user's playlists (created + subscribed). Returns `[{ id, name, track_count, cover_url, owner }]`. |
| `liked_songs` | Get the "我喜欢" (liked songs) list. Supports pagination via `offset`/`limit` — this list can be very large. |
| `playlist_detail` | Get playlist metadata + full track list. Params: `playlist_id`. |
| `playlist_create` | Create a new playlist. Params: `name`, `privacy` (public/private). |
| `playlist_tracks` | Add or remove tracks from a playlist. Params: `playlist_id`, `operation` (add/remove), `track_ids`. |

### 3.4 Recommendations

| Tool | Description |
|------|-------------|
| `daily_recommend` | Get daily recommended songs (requires login). Returns a list of songs refreshed once per day. |
| `personal_fm` | Get the current/next song from the personal FM stream. Returns a **single** song, not a list — the FM queue is stateful and server-driven. |
| `fm_action` | Interact with the current FM song: `like` / `dislike` / `skip` / `trash` (ban artist/song). Affects future recommendations. |

### 3.5 Songs

| Tool | Description |
|------|-------------|
| `song_url` | Get playable URL(s) for given song ID(s). Params: `song_ids[]`, `quality` (standard/higher/exhigh/lossless). Returns for each song: `{ url, actual_quality, requested_quality, valid_seconds, available, reason? }`. Auto-downgrades quality when the requested level is unavailable (e.g. VIP-only). Copyright-restricted songs return `{ available: false, reason: "copyright_restricted" }`. |
| `song_detail` | Get song metadata: name, artists, album, duration, cover. Params: `song_ids[]`. |
| `lyric` | Get lyrics (original + translated). Params: `song_id`. |

### 3.6 Playback Control (Desktop Client)

| Tool | Description |
|------|-------------|
| `playback_state` | Get current playback info: song name, artist, progress (seconds), duration, playing/paused, volume. |
| `playback_control` | Send command: pause / resume / next / prev. |
| `play_song` | Play a specific song by ID (queues it in the desktop client). |
| `recently_played` | Get recent listening history. Params: `type` (song/playlist/album), `limit`. Returns time-ordered list with timestamps. |

### 3.7 Comments

| Tool | Description |
|------|-------------|
| `comments` | Get comments for a resource. Params: `type` (song/playlist/album), `resource_id`, `limit`, `offset`. |

---

## 4. Data Flow — Key Scenarios

### 4.1 "放一首周杰伦的晴天"

1. Claude calls `search({ keywords: "周杰伦 晴天", type: "song", limit: 5 })`
2. User picks the correct song (or auto-pick if #1 matches)
3. Claude calls `play_song({ song_id: 186016 })`
4. MCP Server → desktop client local API → song starts playing

### 4.2 "现在在播什么？"

1. Claude calls `playback_state()`
2. MCP Server → `GET http://127.0.0.1:{port}/player` → parse JSON
3. Returns `{ song: "晴天", artist: "周杰伦", progress: 72, duration: 269, status: "playing" }`

### 4.3 "帮我推荐几首歌"

1. Claude calls `daily_recommend()` or `personal_fm()`
2. MCP Server → Netease API with stored cookie → parse response
3. Returns song list with names, artists, IDs

---

## 5. Project Structure

```
cloud-music-mcp/
├── src/
│   ├── index.ts              # Entry point, MCP server setup
│   ├── mcp/
│   │   ├── tools/            # One file per tool category
│   │   │   ├── login.ts           # login_status, qr_login, check_login
│   │   │   ├── search.ts
│   │   │   ├── playlist.ts
│   │   │   ├── recommend.ts
│   │   │   ├── song.ts
│   │   │   ├── playback.ts
│   │   │   └── comment.ts
│   │   └── index.ts          # Register all tools
│   ├── netease/
│   │   ├── api.ts            # Core API client (encrypt, request, parse)
│   │   ├── crypto.ts         # weapi/linuxapi crypto
│   │   ├── cookie.ts         # Cookie store & persistence
│   │   ├── errors.ts         # Netease error code → MCP error mapping
│   │   └── endpoints.ts      # API endpoint definitions
│   ├── desktop/
│   │   ├── client.ts         # Desktop client HTTP client
│   │   └── port-detector.ts  # Auto-detect local port
│   ├── types/
│   │   └── index.ts          # Shared TypeScript types
│   └── config.ts             # Configuration & path resolution
├── tests/
│   └── ...
├── package.json
├── tsconfig.json
└── README.md
```

---

## 6. Error Handling

### 6.1 Netease API Error Code Mapping

| Netease Code | Meaning | Mapped Error |
|--------------|---------|--------------|
| -2 | Not logged in / cookie expired | `AUTH_REQUIRED` |
| -460 | Copyright restricted | `COPYRIGHT_RESTRICTED` |
| 301 | Phone verification needed | `PHONE_VERIFICATION_NEEDED` |
| -105 | Rate limited | `RATE_LIMITED` |
| Other/unknown | — | Passthrough with code + message |

All API responses pass through `src/netease/errors.ts` for mapping before reaching the MCP layer. Claude can react appropriately to each error type (e.g., `AUTH_REQUIRED` → guide user to re-login).

### 6.2 General Error Handling

- **Network errors** → retry once, then return structured error to Claude
- **Auth errors** (cookie expired) → return clear message suggesting re-login
- **Desktop client not running** → `playback_state`, `playback_control`, `play_song` return `{ error: "DESKTOP_CLIENT_NOT_FOUND", message: "..." }`
- **API rate limits** → return error with retry-after hint
- **All errors use MCP error format** so Claude can react appropriately

---

## 7. Security Considerations

- Cookie stored in plain JSON at `~/.cloud-music-mcp/cookie.json`. This is acceptable for a local personal tool; the user's home directory is already permission-protected.
- No secrets in logs. Cookie values are redacted from any logging output.
- No data exfiltration — all requests go to `music.163.com` or localhost.

---

## 8. Testing Strategy

- **Unit tests** for crypto module (known inputs → expected outputs)
- **Integration tests** for API module (mock HTTP responses)
- **E2E smoke tests** for MCP tools (require logged-in state, run manually)
- Desktop client module is inherently hard to unit-test; test manually with a running client.

---

## 9. Dependencies

- `@modelcontextprotocol/sdk` — MCP server framework
- `axios` — HTTP client
- `big-integer` / `buffer` — cryptographic operations from Netease API
- `typescript` — dev
- `vitest` — testing
- `tsx` — dev runner
