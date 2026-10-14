// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const {
  broadcastSetPageModeMock,
  defaultSettings,
  loadSettingsMock,
  updateSettingsMock,
} = vi.hoisted(() => {
  const settings = {
    enabled: false,
    difficulty: "intermediate" as const,
    density: "medium" as const,
    apiKey: "",
    apiEndpoint: "https://api.openai.com/v1/chat/completions",
    model: "gpt-4o-mini",
    domainBlacklist: ["github.com"],
    debug: false,
  };

  return {
    defaultSettings: settings,
    updateSettingsMock: vi.fn(async (partialSettings: Record<string, unknown>) => ({
      ...settings,
      ...partialSettings,
    })),
    loadSettingsMock: vi.fn(async () => settings),
    broadcastSetPageModeMock: vi.fn(async () => undefined),
  };
});

vi.mock("../../src/config/storage", () => ({
  loadSettings: loadSettingsMock,
  updateSettings: updateSettingsMock,
}));

vi.mock("../../src/shared/message", () => ({
  broadcastSetPageMode: broadcastSetPageModeMock,
}));

const loadReplacementErrorMock = vi.hoisted(() =>
  vi.fn(async (): Promise<{ message: string; failedAt: number } | null> => null),
);

vi.mock("../../src/config/diagnostics", () => ({
  loadReplacementError: loadReplacementErrorMock,
}));

import App from "../../entrypoints/popup/App";

afterEach(() => {
  cleanup();
  broadcastSetPageModeMock.mockClear();
  loadSettingsMock.mockClear();
  updateSettingsMock.mockClear();
  loadReplacementErrorMock.mockReset();
  loadReplacementErrorMock.mockResolvedValue(null);
});

describe("Popup App", () => {
  it("renders the mix-mode switch, segmented groups, and restore button", async () => {
    render(<App />);

    expect(screen.getByRole("switch", { name: "混合模式开关" })).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: "难度" })).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: "密度" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "原文模式 · 还原本页原文" })).toBeInTheDocument();
    expect(screen.getByText("更改即时生效，无需保存")).toBeInTheDocument();
  });

  it("persists and broadcasts mixed mode when the switch is toggled", async () => {
    render(<App />);

    const toggle = screen.getByRole("switch", { name: "混合模式开关" });

    await waitFor(() => {
      expect(toggle).toHaveAttribute("aria-checked", "false");
    });

    fireEvent.click(toggle);

    await waitFor(() => {
      expect(updateSettingsMock).toHaveBeenCalledWith({ enabled: true });
      expect(broadcastSetPageModeMock).toHaveBeenCalledWith("mixed");
    });

    expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText("开 · 插入英文词")).toBeInTheDocument();
  });

  it("shows the off-state chip when the switch starts disabled", async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("关 · 已还原原文")).toBeInTheDocument();
    });
  });

  it("persists difficulty selection from the segmented control", async () => {
    render(<App />);

    const advancedButton = await screen.findByRole("radio", { name: "高级" });

    fireEvent.click(advancedButton);

    await waitFor(() => {
      expect(updateSettingsMock).toHaveBeenCalledWith({ difficulty: "advanced" });
    });

    expect(advancedButton).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: "进阶" })).toHaveAttribute("aria-checked", "false");
  });

  it("persists density selection from the segmented control", async () => {
    render(<App />);

    const highButton = await screen.findByRole("radio", { name: "高" });

    fireEvent.click(highButton);

    await waitFor(() => {
      expect(updateSettingsMock).toHaveBeenCalledWith({ density: "high" });
    });

    expect(highButton).toHaveAttribute("aria-checked", "true");
  });

  it("restores original mode when the restore button is clicked", async () => {
    render(<App />);

    const restoreButton = screen.getByRole("button", { name: "原文模式 · 还原本页原文" });

    fireEvent.click(restoreButton);

    await waitFor(() => {
      expect(updateSettingsMock).toHaveBeenCalledWith({ enabled: false });
      expect(broadcastSetPageModeMock).toHaveBeenCalledWith("original");
    });
  });

  it("renders the settings entry button", async () => {
    render(<App />);

    expect(screen.getByRole("button", { name: "打开设置页" })).toBeInTheDocument();
  });

  it("shows an error banner when a replacement error was recorded", async () => {
    loadReplacementErrorMock.mockResolvedValue({
      message: "Model request failed with status 401",
      failedAt: Date.now(),
    });

    render(<App />);

    const banner = await screen.findByRole("status");

    expect(banner).toHaveTextContent("API Key 无效或没有权限，请到设置页检查");
    expect(screen.getByRole("button", { name: "前往设置修复" })).toBeInTheDocument();
  });

  it("hides the error banner when no error was recorded", async () => {
    render(<App />);

    await waitFor(() => {
      expect(loadReplacementErrorMock).toHaveBeenCalled();
    });

    expect(screen.queryByRole("button", { name: "前往设置修复" })).not.toBeInTheDocument();
  });
});
