import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VideoPlayer, type VideoPlayerHlsConstructor } from "./VideoPlayer";

const play = vi.fn(() => Promise.resolve());
const pause = vi.fn();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  play.mockClear();
  pause.mockClear();
  Object.defineProperty(HTMLMediaElement.prototype, "play", { configurable: true, value: play });
  Object.defineProperty(HTMLMediaElement.prototype, "pause", { configurable: true, value: pause });
  Object.defineProperty(HTMLMediaElement.prototype, "load", { configurable: true, value: vi.fn() });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const video = (c: HTMLElement) => c.querySelector("video") as HTMLVideoElement;
const withDuration = (v: HTMLVideoElement, d: number) => {
  Object.defineProperty(v, "duration", { configurable: true, value: d });
  fireEvent.durationChange(v);
};

describe("VideoPlayer", () => {
  it("points the element at the attempt URL and is a labelled, focusable region", () => {
    const { container } = render(<VideoPlayer src="https://cdn.test/v.mp4" title="Intro" />);
    expect(video(container).getAttribute("src")).toBe("https://cdn.test/v.mp4");
    const region = screen.getByRole("region");
    expect(region).toHaveAttribute("aria-label", "Video player: Intro");
    expect(region).toHaveAttribute("tabindex", "0");
  });

  it("toggles on the play button and on Space/k, and ignores Space on a player button", () => {
    const { container } = render(<VideoPlayer src="https://cdn.test/v.mp4" />);
    fireEvent.canPlay(video(container));
    fireEvent.click(screen.getAllByRole("button", { name: "Play" })[0]);
    expect(play).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(screen.getByRole("region"), { key: " " });
    expect(play).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(screen.getAllByRole("button", { name: "Play" })[0], { key: " " });
    expect(play).toHaveBeenCalledTimes(2);
  });

  it("seeks with the arrows and number keys, clamped to the duration", () => {
    const { container } = render(<VideoPlayer src="https://cdn.test/v.mp4" />);
    const v = video(container);
    withDuration(v, 100);
    const region = screen.getByRole("region");
    fireEvent.keyDown(region, { key: "ArrowRight" });
    expect(v.currentTime).toBe(5);
    fireEvent.keyDown(region, { key: "l" });
    expect(v.currentTime).toBe(15);
    fireEvent.keyDown(region, { key: "5" });
    expect(v.currentTime).toBe(50);
    fireEvent.keyDown(region, { key: "End" });
    expect(v.currentTime).toBe(100);
    fireEvent.keyDown(region, { key: "ArrowRight" });
    expect(v.currentTime).toBe(100);
  });

  it("mutes with m and steps speed with < >", () => {
    const { container } = render(<VideoPlayer src="https://cdn.test/v.mp4" />);
    const v = video(container);
    const region = screen.getByRole("region");
    fireEvent.keyDown(region, { key: "m" });
    expect(v.muted).toBe(true);
    fireEvent.keyDown(region, { key: ">" });
    fireEvent.rateChange(v);
    expect(v.playbackRate).toBe(1.25);
  });

  it("shows the buffering state until the video can play", () => {
    const { container } = render(<VideoPlayer src="https://cdn.test/v.mp4" />);
    expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument();
    fireEvent.canPlay(video(container));
    expect(screen.queryByRole("status", { name: "Loading" })).toBeNull();
    fireEvent.waiting(video(container));
    expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument();
  });

  it("shows the error state on a media error and Retry re-arms the stream", () => {
    const onError = vi.fn();
    const { container } = render(<VideoPlayer src="https://cdn.test/v.mp4" onError={onError} />);
    fireEvent.error(video(container));
    expect(screen.getByRole("alert")).toHaveTextContent("could not be played");
    expect(onError).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(video(container).getAttribute("src")).toBe("https://cdn.test/v.mp4");
  });

  it("stops with the expired message when the attempt's expiresAt passes", () => {
    const onExpired = vi.fn();
    const at = new Date(Date.now() + 5000).toISOString();
    render(<VideoPlayer src="https://cdn.test/v.mp4" expiresAt={at} onExpired={onExpired} />);
    expect(screen.queryByRole("alert")).toBeNull();
    act(() => { vi.advanceTimersByTime(5001); });
    expect(screen.getByRole("alert")).toHaveTextContent("expired");
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(onExpired).toHaveBeenCalledTimes(1);
  });

  it("is expired at once, without loading the stream, when expiresAt is already past", () => {
    const { container } = render(<VideoPlayer src="https://cdn.test/v.mp4" expiresAt="2000-01-01T00:00:00Z" />);
    expect(screen.getByRole("alert")).toHaveTextContent("expired");
    expect(video(container).getAttribute("src")).toBeNull();
  });

  it("lists captions, picks one and turns them off", () => {
    const { container } = render(
      <VideoPlayer
        src="https://cdn.test/v.mp4"
        captions={[{ src: "/en.vtt", srclang: "en", label: "English" }, { src: "/zh.vtt", srclang: "zh-TW", label: "繁體中文", default: true }]}
      />,
    );
    expect(container.querySelectorAll("track")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Captions" }));
    expect(screen.getByRole("menuitemradio", { name: /繁體中文/ })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("menuitemradio", { name: /English/ }));
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Captions" }));
    expect(screen.getByRole("menuitemradio", { name: /English/ })).toHaveAttribute("aria-checked", "true");
  });

  it("Escape closes an open menu", () => {
    render(<VideoPlayer src="https://cdn.test/v.mp4" />);
    fireEvent.click(screen.getByRole("button", { name: "Speed" }));
    expect(screen.getByRole("menu")).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("region"), { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("marks section boundaries and names the current chapter", () => {
    const { container } = render(
      <VideoPlayer
        src="https://cdn.test/v.mp4"
        sections={[{ startSec: 0, endSec: 30, title: "Intro" }, { startSec: 30, endSec: 90, title: "Main" }]}
      />,
    );
    withDuration(video(container), 90);
    expect(container.querySelectorAll("[data-section-marker]")).toHaveLength(1);
    expect(screen.getByText("Intro")).toBeInTheDocument();
    Object.defineProperty(video(container), "currentTime", { configurable: true, value: 45 });
    fireEvent.timeUpdate(video(container));
    expect(screen.getByText("Main")).toBeInTheDocument();
  });

  it("fullscreens the stage, not the bare video", () => {
    render(<VideoPlayer src="https://cdn.test/v.mp4" />);
    const region = screen.getByRole("region");
    const req = vi.fn(() => Promise.resolve());
    region.requestFullscreen = req;
    fireEvent.click(screen.getByRole("button", { name: "Fullscreen" }));
    expect(req).toHaveBeenCalledTimes(1);
  });

  it("uses hls.js when handed in and the browser has no native HLS; offers quality", async () => {
    const handlers: Record<string, (e: string, d: unknown) => void> = {};
    const hls = {
      levels: [{ height: 360 }, { height: 1080 }], currentLevel: -1,
      on: vi.fn((ev: string, fn: (e: string, d: unknown) => void) => { handlers[ev] = fn; }),
      loadSource: vi.fn(), attachMedia: vi.fn(), destroy: vi.fn(),
    };
    const Hls = Object.assign(vi.fn(() => hls), {
      isSupported: () => true,
      Events: { MANIFEST_PARSED: "manifest", ERROR: "error" },
    }) as unknown as VideoPlayerHlsConstructor;
    const { container, unmount } = render(<VideoPlayer src="https://cdn.test/v.m3u8" loadHls={() => Promise.resolve(Hls)} />);
    await act(async () => { await Promise.resolve(); });
    expect(hls.loadSource).toHaveBeenCalledWith("https://cdn.test/v.m3u8");
    expect(hls.attachMedia).toHaveBeenCalledWith(video(container));
    act(() => handlers.manifest("manifest", {}));
    fireEvent.click(screen.getByRole("button", { name: "Quality" }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: /360p/ }));
    expect(hls.currentLevel).toBe(0);
    act(() => handlers.error("error", { fatal: true }));
    expect(screen.getByRole("alert")).toBeInTheDocument();
    unmount();
    expect(hls.destroy).toHaveBeenCalled();
  });

  describe("ad slot", () => {
    it("pauses the video, plays the ad, and reports ended; hotkeys are off meanwhile", () => {
      const onAdEnd = vi.fn();
      const { container } = render(
        <VideoPlayer src="https://cdn.test/v.mp4" ad={{ src: "https://cdn.test/ad.mp4" }} onAdEnd={onAdEnd} />,
      );
      const [main, adVideo] = Array.from(container.querySelectorAll("video"));
      expect(pause).toHaveBeenCalled();
      expect(adVideo.getAttribute("src")).toBe("https://cdn.test/ad.mp4");
      expect(screen.queryByRole("button", { name: "Skip ad" })).toBeNull();
      play.mockClear();
      fireEvent.keyDown(screen.getByRole("region"), { key: " " });
      expect(play).not.toHaveBeenCalled();
      fireEvent.ended(adVideo);
      expect(onAdEnd).toHaveBeenCalledWith("ended");
      expect(main).toBeTruthy();
      expect(play).toHaveBeenCalledTimes(1); // the video resumes
    });

    it("offers Skip only after skipAfterSec", () => {
      const onAdEnd = vi.fn();
      const { container } = render(
        <VideoPlayer src="https://cdn.test/v.mp4" ad={{ src: "https://cdn.test/ad.mp4", skipAfterSec: 5 }} onAdEnd={onAdEnd} />,
      );
      const adVideo = container.querySelectorAll("video")[1];
      expect(screen.getByRole("button", { name: "Skip in 5s" })).toBeDisabled();
      Object.defineProperty(adVideo, "currentTime", { configurable: true, value: 5 });
      fireEvent.timeUpdate(adVideo);
      fireEvent.click(screen.getByRole("button", { name: "Skip ad" }));
      expect(onAdEnd).toHaveBeenCalledWith("skipped");
    });

    it("reports failed when the ad errors, and resumes the video only if it was playing", () => {
      const onAdEnd = vi.fn();
      const { container } = render(
        <VideoPlayer src="https://cdn.test/v.mp4" ad={{ src: "https://cdn.test/ad.mp4" }} onAdEnd={onAdEnd} />,
      );
      play.mockClear();
      fireEvent.error(container.querySelectorAll("video")[1]);
      expect(onAdEnd).toHaveBeenCalledWith("failed");
      expect(play).not.toHaveBeenCalled(); // it was not playing before the ad
    });

    it("follows a click-through only for https or same-origin paths", () => {
      const { rerender } = render(
        <VideoPlayer src="https://cdn.test/v.mp4" ad={{ src: "https://cdn.test/ad.mp4", clickThroughHref: "javascript:alert(1)" }} />,
      );
      expect(screen.queryByRole("link", { name: "Learn more" })).toBeNull();
      rerender(<VideoPlayer src="https://cdn.test/v.mp4" ad={{ src: "https://cdn.test/ad.mp4", clickThroughHref: "https://brand.test/x" }} />);
      expect(screen.getByRole("link", { name: "Learn more" })).toHaveAttribute("rel", "noopener noreferrer");
    });
  });

  it("takes host labels", () => {
    render(<VideoPlayer src="https://cdn.test/v.mp4" labels={{ fullscreen: "全螢幕" }} />);
    expect(screen.getByRole("button", { name: "全螢幕" })).toBeInTheDocument();
  });
});
