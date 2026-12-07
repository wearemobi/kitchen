import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import StationTimer from "../src/components/kds/StationTimer";

const NOW = Date.parse("2026-10-26T12:00:00Z");
const iso = (minutesAgo: number) => new Date(NOW - minutesAgo * 60_000).toISOString();

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("StationTimer (SPEC-KSAT6)", () => {
  it("renders high-contrast style when active tab is selected", () => {
    render(<StationTimer startedAt={iso(10)} active />);
    const timer = screen.getByTestId("station-timer");
    expect(timer).toHaveAttribute("data-active", "true");
    expect(timer.className).toContain("bg-black/20");
    expect(timer.className).toContain("text-white");
    expect(timer.className).not.toContain("text-emerald-400");
  });

  it("uses level style when not active", () => {
    render(<StationTimer startedAt={iso(10)} active={false} />);
    const timer = screen.getByTestId("station-timer");
    expect(timer).toHaveAttribute("data-active", "false");
    expect(timer).toHaveAttribute("data-level", "green");
    expect(timer.className).toContain("text-emerald-400");
    expect(timer.className).not.toContain("bg-black/20");
  });
});
