import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { cn } from "@/utils/cn";
import { Icon } from "@/components/ui/media/icon/Icon";
import type { ComponentMeta } from "@/types/component-meta";
import {
  ARROW_SEC,
  VIDEO_PLAYER_SPEEDS,
  clamp,
  formatQualityLabel,
  formatTime,
  hotkeyAction,
  keyOwnedElsewhere,
  msUntilExpiry,
  sectionAt,
  stepSpeed,
} from "./videoPlayerLogic";

export const meta: ComponentMeta = {
  name: "VideoPlayer",
  description:
    "Video player fed by data (stream URL, expiry, sections, captions): controls, hotkeys, captions, buffering/error states, fullscreen and a host-declared inline ad slot",
};

/** One chapter marker, in seconds. Same shape as video-core's client `VideoSection`. */
export interface VideoPlayerSection {
  readonly startSec: number;
  readonly endSec: number;
  readonly title: string;
}

export interface VideoPlayerCaption {
  /** WebVTT URL. */
  src: string;
  /** BCP-47 tag, e.g. `zh-TW`. */
  srclang: string;
  /** Menu text, already in the visitor's language. */
  label: string;
  default?: boolean;
}

/** The part of an hls.js instance the player drives (hls.js is the HOST's, handed in through `loadHls`). */
export interface VideoPlayerHls {
  levels: readonly { height: number }[];
  currentLevel: number;
  on(event: string, listener: (event: string, data: unknown) => void): void;
  loadSource(url: string): void;
  attachMedia(media: HTMLMediaElement): void;
  destroy(): void;
}
export interface VideoPlayerHlsConstructor {
  new (config?: Record<string, unknown>): VideoPlayerHls;
  isSupported(): boolean;
  readonly Events: { readonly MANIFEST_PARSED: string; readonly ERROR: string };
}

/** An inline ad the host declares for the `ad` slot. The player plays it over the stage and reports how it ended. */
export interface VideoPlayerAd {
  src: string;
  /** Seconds before Skip is offered; absent = the ad cannot be skipped. */
  skipAfterSec?: number;
  /** Where the ad's click-through goes; only `https:` or a same-origin path is followed. */
  clickThroughHref?: string;
}
export type VideoPlayerAdOutcome = "ended" | "skipped" | "failed";

export interface VideoPlayerLabels {
  player: string;
  play: string;
  pause: string;
  replay: string;
  mute: string;
  unmute: string;
  volume: string;
  seek: string;
  captions: string;
  captionsOff: string;
  speed: string;
  quality: string;
  qualityAuto: string;
  fullscreen: string;
  exitFullscreen: string;
  buffering: string;
  retry: string;
  errorLoad: string;
  errorExpired: string;
  ad: string;
  skipAd: string;
  /** `{n}` is replaced by the seconds left before Skip is offered. */
  skipAdIn: string;
  learnMore: string;
}

export const DEFAULT_VIDEO_PLAYER_LABELS: VideoPlayerLabels = {
  player: "Video player",
  play: "Play",
  pause: "Pause",
  replay: "Replay",
  mute: "Mute",
  unmute: "Unmute",
  volume: "Volume",
  seek: "Seek",
  captions: "Captions",
  captionsOff: "Off",
  speed: "Speed",
  quality: "Quality",
  qualityAuto: "Auto",
  fullscreen: "Fullscreen",
  exitFullscreen: "Exit fullscreen",
  buffering: "Loading",
  retry: "Try again",
  errorLoad: "This video could not be played.",
  errorExpired: "This playback link has expired.",
  ad: "Ad",
  skipAd: "Skip ad",
  skipAdIn: "Skip in {n}s",
  learnMore: "Learn more",
};

