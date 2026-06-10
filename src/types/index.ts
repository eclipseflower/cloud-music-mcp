// ---- Login ----
export interface UserProfile {
  userId: number;
  nickname: string;
  avatarUrl: string;
  signature: string;
}

export interface LoginStatus {
  loggedIn: boolean;
  user?: UserProfile;
}

export type QRCheckStatus = 'pending' | 'success' | 'expired' | 'cancelled';

// ---- Search ----
export type SearchType = 'song' | 'album' | 'artist' | 'playlist' | 'user';

export interface SongResult {
  id: number;
  name: string;
  artists: { id: number; name: string }[];
  album: { id: number; name: string; coverUrl: string };
  duration: number;
}

export interface AlbumResult {
  id: number;
  name: string;
  artist: { id: number; name: string };
  coverUrl: string;
  songCount: number;
}

export interface ArtistResult {
  id: number;
  name: string;
  picUrl: string;
  albumCount: number;
}

export interface PlaylistResult {
  id: number;
  name: string;
  coverUrl: string;
  trackCount: number;
  creator: { id: number; nickname: string };
}

export interface SearchResponse<T> {
  results: T[];
  total: number;
  hasMore: boolean;
}

// ---- Playlist ----
export interface PlaylistInfo {
  id: number;
  name: string;
  coverUrl: string;
  trackCount: number;
  creator: { id: number; nickname: string };
  tracks: SongResult[];
}

export interface UserPlaylistItem {
  id: number;
  name: string;
  trackCount: number;
  coverUrl: string;
  creator: { id: number; nickname: string };
}

// ---- Recommendations ----
export interface FMSong {
  id: number;
  name: string;
  artists: { id: number; name: string }[];
  album: { id: number; name: string; coverUrl: string };
  duration: number;
  reason?: string;
}

export type FMAction = 'like' | 'dislike' | 'skip' | 'trash';

// ---- Songs ----
export type QualityLevel = 'standard' | 'higher' | 'exhigh' | 'lossless';

export interface SongUrlInfo {
  id: number;
  url: string | null;
  actualQuality: QualityLevel;
  requestedQuality: QualityLevel;
  validSeconds: number;
  available: boolean;
  reason?: string;
}

export interface SongDetail {
  id: number;
  name: string;
  artists: { id: number; name: string }[];
  album: { id: number; name: string; coverUrl: string };
  duration: number;
  mvId?: number;
}

export interface LyricData {
  lyric: string;
  tlyric?: string;
}

// ---- Playback ----
export type PlaybackCommand = 'pause' | 'resume' | 'next' | 'prev';

export interface PlaybackState {
  playing: boolean;
  song?: { id: number; name: string; artist: string };
  progress: number;
  duration: number;
  volume: number;
}

export interface RecentPlayItem {
  id: number;
  name: string;
  type: 'song' | 'playlist' | 'album';
  artist?: string;
  coverUrl?: string;
  playedAt: string;
}

// ---- Comments ----
export type CommentResourceType = 'song' | 'playlist' | 'album';

export interface CommentItem {
  commentId: number;
  user: { id: number; nickname: string; avatarUrl: string };
  content: string;
  time: number;
  likedCount: number;
}

// ---- Error ----
export interface MCPError {
  code: string;
  message: string;
  neteaseCode?: number;
}
