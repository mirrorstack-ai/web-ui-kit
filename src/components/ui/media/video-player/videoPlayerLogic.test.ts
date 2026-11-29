import { describe, expect, it } from "vitest";
import { formatQualityLabel, formatTime, hotkeyAction, keyOwnedElsewhere, msUntilExpiry, sectionAt, stepSpeed } from "./videoPlayerLogic";

describe("videoPlayerLogic", () => {
  it("maps keys to actions and leaves others alone", () => {
    expect(hotkeyAction(" ")).toEqual({ type: "toggle" });
    expect(hotkeyAction("ArrowRight")).toEqual({ type: "seek", delta: 5 });
    expect(hotkeyAction("j")).toEqual({ type: "seek", delta: -10 });
    expect(hotkeyAction("5")).toEqual({ type: "seekTo", fraction: 0.5 });
    expect(hotkeyAction("End")).toEqual({ type: "seekTo", fraction: "end" });
    expect(hotkeyAction("x")).toBeNull();
    expect(hotkeyAction("Tab")).toBeNull();
  });

  it("formats time", () => {
    expect(formatTime(65)).toBe("1:05");
    expect(formatTime(3723)).toBe("1:02:03");
    expect(formatTime(NaN)).toBe("0:00");
    expect(formatTime(-4)).toBe("0:00");
  });

  it("steps speed within the menu and from normal when off-menu", () => {
    expect(stepSpeed(1, 1)).toBe(1.25);
    expect(stepSpeed(2, 1)).toBe(2);
    expect(stepSpeed(0.5, -1)).toBe(0.5);
    expect(stepSpeed(3, 1)).toBe(1.25);
  });

  it("labels qualities", () => {
    expect(formatQualityLabel(1080)).toBe("1080p");
    expect(formatQualityLabel(2160)).toBe("4K");
  });

  it("reads expiry", () => {
    expect(msUntilExpiry(undefined, 0)).toBeNull();
    expect(msUntilExpiry("nope", 0)).toBeNull();
    expect(msUntilExpiry("2026-01-01T00:00:10Z", Date.parse("2026-01-01T00:00:00Z"))).toBe(10_000);
  });

  it("finds the section: start inclusive, end exclusive", () => {
    const s = [{ startSec: 0, endSec: 10, title: "a" }, { startSec: 10, endSec: 20, title: "b" }];
    expect(sectionAt(s, 10)?.title).toBe("b");
    expect(sectionAt(s, 20)).toBeUndefined();
  });

  it("leaves Space to a host button outside the stage but not one inside", () => {
    const stage = document.createElement("div");
    const inside = document.createElement("button");
    stage.append(inside);
    const outside = document.createElement("button");
    document.body.append(stage, outside);
    expect(keyOwnedElsewhere(outside, stage, " ")).toBe(true);
    expect(keyOwnedElsewhere(inside, stage, " ")).toBe(false);
    expect(keyOwnedElsewhere(outside, stage, "m")).toBe(false);
  });
});