export interface VideoPlayerProps {
  /** The stream the member's own action opened (a playback attempt's absolute URL). HLS (`.m3u8`) or a plain file. */
  src: string;
  /** When the attempt expires (ISO 8601). Past it the player stops with the expired message and calls `onExpired`. */
  expiresAt?: string;
  poster?: string;
  title?: string;
  sections?: readonly VideoPlayerSection[];
  captions?: readonly VideoPlayerCaption[];
  /** Resolves hls.js (or `null` to use the browser's own HLS). Without it the player never ships a media stack. */
  loadHls?: () => Promise<VideoPlayerHlsConstructor | null>;
  autoPlay?: boolean;
  /** An ad to play inline before/over the video. Set it to play one; clear it in `onAdEnd`. */
  ad?: VideoPlayerAd | null;
  onAdEnd?: (outcome: VideoPlayerAdOutcome) => void;
  onExpired?: () => void;
  /** Called when the stream fails for good; the player shows its error state with a retry. */
  onError?: () => void;
  onPlay?: () => void;
  onPause?: () => void;
  onEnded?: () => void;
  onTimeUpdate?: (currentTime: number, duration: number) => void;
  labels?: Partial<VideoPlayerLabels>;
  className?: string;
}

type ErrorKind = "load" | "expired" | null;
type MenuKind = "speed" | "quality" | "captions" | null;

const HIDE_AFTER_MS = 2500;

function isSafeHref(href: string | undefined): href is string {
  if (!href) return false;
  if (href.startsWith("/") && !href.startsWith("//")) return true;
  try {
    return new URL(href).protocol === "https:";
  } catch {
    return false;
  }
}

