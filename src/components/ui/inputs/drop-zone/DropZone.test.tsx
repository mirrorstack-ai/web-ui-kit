import { render, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { DropZone } from "./DropZone";

function renderDropZone(
  props: Partial<Parameters<typeof DropZone>[0]> = {},
) {
  const onFiles = props.onFiles ?? vi.fn();
  return {
    onFiles,
    ...render(<DropZone onFiles={onFiles} {...props} />),
  };
}

describe("DropZone", () => {
  it("renders with default content", () => {
    const { getByText } = renderDropZone();
    expect(getByText("Drag and drop files here")).toBeInTheDocument();
    expect(getByText("or click to browse")).toBeInTheDocument();
  });

  it("calls onFiles when file input changes", () => {
    const onFiles = vi.fn();
    const { container } = renderDropZone({ onFiles });
    const input = container.querySelector(
      "input[type='file']",
    ) as HTMLInputElement;
    const file = new File(["hello"], "test.txt", { type: "text/plain" });

    fireEvent.change(input, { target: { files: [file] } });

    expect(onFiles).toHaveBeenCalledWith([file]);
  });

  it("respects disabled state", () => {
    const { container } = renderDropZone({ disabled: true });
    const zone = container.firstChild as HTMLElement;
    expect(zone.getAttribute("aria-disabled")).toBe("true");
    expect(zone.getAttribute("class")).toContain("opacity-50");
  });
});

describe("DropZone refusals", () => {
  const png = new File(["ok"], "a.png", { type: "image/png" });
  const big = new File(["0123456789"], "big.png", { type: "image/png" });
  const text = new File(["no"], "notes.txt", { type: "text/plain" });

  const pick = (container: HTMLElement, files: File[]) =>
    fireEvent.change(container.querySelector("input[type='file']") as HTMLInputElement, {
      target: { files },
    });

  it("reports each refused file with its reason, and passes the rest on", () => {
    const onReject = vi.fn();
    const { container, onFiles } = renderDropZone({ accept: "image/*", maxSize: 5, onReject });

    pick(container, [png, big, text]);

    expect(onReject).toHaveBeenCalledWith([
      { file: big, reason: "size" },
      { file: text, reason: "type" },
    ]);
    expect(onFiles).toHaveBeenCalledWith([png]);
  });

  it("does not call onReject when every file is accepted", () => {
    const onReject = vi.fn();
    const { container } = renderDropZone({ accept: "image/*", onReject });

    pick(container, [png]);

    expect(onReject).not.toHaveBeenCalled();
  });
});
