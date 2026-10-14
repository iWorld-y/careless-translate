// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { ExtensionSettings } from "../../src/domain/types";

const { loadSettingsMock, saveSettingsMock, storedSettings, sendMessageMock } = vi.hoisted(() => {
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
    sendMessageMock: vi.fn(),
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
  sendMessageMock.mockReset();
  delete (globalThis as Record<string, unknown>).chrome;
});

describe("Options App: layout", () => {
  it("renders grouped cards without decorative sections", async () => {
    render(<App />);

    expect(await screen.findByRole("region", { name: "模型服务" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "站点黑名单" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "保存设置" })).toBeInTheDocument();

    // 装饰层已移除
    expect(screen.queryByText("Settings Studio")).not.toBeInTheDocument();
    expect(screen.queryByText("PRO FLOW")).not.toBeInTheDocument();
    expect(screen.queryByText("Real-time semantic context enabled")).not.toBeInTheDocument();
  });

  it("keeps endpoint and model side by side without preset UI", async () => {
    render(<App />);

    const modelInput = await screen.findByLabelText("模型");

    expect(screen.getByLabelText("LLM Endpoint")).toBeInTheDocument();
    expect(modelInput).not.toHaveAttribute("list");
    expect(screen.getByRole("region", { name: "模型服务" })).toContainElement(modelInput);

    // 预设已移除：不再渲染预设按钮组
    expect(screen.queryByRole("group", { name: "服务商预设" })).not.toBeInTheDocument();
  });
});

describe("Options App: connection test", () => {
  it("sends a test message and shows success feedback", async () => {
    sendMessageMock.mockImplementationOnce((_message: unknown, respond: (r: unknown) => void) => {
      respond({ ok: true });
    });
    (globalThis as Record<string, unknown>).chrome = {
      runtime: { sendMessage: sendMessageMock },
    };

    render(<App />);

    fireEvent.click(await screen.findByRole("button", { name: "测试连接" }));

    await waitFor(() => {
      expect(screen.getByText("连接成功 · 模型可用")).toBeInTheDocument();
    });

    expect(sendMessageMock).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "careless-translate:test-connection",
        payload: {
          apiEndpoint: storedSettings.apiEndpoint,
          apiKey: storedSettings.apiKey,
          model: storedSettings.model,
        },
      }),
      expect.any(Function),
    );
  });

  it("shows invalid-key feedback when the backend reports auth failure", async () => {
    sendMessageMock.mockImplementationOnce((_message: unknown, respond: (r: unknown) => void) => {
      respond({ ok: false, errorCode: "invalid-key" });
    });
    (globalThis as Record<string, unknown>).chrome = {
      runtime: { sendMessage: sendMessageMock },
    };

    render(<App />);

    fireEvent.click(await screen.findByRole("button", { name: "测试连接" }));

    await waitFor(() => {
      expect(screen.getByText("API Key 无效或没有权限")).toBeInTheDocument();
    });
  });

  it("disables the test button while a test is running", async () => {
    const pendingRespond: { respond: ((r: unknown) => void) | null } = { respond: null };
    sendMessageMock.mockImplementationOnce((_message: unknown, respond: (r: unknown) => void) => {
      pendingRespond.respond = respond;
    });
    (globalThis as Record<string, unknown>).chrome = {
      runtime: { sendMessage: sendMessageMock },
    };

    render(<App />);

    const testButton = screen.getByRole("button", { name: "测试连接" });

    fireEvent.click(testButton);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "测试中…" })).toBeDisabled();
    });

    pendingRespond.respond?.({ ok: true });

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "测试连接" })).toBeEnabled();
    });
  });
});

describe("Options App: blacklist tag input", () => {
  it("renders stored domains as tags instead of a textarea", async () => {
    render(<App />);

    await screen.findByText("github.com");

    expect(screen.getByText("mail.google.com")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "移除 github.com" })).toBeInTheDocument();
    expect(document.querySelector("textarea")).toBeNull();
  });

  it("adds a normalized domain to the draft and saves it", async () => {
    render(<App />);

    const tagInput = await screen.findByRole("textbox", { name: "域名黑名单" });

    fireEvent.change(tagInput, { target: { value: "https://Example.com/docs" } });
    fireEvent.keyDown(tagInput, { key: "Enter" });

    await waitFor(() => {
      expect(screen.getByText("example.com")).toBeInTheDocument();
    });

    expect(saveSettingsMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "保存设置" }));

    await waitFor(() => {
      expect(saveSettingsMock).toHaveBeenCalledWith({
        ...storedSettings,
        domainBlacklist: ["github.com", "mail.google.com", "example.com"],
      });
    });
  });

  it("removes a domain tag and saves the change", async () => {
    render(<App />);

    fireEvent.click(await screen.findByRole("button", { name: "移除 github.com" }));
    fireEvent.click(screen.getByRole("button", { name: "保存设置" }));

    await waitFor(() => {
      expect(saveSettingsMock).toHaveBeenCalledWith({
        ...storedSettings,
        domainBlacklist: ["mail.google.com"],
      });
    });
  });
});

describe("Options App: save bar", () => {
  it("toggles the API key field visibility", async () => {
    render(<App />);

    const input = await screen.findByLabelText("API Key");

    expect(input).toHaveAttribute("type", "password");

    fireEvent.click(screen.getByRole("button", { name: "显示密钥" }));

    expect(input).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: "隐藏密钥" })).toBeInTheDocument();
  });

  it("shows dirty state only after an edit and disables buttons otherwise", async () => {
    render(<App />);

    const saveButton = await screen.findByRole("button", { name: "保存设置" });

    expect(saveButton).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("设置已保存");

    fireEvent.change(screen.getByLabelText("模型"), { target: { value: "claude-3-7-sonnet" } });

    expect(saveButton).toBeEnabled();
    expect(screen.getByRole("status")).toHaveTextContent("有未保存的修改");
  });

  it("restores the loaded settings and status when cancel is clicked", async () => {
    render(<App />);

    const modelInput = await screen.findByLabelText("模型");

    fireEvent.change(modelInput, { target: { value: "gemini-2.5-pro" } });
    expect(modelInput).toHaveValue("gemini-2.5-pro");

    fireEvent.click(screen.getByRole("button", { name: "取消更改" }));

    await waitFor(() => {
      expect(modelInput).toHaveValue(storedSettings.model);
    });

    expect(screen.getByRole("status")).toHaveTextContent("设置已保存");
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
