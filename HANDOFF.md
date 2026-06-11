# Handoff: Netease Cloud Music MCP Server

**Date:** 2026-06-11
**Project:** `H:\cloud-music-mcp`
**Status:** 18/18 tools functional. 编译通过，20 测试通过。可日常使用。

---

## 快速上手

```bash
cd H:\cloud-music-mcp
npm run build    # tsc 编译
npm test         # vitest (20/20)
```

MCP 配置在 `C:\Users\hzwuyong1\.claude.json`，项目 `H:/cloud-music-mcp` 下：
```json
"cloud-music": { "command": "node", "args": ["H:\\cloud-music-mcp\\dist\\index.js"] }
```

非桌面播放依赖 mpv：`winget install shinchiro.mpv`（已安装）。

---

## 架构

```
src/
├── index.ts              # MCP 入口，注册 7 组工具
├── netease/api.ts        # 包装 @neteasecloudmusicapienhanced/api v4.35.1
├── netease/cookie.ts     # Cookie 持久化到 ~/.cloud-music-mcp/cookie.json
├── desktop/client.ts     # mpv 播放 + 媒体键控制
├── desktop/detector.ts   # 端口检测（PowerShell + netstat）
├── desktop/mediakeys.ts  # Win32 keybd_event 媒体键模拟
└── tools/                # 7 个工具模块，18 个 MCP 工具
```

## 关键设计决策

1. **API 层用 `@neteasecloudmusicapienhanced/api`** — 社区维护 fork，带中国 IP 轮换、cookie 管理。ESM 动态 import + `mod.default` 兼容 CJS。

2. **Cookie 持久化** — 通过 `NETEASE_COOKIE` 环境变量 + 磁盘文件。启动时 `restoreCookies()` 从磁盘加载，QR 登录后 `persistCookies()` 保存。

3. **播放用 mpv** — `play_song` 获取歌曲 URL → `spawn('mpv', ['--no-video', '--really-quiet', url])`。`playback_control` 通过 PowerShell 发送全局媒体键。

4. **桌面客户端 HTTP API 不通** — 端口 20017 存在但返回空响应，`orpheus://` 协议已注册但不触发播放。已放弃此路径。

---

## 工具清单

| 工具 | 状态 | 备注 |
|------|------|------|
| `login_status` | ✅ | 重启后 cookie 不丢 |
| `qr_login` | ✅ | 二维码自动打开 |
| `check_login` | ✅ | 扫码轮询 |
| `search` | ✅ | 歌曲/专辑/歌手/歌单 |
| `song_detail` | ✅ | 歌曲元数据 |
| `song_url` | ✅ | 播放链接+音质降级 |
| `lyric` | ✅ | 歌词+翻译 |
| `user_playlists` | ✅ | 用户歌单 |
| `liked_songs` | ✅ | 我喜欢的音乐 |
| `playlist_detail` | ✅ | 歌单详情 |
| `playlist_create` | ✅ | 创建歌单 |
| `playlist_tracks` | ✅ | 添加/移除歌曲 |
| `daily_recommend` | ✅ | 每日推荐 30 首 |
| `personal_fm` | ✅ | 私人 FM |
| `fm_action` | ✅ | FM 垃圾桶 |
| `comments` | ✅ | 评论（热门+最新） |
| `play_song` | ✅ | mpv 后台播放 |
| `playback_control` | ✅ | 媒体键暂停/恢复/上下首 |
| `playback_state` | ⚠️ | mpv 状态检测偶有不准 |
| `recently_played` | ⚠️ | 新账号可能返回空 |

---

## 已知问题

| 问题 | 处理 |
|------|------|
| MCP 进程偶尔 crash（mpv 子进程相关） | 重启 Claude Code |
| `playback_state` 显示 `playing: false` | 不影响播放，状态追踪待优化 |
| `recently_played` 返回空 | 积累播放记录后会正常 |
| `login_status` 无用户 profile | 登录态确认没问题，需额外调 `user_account` |

---

## Git 记录（8 commits）

```
4a551d9 fix: use mpvProcess.exitCode to check alive status on Windows
ceb0072 feat: use mpv as playback backend for play_song
ba3e568 feat: replace custom crypto with maintained API package, add desktop media key fallback
ad458b5 docs: add README and Dockerfile; test: add smoke tests (20/20)
26345c7 feat: add all MCP tools (18 total)
```

## Suggested Skills

- `superpowers:systematic-debugging` — 工具报错时
- `superpowers:verification-before-completion` — 修完验证
- `superpowers:writing-plans` — 加新功能
