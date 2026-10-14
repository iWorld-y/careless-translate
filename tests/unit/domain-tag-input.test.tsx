// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DomainTagInput, normalizeDomain } from "../../entrypoints/options/DomainTagInput";

afterEach(() => {
  cleanup();
});

describe("normalizeDomain", () => {
  it("lowercases and strips protocol, path, and query", () => {
    expect(normalizeDomain("https://Example.com/docs?q=1")).toBe("example.com");
    expect(normalizeDomain("HTTP://MAIL.Example.ORG/")).toBe("mail.example.org");
    expect(normalizeDomain("  example.com  ")).toBe("example.com");
  });

  it("keeps bare domains untouched apart from casing", () => {
    expect(normalizeDomain("GitHub.Com")).toBe("github.com");
  });
});

describe("DomainTagInput", () => {
  it("renders existing domains as tags with remove buttons", () => {
    render(<DomainTagInput domains={["github.com"]} onChange={vi.fn()} />);

    expect(screen.getByText("github.com")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "移除 github.com" })).toBeInTheDocument();
  });

  it("adds a domain on Enter after normalizing it", () => {
    const onChange = vi.fn();
    render(<DomainTagInput domains={[]} onChange={onChange} />);

    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "https://Example.com/docs" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(onChange).toHaveBeenCalledWith(["example.com"]);
  });

  it("ignores empty and duplicate domains", () => {
    const onChange = vi.fn();
    render(<DomainTagInput domains={["github.com"]} onChange={onChange} />);

    const input = screen.getByRole("textbox");

    fireEvent.change(input, { target: { value: "github.com" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: "   " } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("commits pending input on blur", () => {
    const onChange = vi.fn();
    render(<DomainTagInput domains={[]} onChange={onChange} />);

    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "arxiv.org" } });
    fireEvent.blur(input);

    expect(onChange).toHaveBeenCalledWith(["arxiv.org"]);
  });

  it("removes a tag when its remove button is clicked", () => {
    const onChange = vi.fn();
    render(
      <DomainTagInput domains={["github.com", "arxiv.org"]} onChange={onChange} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "移除 github.com" }));

    expect(onChange).toHaveBeenCalledWith(["arxiv.org"]);
  });

  it("removes the last tag on Backspace when input is empty", () => {
    const onChange = vi.fn();
    render(<DomainTagInput domains={["github.com", "arxiv.org"]} onChange={onChange} />);

    const input = screen.getByRole("textbox");
    fireEvent.keyDown(input, { key: "Backspace" });

    expect(onChange).toHaveBeenCalledWith(["github.com"]);
  });

  it("does not remove tags on Backspace while input has text", () => {
    const onChange = vi.fn();
    render(<DomainTagInput domains={["github.com"]} onChange={onChange} />);

    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "a" } });
    fireEvent.keyDown(input, { key: "Backspace" });

    expect(onChange).not.toHaveBeenCalled();
  });
});
