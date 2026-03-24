// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { ExtensionSettings } from "../../src/domain/types";

const { loadSettingsMock, saveSettingsMock, storedSettings } = vi.hoisted(() => {
  const settings: ExtensionSettings = {
    enabled: true,
    difficulty: "intermediate",
    density: "medium",
    apiKey: "secret-key",
    apiEndpoint: "https://api.openai.com/v1/chat/completions",
    model: "gpt-4o-mini",
    domainBlacklist: ["github.com", "mail.google.com"],
    debug: false,
  };

  return {
    storedSettings: settings,
    loadSettingsMock: vi.fn(async () => ({
      ...settings,
      domainBlacklist: [...settings.domainBlacklist],
    })),
    saveSettingsMock: vi.fn(async () => undefined),
  };
});

vi.mock("../../src/config/storage", () => ({
  loadSettings: loadSettingsMock,
  saveSettings: saveSettingsMock,
}));

import App from "../../entrypoints/options/App";

afterEach(() => {
  cleanup();
  loadSettingsMock.mockClear();
  saveSettingsMock.mockClear();
});

describe("Options App", () => {
  it("renders the reference-inspired sections after loading settings", async () => {
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Settings" })).toBeInTheDocument();
    expect(screen.getByText("API Configuration")).toBeInTheDocument();
    expect(screen.getByText("Blacklist / 黑名单")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "保存设置" })).toBeInTheDocument();
  });

  it("toggles the API key field visibility", async () => {
    render(<App />);

    const input = await screen.findByLabelText("API Key");

    expect(input).toHaveAttribute("type", "password");

    fireEvent.click(screen.getByRole("button", { name: "显示密钥" }));

    expect(input).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: "隐藏密钥" })).toBeInTheDocument();
  });

  it("saves edited settings only when the save button is clicked", async () => {
    render(<App />);

    const endpointInput = await screen.findByLabelText("LLM Endpoint");
    const modelInput = screen.getByLabelText("模型");
    const blacklistInput = screen.getByLabelText("域名黑名单");

    fireEvent.change(endpointInput, { target: { value: "https://api.longcat.chat/openai/v1/chat/completions" } });
    fireEvent.change(modelInput, { target: { value: "claude-3-7-sonnet" } });
    fireEvent.change(blacklistInput, { target: { value: "example.com\nnews.ycombinator.com" } });

    expect(saveSettingsMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "保存设置" }));

    await waitFor(() => {
      expect(saveSettingsMock).toHaveBeenCalledWith({
        ...storedSettings,
        apiEndpoint: "https://api.longcat.chat/openai/v1/chat/completions",
        model: "claude-3-7-sonnet",
        domainBlacklist: ["example.com", "news.ycombinator.com"],
      });
    });
  });

  it("restores the loaded settings when cancel is clicked", async () => {
    render(<App />);

    const modelInput = await screen.findByLabelText("模型");

    fireEvent.change(modelInput, { target: { value: "gemini-2.5-pro" } });
    expect(modelInput).toHaveValue("gemini-2.5-pro");

    fireEvent.click(screen.getByRole("button", { name: "取消更改" }));

    await waitFor(() => {
      expect(modelInput).toHaveValue(storedSettings.model);
    });

    expect(saveSettingsMock).not.toHaveBeenCalled();
  });

  it("locks editable fields while saving to avoid overwriting newer input", async () => {
    const saveController: { resolve: (() => void) | null } = { resolve: null };

    saveSettingsMock.mockImplementationOnce(async () => {
      await new Promise<void>((resolve) => {
        saveController.resolve = resolve;
      });
    });

    render(<App />);

    const modelInput = await screen.findByLabelText("模型");

    fireEvent.change(modelInput, { target: { value: "claude-3-7-sonnet" } });
    fireEvent.click(screen.getByRole("button", { name: "保存设置" }));

    await waitFor(() => {
      expect(modelInput).toBeDisabled();
    });

    fireEvent.change(modelInput, { target: { value: "gemini-2.5-pro" } });
    expect(modelInput).toHaveValue("claude-3-7-sonnet");

    if (!saveController.resolve) {
      throw new Error("Save promise did not initialize");
    }

    saveController.resolve();

    await waitFor(() => {
      expect(modelInput).not.toBeDisabled();
    });
  });
});
