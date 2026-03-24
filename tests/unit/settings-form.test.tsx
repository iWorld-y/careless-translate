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

import App from "../../entrypoints/popup/App";

afterEach(() => {
  cleanup();
  broadcastSetPageModeMock.mockClear();
  loadSettingsMock.mockClear();
  updateSettingsMock.mockClear();
});

describe("Popup App", () => {
  it("renders enable switch and selectors", () => {
    render(<App />);

    expect(screen.getByText("混合模式")).toBeInTheDocument();
    expect(screen.getByLabelText("难度")).toBeInTheDocument();
    expect(screen.getByLabelText("密度")).toBeInTheDocument();
  });

  it("broadcasts mixed mode immediately when enabling current page", async () => {
    render(<App />);

    const checkbox = screen.getByLabelText("混合模式");

    await waitFor(() => {
      expect(checkbox).not.toBeChecked();
    });

    fireEvent.click(checkbox);

    await waitFor(() => {
      expect(broadcastSetPageModeMock).toHaveBeenCalledWith("mixed");
    });
  });
});
