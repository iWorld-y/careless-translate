// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const storageGetMock = vi.fn();
const storageSetMock = vi.fn(async () => undefined);
const storageRemoveMock = vi.fn(async () => undefined);

function installChromeStorage(): void {
  (globalThis as Record<string, unknown>).chrome = {
    storage: {
      local: {
        get: storageGetMock,
        set: storageSetMock,
        remove: storageRemoveMock,
      },
    },
  };
}

function uninstallChromeStorage(): void {
  delete (globalThis as Record<string, unknown>).chrome;
}

async function loadModule(): Promise<typeof import("../../src/config/diagnostics")> {
  return import("../../src/config/diagnostics");
}

describe("runtime diagnostics", () => {
  beforeEach(() => {
    vi.resetModules();
    storageGetMock.mockReset();
    storageSetMock.mockClear();
    storageRemoveMock.mockClear();
  });

  afterEach(() => {
    uninstallChromeStorage();
  });

  it("records an error and clears it after a success", async () => {
    installChromeStorage();
    storageGetMock.mockResolvedValue({});
    const diagnostics: typeof import("../../src/config/diagnostics") = await loadModule();

    await diagnostics.recordReplacementError("Model request failed with status 401");

    expect(storageSetMock).toHaveBeenCalledWith({
      lastReplacementError: expect.objectContaining({
        message: "Model request failed with status 401",
      }),
    });

    await diagnostics.clearReplacementError();

    expect(storageRemoveMock).toHaveBeenCalledWith("lastReplacementError");
  });

  it("returns the stored diagnostic when present", async () => {
    installChromeStorage();
    storageGetMock.mockResolvedValue({
      lastReplacementError: { message: "boom", failedAt: Date.now() },
    });
    const diagnostics: typeof import("../../src/config/diagnostics") = await loadModule();

    const diagnostic: import("../../src/config/diagnostics").RuntimeDiagnostic | null =
      await diagnostics.loadReplacementError();

    expect(diagnostic?.message).toBe("boom");
  });

  it("drops diagnostics older than the TTL", async () => {
    installChromeStorage();
    storageGetMock.mockResolvedValue({
      lastReplacementError: { message: "stale", failedAt: Date.now() - 60_000 },
    });
    const diagnostics: typeof import("../../src/config/diagnostics") = await loadModule();

    const diagnostic: import("../../src/config/diagnostics").RuntimeDiagnostic | null =
      await diagnostics.loadReplacementError();

    expect(diagnostic).toBeNull();
    expect(storageRemoveMock).toHaveBeenCalledWith("lastReplacementError");
  });

  it("survives missing chrome.storage (memory fallback)", async () => {
    const diagnostics: typeof import("../../src/config/diagnostics") = await loadModule();

    await diagnostics.recordReplacementError("offline");

    const diagnostic: import("../../src/config/diagnostics").RuntimeDiagnostic | null =
      await diagnostics.loadReplacementError();

    expect(diagnostic?.message).toBe("offline");

    await diagnostics.clearReplacementError();

    expect(await diagnostics.loadReplacementError()).toBeNull();
  });
});
