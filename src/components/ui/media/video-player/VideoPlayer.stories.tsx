import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { VideoPlayer, type VideoPlayerAd } from "./VideoPlayer";

// Public sample media: the player is fed DATA (URL, expiry, sections, captions), like a video-core attempt.
const MP4 = "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4";
const AD = "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4";

const meta: Meta<typeof VideoPlayer> = {
  title: "UI/Media/VideoPlayer",
  component: VideoPlayer,
  args: {
    src: MP4,
    title: "Big Buck Bunny",
    sections: [
      { startSec: 0, endSec: 60, title: "Intro" },
      { startSec: 60, endSec: 300, title: "The meadow" },
      { startSec: 300, endSec: 596, title: "The rodents" },
    ],
  },
  parameters: { layout: "padded" },
  decorators: [(Story) => <div className="max-w-3xl"><Story /></div>],
};
export default meta;
type Story = StoryObj<typeof VideoPlayer>;

export const Default: Story = {};

/** An attempt that lapses 8 s from now: the player stops with the expired message and calls `onExpired`. */
export const ExpiringAttempt: Story = {
  render: (args) => <VideoPlayer {...args} expiresAt={new Date(Date.now() + 8000).toISOString()} />,
};

/** A stream that cannot load: the error state with Retry. */
export const LoadError: Story = { args: { src: "https://example.invalid/missing.mp4" } };

export const Localized: Story = {
  args: { labels: { play: "播放", pause: "暫停", fullscreen: "全螢幕", speed: "速度", errorLoad: "無法播放此影片。" } },
};

/** The host declares an inline ad: it plays over the stage, Skip appears after 5 s, then the video resumes. */
export const InlineAd: Story = {
  render: (args) => {
    const [ad, setAd] = useState<VideoPlayerAd | null>({ src: AD, skipAfterSec: 5, clickThroughHref: "https://mirrorstack.ai" });
    return (
      <div className="flex flex-col gap-2">
        <VideoPlayer {...args} ad={ad} onAdEnd={() => setAd(null)} />
        <button type="button" className="self-start text-sm underline" onClick={() => setAd({ src: AD, skipAfterSec: 5 })}>
          Play the ad again
        </button>
      </div>
    );
  },
};
