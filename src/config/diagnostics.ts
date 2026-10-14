import { hasChromeStorage } from "./storage-env";

export interface RuntimeDiagnostic {
  message: string;
  failedAt: number;
}

const DIAGNOSTICS_KEY = "lastReplacementError" as const;
const DIAGNOSTIC_TTL_MS: number = 30_000;

let memoryDiagnostic: RuntimeDiagnostic | null = null;

function isExpired(diagnostic: RuntimeDiagnostic, now: number): boolean {
  return now - diagnostic.failedAt > DIAGNOSTIC_TTL_MS;
}

export async function recordReplacementError(message: string): Promise<void> {
  const diagnostic: RuntimeDiagnostic = {
    message,
    failedAt: Date.now(),
  };

  memoryDiagnostic = diagnostic;

  if (!hasChromeStorage()) {
    return;
  }

  await chrome.storage.local.set({
    [DIAGNOSTICS_KEY]: diagnostic,
  });
}

export async function clearReplacementError(): Promise<void> {
  memoryDiagnostic = null;

  if (!hasChromeStorage()) {
    return;
  }

  await chrome.storage.local.remove(DIAGNOSTICS_KEY);
}

export async function loadReplacementError(): Promise<RuntimeDiagnostic | null> {
  if (memoryDiagnostic) {
    return memoryDiagnostic;
  }

  if (!hasChromeStorage()) {
    return null;
  }

  const result: { lastReplacementError?: RuntimeDiagnostic } = await chrome.storage.local.get(
    DIAGNOSTICS_KEY,
  );
  const diagnostic: RuntimeDiagnostic | undefined = result.lastReplacementError;

  if (!diagnostic || typeof diagnostic.message !== "string" || typeof diagnostic.failedAt !== "number") {
    return null;
  }

  if (isExpired(diagnostic, Date.now())) {
    await clearReplacementError();
    return null;
  }

  return diagnostic;
}
