# cloud-music-mcp

Netease Cloud Music MCP Server — search, playlists, recommendations, playback control, and more. Connect your AI assistant to Netease Cloud Music via the [Model Context Protocol](https://modelcontextprotocol.io).

## Features

- 🔍 **Search** — songs, albums, artists, playlists, users
- 📋 **Playlists** — list your playlists, liked songs, create/edit playlists
- 🎵 **Recommendations** — daily recommendations & personal FM (私人漫游)
- 🎤 **Lyrics** — original + translated lyrics
- 💬 **Comments** — browse song/playlist/album comments
- ▶️ **Playback Control** — control the desktop client (play, pause, next, prev)
- 🔑 **QR Code Login** — scan to login, cookie persisted automatically

## Prerequisites

- Node.js 18+
- Netease Cloud Music desktop client (for playback control)

## Quick Start

```bash
npm install
npm run build
npm start
```

## Configure in Claude Code

Add to `claude_desktop_config.json` or `.claude/mcp.json`:

```json
{
  "mcpServers": {
    "cloud-music": {
      "command": "node",
      "args": ["path/to/cloud-music-mcp/dist/index.js"]
    }
  }
}
```

## Tools

### Login
| Tool | Description |
|------|-------------|
| `login_status` | Check login state |
| `qr_login` | Generate QR code for login |
| `check_login` | Poll QR login status |

### Search
| Tool | Description |
|------|-------------|
| `search` | Search songs/albums/artists/playlists/users |

### Playlists
| Tool | Description |
|------|-------------|
| `user_playlists` | List your playlists |
| `liked_songs` | Get liked songs |
| `playlist_detail` | Get playlist details + tracks |
| `playlist_create` | Create a new playlist |
| `playlist_tracks` | Add/remove tracks |

### Songs
| Tool | Description |
|------|-------------|
| `song_url` | Get playable URLs (auto quality downgrade) |
| `song_detail` | Get song metadata |
| `lyric` | Get lyrics |

### Recommendations
| Tool | Description |
|------|-------------|
| `daily_recommend` | Daily song recommendations |
| `personal_fm` | Personal FM (私人漫游) |
| `fm_action` | Like/dislike/skip/trash FM songs |

### Playback
| Tool | Description |
|------|-------------|
| `playback_state` | Get current playback state |
| `playback_control` | Pause/resume/next/prev |
| `play_song` | Play a song by ID |
| `recently_played` | Recent listening history |

### Comments
| Tool | Description |
|------|-------------|
| `comments` | Get comments for songs/playlists/albums |

## State

Login cookies and config are stored at `~/.cloud-music-mcp/`.

## License

MIT
