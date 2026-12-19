export type MiniPlayerAction =
  | 'playPause'
  | 'next'
  | 'previous'
  | 'like'
  | 'dislike'
  | 'seekTo'
  | 'setVolume'
  | 'toggleMute'
  | 'setQueueIndex';

export interface MiniPlayerQueueItem {
  index: number;
  videoId: string;
  title: string;
  artist: string;
  duration: string;
  thumbnail: string | null;
  selected: boolean;
}

export interface MiniPlayerStrings {
  nothingPlaying: string;
  readySubtitle: string;
  pin: string;
  unpin: string;
  backToApp: string;
  close: string;
  like: string;
  dislike: string;
  previous: string;
  play: string;
  pause: string;
  next: string;
  mute: string;
  unmute: string;
  queue: string;
  closeQueue: string;
  queueEmpty: string;
  dragHint: string;
}

export interface MiniPlayerState {
  title: string;
  artist: string;
  album: string | null;
  imageSrc: string | null;
  accentColor: string | null;
  isPaused: boolean;
  hasTrack: boolean;
  songDuration: number;
  elapsedSeconds: number;
  likeStatus: 'LIKE' | 'DISLIKE' | 'INDIFFERENT';
  volume: number;
  isMuted: boolean;
  pinned: boolean;
  queueOpen: boolean;
  strings: MiniPlayerStrings;
}

export interface MiniPlayerApi {
  getState: () => Promise<MiniPlayerState>;
  getQueue: () => Promise<MiniPlayerQueueItem[]>;
  onStateUpdate: (callback: (state: MiniPlayerState) => void) => () => void;
  onQueueUpdate: (
    callback: (items: MiniPlayerQueueItem[]) => void,
  ) => () => void;
  control: (action: MiniPlayerAction, payload?: number) => void;
  requestQueue: () => void;
  togglePin: () => Promise<boolean>;
  setQueueOpen: (open: boolean) => Promise<boolean>;
  openMain: () => void;
  hideWindow: () => void;
}
