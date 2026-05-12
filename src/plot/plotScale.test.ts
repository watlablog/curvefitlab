import { describe, expect, it } from "vitest";
import { computeNiceTicks, computePlotDomain, formatTick } from "./plotScale";

describe("plot scale", () => {
  it("does not extend 0-9 x-axis ticks to 10", () => {
    const { ticks } = computeNiceTicks(0, 9, 6);
    expect(ticks).not.toContain(10);
    expect(ticks.every((tick) => tick >= 0 && tick <= 9)).toBe(true);
  });

  it("prunes ticks outside padded 0-9 domains", () => {
    const { ticks } = computeNiceTicks(-0.36, 9.36, 6);
    expect(ticks).not.toContain(10);
    expect(ticks.every((tick) => tick >= -0.36 && tick <= 9.36)).toBe(true);
  });

  it("handles negative domains without leaking outside the view", () => {
    const { ticks } = computeNiceTicks(-4.4, 3.2, 6);
    expect(ticks.every((tick) => tick >= -4.4 && tick <= 3.2)).toBe(true);
  });

  it("handles small decimal ranges", () => {
    const { ticks, step } = computeNiceTicks(0.001, 0.009, 5);
    expect(ticks.every((tick) => tick >= 0.001 && tick <= 0.009)).toBe(true);
    expect(formatTick(ticks[0], step)).not.toBe("-0");
  });

  it("expands zero-width domains around the center", () => {
    const domain = computePlotDomain([{ x: 5, y: -2 }], []);
    expect(domain.xMin).toBeLessThan(5);
    expect(domain.xMax).toBeGreaterThan(5);
    expect(domain.yMin).toBeLessThan(-2);
    expect(domain.yMax).toBeGreaterThan(-2);
  });

  it("formats negative zero as zero", () => {
    expect(formatTick(-0, 1)).toBe("0");
    expect(formatTick(-1e-13, 1)).toBe("0");
  });
});
