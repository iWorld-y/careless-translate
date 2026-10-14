# Options Page Refresh Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Rebuild the extension options page so it visually follows the provided settings reference while preserving the existing settings model and storage flow.

**Architecture:** Keep the options page as a single React entrypoint in `entrypoints/options/App.tsx`, but split the logic into draft state, save/reset handlers, and presentational sections that mirror the reference design. Store persistence continues to use `loadSettings` and `saveSettings`, while tests validate the new structure and explicit save interaction.

**Tech Stack:** React 19, TypeScript, WXT, Vitest, Testing Library

---

### Task 1: Lock the target behavior with tests

**Files:**
- Modify: `tests/unit/options-form.test.tsx`

**Step 1: Write the failing test**

Add tests for:
- loading stored settings into the options page;
- rendering the editorial title and section headings from the new layout;
- toggling API key visibility;
- saving endpoint/model/blacklist changes only when the save action is triggered;
- resetting draft edits when the cancel action is triggered.

**Step 2: Run test to verify it fails**

Run: `pnpm exec vitest run tests/unit/options-form.test.tsx`
Expected: FAIL because the current page does not contain the new sections or save/cancel workflow.

### Task 2: Rebuild the options page UI and state flow

**Files:**
- Modify: `entrypoints/options/App.tsx`

**Step 1: Replace immediate persistence with draft state**

Load settings once, keep editable draft state, compute the blacklist textarea value from that draft, and only persist via `saveSettings` when the user presses the primary action.

**Step 2: Implement the reference-inspired layout**

Add:
- branded header;
- editorial intro block;
- API configuration card;
- blacklist card;
- decorative panel;
- sticky footer action bar.

**Step 3: Keep compatible labels and accessible controls**

Retain label text needed by existing tests and flows (`API Key`, `LLM Endpoint`, `模型`, `域名黑名单`) while adapting them into the new design.

### Task 3: Verify the implementation

**Files:**
- Test: `tests/unit/options-form.test.tsx`

**Step 1: Run targeted checks**

Run: `pnpm exec vitest run tests/unit/options-form.test.tsx`
Expected: PASS

**Step 2: Run type checking**

Run: `pnpm exec tsc --noEmit`
Expected: PASS
