// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import App from "../../entrypoints/options/App";

describe("Options App", () => {
  it("renders endpoint input", () => {
    render(<App />);

    expect(screen.getByLabelText("LLM Endpoint")).toBeInTheDocument();
  });
});
