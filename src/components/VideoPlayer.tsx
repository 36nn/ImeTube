'use client';

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import Hls from 'hls.js';
import {
  FastForward,
  HelpCircle,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RectangleHorizontal,
  Rewind,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatTimecode } from '@/lib/timecodes';
import type { VideoChapterDTO, VideoDTO } from '@/lib/videos';

export interface VideoPlayerHandle {
  seekTo: (seconds: number) => void;
  getCurrentTime: () => number;
}

interface VideoPlayerProps {
  video: VideoDTO;
  chapters: VideoChapterDTO[];
  initialPositionSec?: number;
  theaterMode?: boolean;
  onToggleTheater?: () => void;
  onTimeUpdate?: (seconds: number) => void;
}

interface QualityLevel {
  index: number;
  height: number;
  label: string;
}

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

export const VideoPlayer = forwardRef<VideoPlayerHandle, VideoPlayerProps>(
  function VideoPlayer(
    {
      video,
      chapters,
      initialPositionSec = 0,
      theaterMode = false,
      onToggleTheater,
      onTimeUpdate,
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const progressRef = useRef<HTMLDivElement>(null);
    const hlsRef = useRef<Hls | null>(null);

    const [isPlaying, setIsPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(video.duration_sec || 0);
    const [bufferedEnd, setBufferedEnd] = useState(0);
    const [volume, setVolume] = useState(1);
    const [isMuted, setIsMuted] = useState(false);
    const [playbackRate, setPlaybackRate] = useState(1);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [controlsVisible, setControlsVisible] = useState(true);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [shortcutsOpen, setShortcutsOpen] = useState(false);

    const [levels, setLevels] = useState<QualityLevel[]>([]);
    const [selectedLevel, setSelectedLevel] = useState<number>(-1);
    const [autoActiveHeight, setAutoActiveHeight] = useState<number | null>(null);

    // Hold 2x state
    const [isHolding2x, setIsHolding2x] = useState(false);
    const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const prevRateRef = useRef<number>(1);
    const didHoldRef = useRef(false);

    // Seek feedback badge (-10s / +10s)
    const [seekFeedback, setSeekFeedback] = useState<{
      text: string;
      dir: 'back' | 'forward';
    } | null>(null);
    const seekToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Scrubber hover state
    const [hoverPct, setHoverPct] = useState<number | null>(null);
    const [isDraggingProgress, setIsDraggingProgress] = useState(false);

    // Tracking view & progress
    const viewRecordedRef = useRef(false);
    const lastSavedProgressRef = useRef(0);
    const appliedInitialSeekRef = useRef(false);
    const hideControlsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const showSeekToast = useCallback((text: string, dir: 'back' | 'forward') => {
      setSeekFeedback({ text, dir });
      if (seekToastTimerRef.current) clearTimeout(seekToastTimerRef.current);
      seekToastTimerRef.current = setTimeout(() => setSeekFeedback(null), 650);
    }, []);

    const bumpControlsVisibility = useCallback(() => {
      setControlsVisible(true);
      if (hideControlsTimerRef.current) clearTimeout(hideControlsTimerRef.current);
      hideControlsTimerRef.current = setTimeout(() => {
        const el = videoRef.current;
        if (el && !el.paused && !settingsOpen) {
          setControlsVisible(false);
        }
      }, 2800);
    }, [settingsOpen]);

    const seekTo = useCallback((seconds: number) => {
      const el = videoRef.current;
      if (!el) return;
      const maxDur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : video.duration_sec;
      const clamped = Math.max(0, Math.min(seconds, maxDur || seconds));
      el.currentTime = clamped;
      setCurrentTime(clamped);
      onTimeUpdate?.(clamped);
    }, [onTimeUpdate, video.duration_sec]);

    useImperativeHandle(
      ref,
      () => ({
        seekTo: (seconds: number) => {
          seekTo(seconds);
          const el = videoRef.current;
          if (el && el.paused) {
            void el.play().catch(() => {});
          }
          bumpControlsVisibility();
        },
        getCurrentTime: () => videoRef.current?.currentTime ?? 0,
      }),
      [seekTo, bumpControlsVisibility]
    );

    // Initialize HLS or MP4 fallback
    useEffect(() => {
      const el = videoRef.current;
      if (!el) return;

      appliedInitialSeekRef.current = false;
      viewRecordedRef.current = false;

      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }

      const hlsUrl = video.hls_url ?? null;
      const mp4Url = video.video_url || null;

      if (hlsUrl && Hls.isSupported()) {
        const hls = new Hls({
          enableWorker: true,
          startLevel: -1,
        });
        hlsRef.current = hls;
        hls.loadSource(hlsUrl);
        hls.attachMedia(el);

        hls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
          const parsedLevels: QualityLevel[] = data.levels
            .map((lvl, index) => ({
              index,
              height: lvl.height || 0,
              label: lvl.height ? `${lvl.height}p` : `Поток ${index + 1}`,
            }))
            .sort((a, b) => b.height - a.height);
          setLevels(parsedLevels);
        });

        hls.on(Hls.Events.LEVEL_SWITCHED, (_evt, data) => {
          const lvl = hls.levels[data.level];
          if (lvl?.height) {
            setAutoActiveHeight(lvl.height);
          }
        });

        hls.on(Hls.Events.ERROR, (_evt, data) => {
          if (data.fatal && mp4Url) {
            hls.destroy();
            hlsRef.current = null;
            el.src = mp4Url;
          }
        });
      } else if (hlsUrl && el.canPlayType('application/vnd.apple.mpegurl')) {
        el.src = hlsUrl;
      } else if (mp4Url) {
        el.src = mp4Url;
      }

      return () => {
        if (hlsRef.current) {
          hlsRef.current.destroy();
          hlsRef.current = null;
        }
      };
    }, [video.id, video.hls_url, video.video_url]);

    // Save progress helper
    const saveProgress = useCallback(
      async (pos: number) => {
        if (!Number.isFinite(pos) || pos < 1) return;
        try {
          await fetch(`/api/videos/${video.id}/progress`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ positionSec: Math.floor(pos) }),
          });
        } catch {
          // ignore
        }
      },
      [video.id]
    );

    const togglePlay = useCallback(() => {
      const el = videoRef.current;
      if (!el) return;
      if (el.paused) {
        void el.play().catch(() => {});
      } else {
        el.pause();
      }
      bumpControlsVisibility();
    }, [bumpControlsVisibility]);

    const toggleMute = useCallback(() => {
      const el = videoRef.current;
      if (!el) return;
      el.muted = !el.muted;
      setIsMuted(el.muted);
    }, []);

    const toggleFullscreen = useCallback(async () => {
      const box = containerRef.current;
      if (!box) return;
      if (!document.fullscreenElement) {
        await box.requestFullscreen().catch(() => {});
      } else {
        await document.exitFullscreen().catch(() => {});
      }
    }, []);

    const togglePiP = useCallback(async () => {
      const el = videoRef.current;
      if (!el || !document.pictureInPictureEnabled) return;
      try {
        if (document.pictureInPictureElement) {
          await document.exitPictureInPicture();
        } else {
          await el.requestPictureInPicture();
        }
      } catch {
        // ignore PiP errors
      }
    }, []);

    const changeSpeed = useCallback((rate: number) => {
      const el = videoRef.current;
      if (!el) return;
      el.playbackRate = rate;
      setPlaybackRate(rate);
    }, []);

    const selectQuality = useCallback((levelIndex: number) => {
      setSelectedLevel(levelIndex);
      if (hlsRef.current) {
        hlsRef.current.currentLevel = levelIndex;
      }
      setSettingsOpen(false);
    }, []);

    useEffect(() => {
      function onFsChange() {
        setIsFullscreen(Boolean(document.fullscreenElement));
      }
      document.addEventListener('fullscreenchange', onFsChange);
      return () => document.removeEventListener('fullscreenchange', onFsChange);
    }, []);

    // Global keyboard shortcuts
    useEffect(() => {
      function onKeyDown(e: KeyboardEvent) {
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
        ) {
          return;
        }

        const el = videoRef.current;
        if (!el) return;

        const key = e.key;
        if (key === ' ' || key === 'k' || key === 'K' || key === 'л' || key === 'Л') {
          e.preventDefault();
          togglePlay();
        } else if (key === 'j' || key === 'J' || key === 'о' || key === 'О') {
          e.preventDefault();
          seekTo(el.currentTime - 10);
          showSeekToast('-10с', 'back');
        } else if (key === 'l' || key === 'L' || key === 'д' || key === 'Д') {
          e.preventDefault();
          seekTo(el.currentTime + 10);
          showSeekToast('+10с', 'forward');
        } else if (key === 'ArrowLeft') {
          e.preventDefault();
          seekTo(el.currentTime - 5);
          showSeekToast('-5с', 'back');
        } else if (key === 'ArrowRight') {
          e.preventDefault();
          seekTo(el.currentTime + 5);
          showSeekToast('+5с', 'forward');
        } else if (key === 'ArrowUp') {
          e.preventDefault();
          const nextVol = Math.min(1, Number((el.volume + 0.1).toFixed(2)));
          el.volume = nextVol;
          el.muted = false;
          setVolume(nextVol);
          setIsMuted(false);
        } else if (key === 'ArrowDown') {
          e.preventDefault();
          const nextVol = Math.max(0, Number((el.volume - 0.1).toFixed(2)));
          el.volume = nextVol;
          setVolume(nextVol);
        } else if (key === 'm' || key === 'M' || key === 'ь' || key === 'Ь') {
          e.preventDefault();
          toggleMute();
        } else if (key === 'f' || key === 'F' || key === 'а' || key === 'А') {
          e.preventDefault();
          void toggleFullscreen();
        } else if (key === 't' || key === 'T' || key === 'е' || key === 'Е') {
          e.preventDefault();
          onToggleTheater?.();
        } else if (key === 'i' || key === 'I' || key === 'p' || key === 'P') {
          e.preventDefault();
          void togglePiP();
        } else if (key === '>' || key === 'Ю') {
          e.preventDefault();
          const idx = SPEED_OPTIONS.indexOf(playbackRate);
          if (idx >= 0 && idx < SPEED_OPTIONS.length - 1) {
            changeSpeed(SPEED_OPTIONS[idx + 1]);
          }
        } else if (key === '<' || key === 'Б') {
          e.preventDefault();
          const idx = SPEED_OPTIONS.indexOf(playbackRate);
          if (idx > 0) {
            changeSpeed(SPEED_OPTIONS[idx - 1]);
          }
        } else if (key === '?') {
          e.preventDefault();
          setShortcutsOpen((v) => !v);
        } else if (/^[0-9]$/.test(key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          const pct = Number(key) / 10;
          const total = el.duration || video.duration_sec;
          if (total > 0) seekTo(total * pct);
        }
      }

      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }, [
      changeSpeed,
      onToggleTheater,
      playbackRate,
      seekTo,
      showSeekToast,
      toggleFullscreen,
      toggleMute,
      togglePiP,
      togglePlay,
      video.duration_sec,
    ]);

    // Hold-to-2x pointer handlers on video surface
    function handleSurfacePointerDown(e: React.PointerEvent<HTMLDivElement>) {
      if (e.button !== 0) return;
      didHoldRef.current = false;
      const el = videoRef.current;
      if (!el) return;

      if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
      holdTimerRef.current = setTimeout(() => {
        didHoldRef.current = true;
        prevRateRef.current = el.playbackRate;
        el.playbackRate = 2;
        setIsHolding2x(true);
        if (el.paused) {
          void el.play().catch(() => {});
        }
      }, 250);
    }

    function handleSurfacePointerEnd(triggerClick: boolean) {
      if (holdTimerRef.current) {
        clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
      const el = videoRef.current;
      if (didHoldRef.current) {
        if (el) el.playbackRate = prevRateRef.current;
        setIsHolding2x(false);
        didHoldRef.current = false;
        return;
      }
      if (triggerClick) {
        if (settingsOpen) {
          setSettingsOpen(false);
        } else {
          togglePlay();
        }
      }
    }

    // Chapter segments
    const segments = useMemo(() => {
      const total = duration > 0 ? duration : video.duration_sec || 1;
      if (!chapters || chapters.length === 0) {
        return [{ start: 0, end: total, title: '' }];
      }
      const sorted = [...chapters]
        .filter((c) => c.start_sec < total)
        .sort((a, b) => a.start_sec - b.start_sec);

      if (sorted.length === 0) {
        return [{ start: 0, end: total, title: '' }];
      }

      const list: Array<{ start: number; end: number; title: string }> = [];
      if (sorted[0].start_sec > 0) {
        list.push({ start: 0, end: sorted[0].start_sec, title: 'Вступление' });
      }
      for (let i = 0; i < sorted.length; i++) {
        const start = sorted[i].start_sec;
        const end = i + 1 < sorted.length ? sorted[i + 1].start_sec : total;
        if (end > start) {
          list.push({ start, end, title: sorted[i].title });
        }
      }
      return list;
    }, [chapters, duration, video.duration_sec]);

    const currentChapter = useMemo(() => {
      return segments.find((s) => currentTime >= s.start && currentTime < s.end) ?? segments[0];
    }, [currentTime, segments]);

    // Scrubber pointer drag/hover
    const computePctFromClientX = useCallback((clientX: number) => {
      const bar = progressRef.current;
      if (!bar) return 0;
      const rect = bar.getBoundingClientRect();
      if (rect.width <= 0) return 0;
      return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    }, []);

    useEffect(() => {
      if (!isDraggingProgress) return;
      function onMove(e: PointerEvent) {
        const pct = computePctFromClientX(e.clientX);
        setHoverPct(pct);
        const total = duration || video.duration_sec;
        if (total > 0) seekTo(pct * total);
      }
      function onUp() {
        setIsDraggingProgress(false);
      }
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      return () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
    }, [computePctFromClientX, duration, isDraggingProgress, seekTo, video.duration_sec]);

    const hoverTime = hoverPct !== null ? hoverPct * (duration || video.duration_sec) : 0;
    const hoverChapter = useMemo(() => {
      if (hoverPct === null) return '';
      return (
        segments.find((s) => hoverTime >= s.start && hoverTime < s.end)?.title ?? ''
      );
    }, [hoverPct, hoverTime, segments]);

    const spritePreviewStyle = useMemo(() => {
      if (
        hoverPct === null ||
        !video.sprite_url ||
        video.sprite_frame_count <= 0 ||
        video.sprite_interval_sec <= 0
      ) {
        return null;
      }
      const frameIndex = Math.max(
        0,
        Math.min(
          video.sprite_frame_count - 1,
          Math.floor(hoverTime / video.sprite_interval_sec)
        )
      );
      const col = frameIndex % video.sprite_cols;
      const row = Math.floor(frameIndex / video.sprite_cols);
      const w = video.sprite_thumb_w || 160;
      const h = video.sprite_thumb_h || 90;
      return {
        width: `${w}px`,
        height: `${h}px`,
        backgroundImage: `url(${video.sprite_url})`,
        backgroundRepeat: 'no-repeat',
        backgroundSize: `${video.sprite_cols * w}px ${video.sprite_rows * h}px`,
        backgroundPosition: `-${col * w}px -${row * h}px`,
      };
    }, [hoverPct, hoverTime, video]);

    const totalDuration = duration > 0 ? duration : video.duration_sec;
    const posterUrl = video.thumbnail_url ?? undefined;

    return (
      <div
        id="player-anchor"
        ref={containerRef}
        onMouseMove={bumpControlsVisibility}
        onMouseLeave={() => {
          if (isPlaying && !settingsOpen) setControlsVisible(false);
        }}
        className={`group relative w-full overflow-hidden rounded-2xl border border-white/[0.08] bg-black select-none ${
          theaterMode && !isFullscreen ? 'aspect-[21/9] max-h-[75vh]' : 'aspect-video'
        }`}
      >
        <video
          ref={videoRef}
          poster={posterUrl}
          playsInline
          className="h-full w-full object-contain"
          onLoadedMetadata={(e) => {
            const el = e.currentTarget;
            if (Number.isFinite(el.duration) && el.duration > 0) {
              setDuration(el.duration);
            }
            if (!appliedInitialSeekRef.current && initialPositionSec > 1) {
              appliedInitialSeekRef.current = true;
              el.currentTime = Math.min(initialPositionSec, el.duration || initialPositionSec);
              setCurrentTime(el.currentTime);
            }
          }}
          onPlay={() => {
            setIsPlaying(true);
            bumpControlsVisibility();
          }}
          onPause={(e) => {
            setIsPlaying(false);
            setControlsVisible(true);
            void saveProgress(e.currentTarget.currentTime);
          }}
          onTimeUpdate={(e) => {
            const el = e.currentTarget;
            const t = el.currentTime;
            setCurrentTime(t);
            onTimeUpdate?.(t);

            if (el.buffered.length > 0) {
              setBufferedEnd(el.buffered.end(el.buffered.length - 1));
            }

            if (!viewRecordedRef.current && t >= 1.5) {
              viewRecordedRef.current = true;
              void fetch(`/api/videos/${video.id}/view`, { method: 'POST' });
            }

            if (Math.abs(t - lastSavedProgressRef.current) >= 5) {
              lastSavedProgressRef.current = t;
              void saveProgress(t);
            }
          }}
          onEnded={() => {
            setIsPlaying(false);
            setControlsVisible(true);
            void saveProgress(0);
          }}
        />

        {/* Click & Hold-2x Overlay */}
        <div
          onPointerDown={handleSurfacePointerDown}
          onPointerUp={() => handleSurfacePointerEnd(true)}
          onPointerLeave={() => handleSurfacePointerEnd(false)}
          onPointerCancel={() => handleSurfacePointerEnd(false)}
          onDoubleClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = (e.clientX - rect.left) / rect.width;
            const el = videoRef.current;
            if (!el) return;
            if (relX < 0.35) {
              seekTo(el.currentTime - 10);
              showSeekToast('-10с', 'back');
            } else if (relX > 0.65) {
              seekTo(el.currentTime + 10);
              showSeekToast('+10с', 'forward');
            } else {
              void toggleFullscreen();
            }
          }}
          className="absolute inset-0 cursor-pointer"
        />

        {/* 2x Hold Badge */}
        {isHolding2x && (
          <div className="pointer-events-none absolute top-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/80 px-4 py-1.5 text-sm font-semibold text-white shadow-lg backdrop-blur">
            <span>2x</span>
            <FastForward className="h-4 w-4 text-[#ff3358]" />
          </div>
        )}

        {/* Seek Toast (-10s / +10s) */}
        {seekFeedback && (
          <div
            className={`pointer-events-none absolute top-1/2 z-20 flex -translate-y-1/2 items-center gap-1.5 rounded-full bg-black/75 px-4 py-2 text-sm font-semibold text-white backdrop-blur ${
              seekFeedback.dir === 'back' ? 'left-10' : 'right-10'
            }`}
          >
            {seekFeedback.dir === 'back' ? (
              <Rewind className="h-4 w-4 text-[#ff3358]" />
            ) : (
              <FastForward className="h-4 w-4 text-[#ff3358]" />
            )}
            <span>{seekFeedback.text}</span>
          </div>
        )}

        {/* Center Play Button when Paused */}
        {!isPlaying && !shortcutsOpen && (
          <button
            type="button"
            onClick={togglePlay}
            className="absolute top-1/2 left-1/2 z-10 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#ff3358]/90 text-white shadow-2xl transition hover:scale-105 hover:bg-[#ff3358]"
            aria-label="Воспроизвести"
          >
            <Play className="ml-1 h-7 w-7 fill-white" />
          </button>
        )}

        {/* Keyboard Shortcuts Modal inside player */}
        {shortcutsOpen && (
          <div
            onClick={() => setShortcutsOpen(false)}
            className="absolute inset-0 z-30 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-white/10 bg-[#13161d] p-5 text-xs text-[#f3f5f8]"
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm font-semibold text-white">Горячие клавиши плеера</span>
                <button
                  type="button"
                  onClick={() => setShortcutsOpen(false)}
                  className="rounded-lg px-2 py-1 text-[#9aa3b2] hover:bg-white/10 hover:text-white"
                >
                  Esc
                </button>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                <div><kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono">Space / K</kbd> Пауза</div>
                <div><kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono">J / L</kbd> ±10 секунд</div>
                <div><kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono">← / →</kbd> ±5 секунд</div>
                <div><kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono">↑ / ↓</kbd> Громкость</div>
                <div><kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono">M</kbd> Без звука</div>
                <div><kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono">F</kbd> На весь экран</div>
                <div><kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono">T</kbd> Широкий экран</div>
                <div><kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono">I / P</kbd> Картинка в картинке</div>
                <div><kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono">&lt; / &gt;</kbd> Скорость</div>
                <div><kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono">Удержание</kbd> Быстрый 2x</div>
              </div>
            </div>
          </div>
        )}

        {/* Bottom Controls */}
        <div
          className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/95 via-black/70 to-transparent px-3.5 pt-10 pb-3 transition-opacity duration-200 ${
            controlsVisible || !isPlaying || settingsOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
        >
          {/* Scrubber Tooltip with Sprite Preview */}
          {hoverPct !== null && (
            <div
              className="pointer-events-none absolute bottom-14 z-30 flex -translate-x-1/2 flex-col items-center"
              style={{
                left: `${Math.max(8, Math.min(92, hoverPct * 100))}%`,
              }}
            >
              {spritePreviewStyle && (
                <div
                  className="mb-1.5 overflow-hidden rounded-lg border border-white/20 bg-black shadow-xl"
                  style={spritePreviewStyle}
                />
              )}
              <div className="rounded-md bg-black/90 px-2 py-0.5 text-center text-[11px] font-medium text-white shadow">
                <span className="font-mono">{formatTimecode(hoverTime)}</span>
                {hoverChapter ? <span className="ml-1.5 text-[#9aa3b2]">• {hoverChapter}</span> : null}
              </div>
            </div>
          )}

          {/* Segmented Chapter Progress Bar */}
          <div
            ref={progressRef}
            onPointerDown={(e) => {
              e.stopPropagation();
              setIsDraggingProgress(true);
              const pct = computePctFromClientX(e.clientX);
              setHoverPct(pct);
              if (totalDuration > 0) seekTo(pct * totalDuration);
            }}
            onPointerMove={(e) => {
              setHoverPct(computePctFromClientX(e.clientX));
            }}
            onPointerLeave={() => {
              if (!isDraggingProgress) setHoverPct(null);
            }}
            className="group/bar relative mb-2.5 flex h-4 cursor-pointer items-center gap-[2px]"
          >
            {segments.map((seg, i) => {
              const segDur = seg.end - seg.start;
              const widthPct = totalDuration > 0 ? (segDur / totalDuration) * 100 : 100;
              const playedInSeg = Math.max(
                0,
                Math.min(1, (currentTime - seg.start) / Math.max(0.01, segDur))
              );
              const bufferedInSeg = Math.max(
                0,
                Math.min(1, (bufferedEnd - seg.start) / Math.max(0.01, segDur))
              );
              const hoveredInSeg =
                hoverPct !== null
                  ? Math.max(0, Math.min(1, (hoverTime - seg.start) / Math.max(0.01, segDur)))
                  : 0;

              return (
                <div
                  key={i}
                  style={{ width: `${widthPct}%` }}
                  className="relative h-1 overflow-hidden rounded-full bg-white/25 transition-all group-hover/bar:h-2"
                >
                  <div
                    className="absolute inset-y-0 left-0 bg-white/35"
                    style={{ width: `${bufferedInSeg * 100}%` }}
                  />
                  {hoverPct !== null && (
                    <div
                      className="absolute inset-y-0 left-0 bg-white/45"
                      style={{ width: `${hoveredInSeg * 100}%` }}
                    />
                  )}
                  <div
                    className="absolute inset-y-0 left-0 bg-[#ff3358]"
                    style={{ width: `${playedInSeg * 100}%` }}
                  />
                </div>
              );
            })}
          </div>

          {/* Controls Row */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={togglePlay}
                className="rounded-lg p-1.5 text-white transition hover:bg-white/10"
                aria-label={isPlaying ? 'Пауза' : 'Воспроизвести'}
              >
                {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 fill-white" />}
              </button>

              <div className="group/vol flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleMute}
                  className="rounded-lg p-1.5 text-white transition hover:bg-white/10"
                  aria-label="Звук"
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="h-5 w-5" />
                  ) : (
                    <Volume2 className="h-5 w-5" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    const el = videoRef.current;
                    if (el) {
                      el.volume = v;
                      el.muted = v === 0;
                    }
                    setVolume(v);
                    setIsMuted(v === 0);
                  }}
                  className="hidden w-16 accent-[#ff3358] sm:block"
                  aria-label="Громкость"
                />
              </div>

              <div className="font-mono text-xs text-white/90">
                {formatTimecode(currentTime)}{' '}
                <span className="text-white/50">/ {formatTimecode(totalDuration)}</span>
              </div>

              {currentChapter?.title && (
                <span className="hidden max-w-[200px] truncate rounded-md bg-white/10 px-2 py-0.5 text-xs text-white/90 md:inline-block">
                  {currentChapter.title}
                </span>
              )}
            </div>

            <div className="relative flex items-center gap-1">
              <button
                type="button"
                onClick={() => setShortcutsOpen((v) => !v)}
                className="hidden rounded-lg p-1.5 text-[#9aa3b2] transition hover:bg-white/10 hover:text-white sm:inline-flex"
                title="Горячие клавиши (?)"
              >
                <HelpCircle className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setSettingsOpen((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-white transition hover:bg-white/10"
                title="Качество и скорость"
              >
                <Settings className={`h-4 w-4 transition ${settingsOpen ? 'rotate-45' : ''}`} />
                <span className="hidden sm:inline">
                  {selectedLevel === -1
                    ? autoActiveHeight
                      ? `Авто (${autoActiveHeight}p)`
                      : 'Авто'
                    : levels.find((l) => l.index === selectedLevel)?.label ?? 'Качество'}
                </span>
              </button>

              {settingsOpen && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-0 bottom-11 z-30 w-60 rounded-2xl border border-white/10 bg-[#13161d]/95 p-3 text-xs shadow-2xl backdrop-blur"
                >
                  <div className="mb-2.5">
                    <p className="mb-1.5 font-semibold text-[#9aa3b2]">Скорость</p>
                    <div className="flex flex-wrap gap-1">
                      {SPEED_OPTIONS.map((rate) => (
                        <button
                          key={rate}
                          type="button"
                          onClick={() => changeSpeed(rate)}
                          className={`rounded-lg px-2 py-1 font-mono transition ${
                            playbackRate === rate
                              ? 'bg-[#ff3358] text-white'
                              : 'bg-white/5 text-[#f3f5f8] hover:bg-white/15'
                          }`}
                        >
                          {rate}x
                        </button>
                      ))}
                    </div>
                  </div>

                  {levels.length > 0 && (
                    <div>
                      <p className="mb-1.5 font-semibold text-[#9aa3b2]">Качество видео</p>
                      <div className="space-y-1">
                        <button
                          type="button"
                          onClick={() => selectQuality(-1)}
                          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition ${
                            selectedLevel === -1
                              ? 'bg-[#ff3358]/20 text-[#ff6b86]'
                              : 'text-white hover:bg-white/10'
                          }`}
                        >
                          <span>Авто (адаптивно)</span>
                          {autoActiveHeight ? (
                            <span className="text-[11px] text-[#9aa3b2]">{autoActiveHeight}p</span>
                          ) : null}
                        </button>
                        {levels.map((lvl) => (
                          <button
                            key={lvl.index}
                            type="button"
                            onClick={() => selectQuality(lvl.index)}
                            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition ${
                              selectedLevel === lvl.index
                                ? 'bg-[#ff3358]/20 text-[#ff6b86]'
                                : 'text-white hover:bg-white/10'
                            }`}
                          >
                            <span>{lvl.label}</span>
                            {lvl.height >= 720 && (
                              <span className="rounded bg-white/10 px-1 text-[10px]">HD</span>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => void togglePiP()}
                className="hidden rounded-lg p-1.5 text-white transition hover:bg-white/10 sm:inline-flex"
                title="Картинка в картинке (P)"
              >
                <PictureInPicture2 className="h-4 w-4" />
              </button>

              {onToggleTheater && (
                <button
                  type="button"
                  onClick={onToggleTheater}
                  className="hidden rounded-lg p-1.5 text-white transition hover:bg-white/10 lg:inline-flex"
                  title="Широкий экран (T)"
                >
                  <RectangleHorizontal className="h-4 w-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                className="rounded-lg p-1.5 text-white transition hover:bg-white/10"
                title="Во весь экран (F)"
              >
                {isFullscreen ? (
                  <Minimize className="h-4 w-4" />
                ) : (
                  <Maximize className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }
);