export function VideoPlayer({
  src, expiresAt, poster, title, sections = [], captions = [], loadHls, autoPlay,
  ad, onAdEnd, onExpired, onError, onPlay, onPause, onEnded, onTimeUpdate, labels: overrides, className,
}: VideoPlayerProps) {
  const L = { ...DEFAULT_VIDEO_PLAYER_LABELS, ...overrides };
  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const adVideoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<VideoPlayerHls | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const wasPlaying = useRef(false);
  const skipAd = useRef<() => void>(() => {});
  const cb = useRef({ onAdEnd, onExpired, onError, onPlay, onPause, onEnded, onTimeUpdate });
  cb.current = { onAdEnd, onExpired, onError, onPlay, onPause, onEnded, onTimeUpdate };

  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [levels, setLevels] = useState<readonly number[]>([]);
  const [level, setLevel] = useState(-1);
  const [captionIdx, setCaptionIdx] = useState(() => captions.findIndex((c) => c.default));
  const [menu, setMenu] = useState<MenuKind>(null);
  const [idle, setIdle] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [error, setError] = useState<ErrorKind>(null);
  const [attempt, setAttempt] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [adElapsed, setAdElapsed] = useState(0);

  const adActive = !!ad;
  const expiredNow = () => {
    const left = msUntilExpiry(expiresAt, Date.now());
    return left !== null && left <= 0;
  };

  // ---- expiry: a link past its time is an error, never a silent 403 --------
  useEffect(() => {
    const left = msUntilExpiry(expiresAt, Date.now());
    if (left === null) return;
    const fire = () => {
      videoRef.current?.pause();
      setError("expired");
      cb.current.onExpired?.();
    };
    if (left <= 0) { fire(); return; }
    const t = setTimeout(fire, left);
    return () => clearTimeout(t);
  }, [expiresAt, src]);

  // ---- the stream ---------------------------------------------------------
  useEffect(() => {
    const video = videoRef.current;
    if (!video || expiredNow()) return;
    let cancelled = false;
    setError((e) => (e === "expired" ? e : null));
    setBuffering(true);
    setEnded(false);
    setLevels([]);
    setLevel(-1);
    const fail = () => {
      if (cancelled) return;
      setError("load");
      setBuffering(false);
      cb.current.onError?.();
    };
    const direct = () => {
      video.src = src;
      if (autoPlay) void video.play().catch(() => {});
    };
    const isHls = /\.m3u8(\?|#|$)/i.test(src);
    if (!isHls || video.canPlayType("application/vnd.apple.mpegurl") || !loadHls) {
      direct();
    } else {
      void loadHls().then((Hls) => {
        if (cancelled) return;
        if (!Hls || !Hls.isSupported()) return direct();
        const hls = new Hls();
        hlsRef.current = hls;
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          setLevels(hls.levels.map((l) => l.height));
          if (autoPlay) void video.play().catch(() => {});
        });
        hls.on(Hls.Events.ERROR, (_e, data) => {
          if ((data as { fatal?: boolean } | undefined)?.fatal) fail();
        });
        hls.loadSource(src);
        hls.attachMedia(video);
      }, fail);
    }
    return () => {
      cancelled = true;
      hlsRef.current?.destroy();
      hlsRef.current = null;
      video.removeAttribute("src");
      video.load();
    };
    // `attempt` re-runs this for Retry; expiry is checked inside.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, attempt, loadHls, autoPlay]);

  // ---- captions follow the picked track ----------------------------------
  useEffect(() => {
    const tracks = videoRef.current?.textTracks;
    if (!tracks) return;
    for (let i = 0; i < tracks.length; i++) tracks[i].mode = i === captionIdx ? "showing" : "hidden";
  }, [captionIdx, captions]);

  // ---- an ad: pause the video, play the ad, report how it ended -----------
  useEffect(() => {
    const main = videoRef.current;
    const adVideo = adVideoRef.current;
    if (!ad || !main || !adVideo) return;
    wasPlaying.current = !main.paused && !main.ended;
    main.pause();
    setAdElapsed(0);
    let done = false;
    const finish = (outcome: VideoPlayerAdOutcome) => {
      if (done) return;
      done = true;
      // A failed ad resumes the video only if it was playing; an ended or skipped one always does.
      if (outcome !== "failed" || wasPlaying.current) void main.play().catch(() => {});
      cb.current.onAdEnd?.(outcome);
    };
    const onEnd = () => finish("ended");
    const onFail = () => finish("failed");
    const onTime = () => setAdElapsed(adVideo.currentTime);
    adVideo.addEventListener("ended", onEnd);
    adVideo.addEventListener("error", onFail);
    adVideo.addEventListener("timeupdate", onTime);
    adVideo.src = ad.src;
    void adVideo.play().catch(onFail);
    skipAd.current = () => finish("skipped");
    return () => {
      done = true;
      adVideo.removeEventListener("ended", onEnd);
      adVideo.removeEventListener("error", onFail);
      adVideo.removeEventListener("timeupdate", onTime);
      adVideo.pause();
      adVideo.removeAttribute("src");
      adVideo.load();
    };
  }, [ad]);

  useEffect(() => {
    const onFs = () => setFullscreen(document.fullscreenElement === stageRef.current);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  useEffect(() => () => clearTimeout(hideTimer.current), []);

  // ---- actions -------------------------------------------------------------
  const wake = useCallback(() => {
    setIdle(false);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused) setIdle(true);
    }, HIDE_AFTER_MS);
  }, []);

  const toggle = useCallback(() => {
    const v = videoRef.current;
    if (!v || error) return;
    if (v.ended) v.currentTime = 0;
    if (v.paused) void v.play().catch(() => {});
    else v.pause();
  }, [error]);

  const seekBy = (delta: number) => {
    const v = videoRef.current;
    if (v && duration) v.currentTime = clamp(v.currentTime + delta, 0, duration);
  };
  const seekTo = (sec: number) => {
    const v = videoRef.current;
    if (v && duration) v.currentTime = clamp(sec, 0, duration);
  };
  const setVol = (n: number) => {
    const v = videoRef.current;
    if (!v) return;
    const next = clamp(n, 0, 1);
    v.volume = next;
    v.muted = next === 0;
  };
  const toggleMute = () => {
    const v = videoRef.current;
    if (v) v.muted = !v.muted;
  };
  const toggleFullscreen = () => {
    const stage = stageRef.current;
    if (!stage) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void stage.requestFullscreen?.();
  };
  const changeRate = (r: number) => {
    const v = videoRef.current;
    if (v) v.playbackRate = r;
    setRate(r);
  };
  const changeLevel = (i: number) => {
    if (hlsRef.current) hlsRef.current.currentLevel = i;
    setLevel(i);
    setMenu(null);
  };
  const toggleCaptions = () => setCaptionIdx((i) => (i === -1 ? Math.max(captions.findIndex((c) => c.default), 0) : -1));

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    wake();
    if (e.key === "Escape" && menu) { setMenu(null); return; }
    if (adActive || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!stageRef.current || keyOwnedElsewhere(e.target, stageRef.current, e.key)) return;
    // Space/Enter on one of the player's own buttons is that button's press, not a toggle.
    if ((e.key === " " || e.key === "Enter") && (e.target as HTMLElement).closest("button, [role='menuitemradio'], input")) return;
    const action = hotkeyAction(e.key);
    if (!action) return;
    e.preventDefault();
    switch (action.type) {
      case "toggle": toggle(); break;
      case "seek": seekBy(action.delta); break;
      case "seekTo":
        seekTo(action.fraction === "start" ? 0 : action.fraction === "end" ? duration : duration * action.fraction);
        break;
      case "volume": setVol((videoRef.current?.volume ?? volume) + action.delta); break;
      case "mute": toggleMute(); break;
      case "fullscreen": toggleFullscreen(); break;
      case "captions": if (captions.length) toggleCaptions(); break;
      case "speed": changeRate(stepSpeed(rate, action.dir)); break;
    }
  };

  const syncBuffered = () => {
    const v = videoRef.current;
    if (!v || !v.buffered.length) return setBufferedEnd(0);
    for (let i = 0; i < v.buffered.length; i++) {
      if (v.currentTime >= v.buffered.start(i) && v.currentTime <= v.buffered.end(i)) {
        return setBufferedEnd(v.buffered.end(i));
      }
    }
  };

  const pct = (sec: number) => (duration ? `${clamp((sec / duration) * 100, 0, 100)}%` : "0%");
  const chapter = sectionAt(sections, current);
  const showControls = !idle || !playing || menu !== null || !!error;
  const skipLeft = ad?.skipAfterSec !== undefined ? Math.ceil(ad.skipAfterSec - adElapsed) : null;
  const canSkip = ad?.skipAfterSec !== undefined && skipLeft !== null && skipLeft <= 0;
  const iconBtn = "inline-flex h-9 w-9 items-center justify-center rounded-full text-white hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white";

  return (
    <div
      ref={stageRef}
      role="region"
      aria-label={title ? `${L.player}: ${title}` : L.player}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onMouseMove={wake}
      onMouseLeave={() => playing && menu === null && setIdle(true)}
      onFocus={wake}
      data-idle={idle ? "" : undefined}
      className={cn(
        "relative aspect-video w-full select-none overflow-hidden rounded-lg bg-black text-white outline-none focus-visible:ring-2 focus-visible:ring-primary",
        fullscreen && "rounded-none",
        idle && playing && "cursor-none",
        className,
      )}
    >
      <video
        ref={videoRef}
        className="h-full w-full"
        poster={poster}
        title={title}
        playsInline
        preload="auto"
        controlsList="nodownload nofullscreen noremoteplayback noplaybackrate"
        onClick={() => { if (!adActive) { toggle(); setMenu(null); } }}
        onPlay={() => { setPlaying(true); setEnded(false); cb.current.onPlay?.(); wake(); }}
        onPause={() => { setPlaying(false); setIdle(false); cb.current.onPause?.(); }}
        onEnded={() => { setEnded(true); setPlaying(false); setIdle(false); cb.current.onEnded?.(); }}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          setCurrent(v.currentTime);
          syncBuffered();
          cb.current.onTimeUpdate?.(v.currentTime, v.duration);
        }}
        onDurationChange={(e) => setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
        onLoadedMetadata={(e) => setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
        onProgress={syncBuffered}
        onWaiting={() => setBuffering(true)}
        onCanPlay={() => setBuffering(false)}
        onPlaying={() => setBuffering(false)}
        onSeeked={() => setBuffering(false)}
        onVolumeChange={(e) => { setVolume(e.currentTarget.volume); setMuted(e.currentTarget.muted); }}
        onRateChange={(e) => setRate(e.currentTarget.playbackRate)}
        onError={() => {
          if (!videoRef.current?.getAttribute("src") || expiredNow()) return;
          setError("load");
          setBuffering(false);
          cb.current.onError?.();
        }}
      >
        {captions.map((c) => (
          <track key={c.src} kind="captions" src={c.src} srcLang={c.srclang} label={c.label} />
        ))}
      </video>

      {/* The ad slot: the host's inline ad plays over the stage; the main video is paused underneath. */}
      <div
        data-slot="ad"
        className={cn("absolute inset-0 z-20 bg-black", !adActive && "hidden")}
        aria-hidden={!adActive}
      >
        <video ref={adVideoRef} className="h-full w-full" playsInline />
        {adActive && (
          <>
            <span className="absolute left-3 top-3 rounded bg-black/70 px-2 py-0.5 text-xs font-medium">{L.ad}</span>
            {isSafeHref(ad?.clickThroughHref) && (
              <a
                href={ad?.clickThroughHref}
                target="_blank"
                rel="noopener noreferrer"
                className="absolute left-3 bottom-3 rounded bg-black/70 px-3 py-1.5 text-sm hover:bg-black/85"
              >
                {L.learnMore}
              </a>
            )}
            {skipLeft !== null && (
              <button
                type="button"
                disabled={!canSkip}
                onClick={() => skipAd.current()}
                className="absolute bottom-3 right-3 rounded bg-black/70 px-4 py-2 text-sm font-medium enabled:hover:bg-black/85 disabled:opacity-70"
              >
                {canSkip ? L.skipAd : L.skipAdIn.replace("{n}", String(skipLeft))}
              </button>
            )}
          </>
        )}
      </div>

      {buffering && !error && (
        <div role="status" aria-label={L.buffering} className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <span className="h-10 w-10 animate-spin rounded-full border-4 border-white/30 border-t-white" />
        </div>
      )}

      {error && (
        <div role="alert" className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-black/80 p-4 text-center">
          <Icon name="error" size={32} />
          <p className="text-sm">{error === "expired" ? L.errorExpired : L.errorLoad}</p>
          {error === "load" && (
            <button
              type="button"
              onClick={() => { setError(null); setAttempt((n) => n + 1); }}
              className="rounded-full bg-white px-4 py-1.5 text-sm font-medium text-black hover:bg-white/90"
            >
              {L.retry}
            </button>
          )}
        </div>
      )}

      {!playing && !error && !buffering && !adActive && (
        <button
          type="button"
          aria-label={ended ? L.replay : L.play}
          onClick={toggle}
          className="absolute left-1/2 top-1/2 z-10 inline-flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 hover:bg-black/75 focus-visible:outline-2 focus-visible:outline-white"
        >
          <Icon name={ended ? "replay" : "play_arrow"} size={40} fill />
        </button>
      )}

      {!adActive && (
        <div
          data-controls
          className={cn(
            "absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/80 to-transparent px-3 pb-2 pt-8 transition-opacity",
            showControls ? "opacity-100" : "pointer-events-none opacity-0",
          )}
        >
          {chapter && <p className="mb-1 truncate text-xs text-white/80">{chapter.title}</p>}
          <div className="group relative h-4">
            <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white/25 group-hover:h-1.5">
              <div className="absolute inset-y-0 left-0 rounded-full bg-white/40" style={{ width: pct(bufferedEnd) }} />
              <div className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: pct(current) }} />
              {sections.slice(1).map((s) => (
                <span key={s.startSec} data-section-marker className="absolute inset-y-0 w-0.5 bg-black/60" style={{ left: pct(s.startSec) }} />
              ))}
            </div>
            <input
              type="range"
              aria-label={L.seek}
              aria-valuetext={`${formatTime(current)} / ${formatTime(duration)}`}
              min={0}
              max={duration || 0}
              step={0.1}
              value={Math.min(current, duration || 0)}
              disabled={!duration}
              onChange={(e) => seekTo(Number(e.target.value))}
              onKeyDown={(e) => {
                // Arrows on the slider seek by the player's step, not the browser's.
                if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                  e.preventDefault();
                  e.stopPropagation();
                  seekBy(e.key === "ArrowLeft" ? -ARROW_SEC : ARROW_SEC);
                }
              }}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </div>
          <div className="mt-1 flex items-center gap-1">
            <button type="button" aria-label={ended ? L.replay : playing ? L.pause : L.play} onClick={toggle} className={iconBtn}>
              <Icon name={ended ? "replay" : playing ? "pause" : "play_arrow"} size={24} fill />
            </button>
            <button type="button" aria-label={muted || volume === 0 ? L.unmute : L.mute} onClick={toggleMute} className={iconBtn}>
              <Icon name={muted || volume === 0 ? "volume_off" : volume < 0.5 ? "volume_down" : "volume_up"} size={22} />
            </button>
            <input
              type="range"
              aria-label={L.volume}
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(e) => setVol(Number(e.target.value))}
              className="hidden h-1 w-20 cursor-pointer accent-white sm:block"
            />
            <span className="ml-2 text-xs tabular-nums text-white/90">
              {formatTime(current)} / {formatTime(duration)}
            </span>
            <span className="flex-1" />
            {captions.length > 0 && (
              <MenuButton
                open={menu === "captions"}
                onToggle={() => setMenu(menu === "captions" ? null : "captions")}
                icon="closed_caption"
                label={L.captions}
                active={captionIdx !== -1}
                btnClass={iconBtn}
              >
                <MenuItem checked={captionIdx === -1} onSelect={() => { setCaptionIdx(-1); setMenu(null); }}>{L.captionsOff}</MenuItem>
                {captions.map((c, i) => (
                  <MenuItem key={c.src} checked={captionIdx === i} onSelect={() => { setCaptionIdx(i); setMenu(null); }}>{c.label}</MenuItem>
                ))}
              </MenuButton>
            )}
            {levels.length > 1 && (
              <MenuButton open={menu === "quality"} onToggle={() => setMenu(menu === "quality" ? null : "quality")} icon="high_quality" label={L.quality} btnClass={iconBtn}>
                <MenuItem checked={level === -1} onSelect={() => changeLevel(-1)}>{L.qualityAuto}</MenuItem>
                {levels.map((h, i) => ({ h, i })).sort((a, b) => b.h - a.h).map(({ h, i }) => (
                  <MenuItem key={i} checked={level === i} onSelect={() => changeLevel(i)}>{formatQualityLabel(h)}</MenuItem>
                ))}
              </MenuButton>
            )}
            <MenuButton open={menu === "speed"} onToggle={() => setMenu(menu === "speed" ? null : "speed")} icon="speed" label={L.speed} btnClass={iconBtn}>
              {VIDEO_PLAYER_SPEEDS.map((s) => (
                <MenuItem key={s} checked={rate === s} onSelect={() => { changeRate(s); setMenu(null); }}>{s === 1 ? "1×" : `${s}×`}</MenuItem>
              ))}
            </MenuButton>
            <button type="button" aria-label={fullscreen ? L.exitFullscreen : L.fullscreen} onClick={toggleFullscreen} className={iconBtn}>
              <Icon name={fullscreen ? "fullscreen_exit" : "fullscreen"} size={24} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function MenuButton({
  open, onToggle, icon, label, active, btnClass, children,
}: {
  open: boolean;
  onToggle: () => void;
  icon: string;
  label: string;
  active?: boolean;
  btnClass: string;
  children: React.ReactNode;
}) {
  return (
    <div className="relative">
      <button type="button" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={onToggle} className={cn(btnClass, active && "text-primary-container")}>
        <Icon name={icon} size={22} />
      </button>
      {open && (
        <div role="menu" aria-label={label} className="absolute bottom-full right-0 mb-2 min-w-28 overflow-hidden rounded-lg bg-black/90 py-1 shadow-lg">
          {children}
        </div>
      )}
    </div>
  );
}

function MenuItem({ checked, onSelect, children }: { checked: boolean; onSelect: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={checked}
      onClick={onSelect}
      className={cn("flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-white/15", checked && "font-semibold")}
    >
      <span className="w-4">{checked && <Icon name="check" size={16} />}</span>
      {children}
    </button>
  );
}
