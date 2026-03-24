// @vitest-environment jsdom

import { describe, expect, it, vi } from "vitest";

import { createMutationProcessor } from "../../src/content/mutation-observer";

describe("createMutationProcessor", () => {
  it("batches multiple mutations into one scan", async () => {
    const callback = vi.fn();
    const processor = createMutationProcessor(callback);

    processor.enqueue(document.createElement("div"));
    processor.enqueue(document.createElement("div"));

    await new Promise((resolve) => setTimeout(resolve, 900));

    expect(callback).toHaveBeenCalledTimes(1);
  });

  it("normalizes text-node mutations to their parent element", async () => {
    const callback = vi.fn();
    const processor = createMutationProcessor(callback, 10);
    const host: HTMLParagraphElement = document.createElement("p");
    const textNode: Text = document.createTextNode("动态正文");

    host.append(textNode);
    processor.enqueue(textNode);

    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(callback).toHaveBeenCalledWith([host]);
  });
});
