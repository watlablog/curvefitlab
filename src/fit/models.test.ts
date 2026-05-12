import { describe, expect, it } from "vitest";
import { fitModel } from "./models";

describe("least squares models", () => {
  it("fits y = 2x + 1 exactly with the linear model", () => {
    const points = Array.from({ length: 10 }, (_, index) => ({
      x: index,
      y: 2 * index + 1,
    }));
    const fit = fitModel("linear", points);
    expect(fit.params.find((param) => param.key === "a")?.value).toBeCloseTo(2, 10);
    expect(fit.params.find((param) => param.key === "b")?.value).toBeCloseTo(1, 10);
    expect(fit.metrics.r2).toBeCloseTo(1, 10);
    expect(fit.metrics.rmse).toBeCloseTo(0, 10);
  });

  it("fits a quadratic model", () => {
    const points = Array.from({ length: 12 }, (_, index) => {
      const x = index - 5;
      return { x, y: 3 * x * x - 2 * x + 4 };
    });
    const fit = fitModel("poly2", points);
    expect(fit.params[0].value).toBeCloseTo(3, 8);
    expect(fit.params[1].value).toBeCloseTo(-2, 8);
    expect(fit.params[2].value).toBeCloseTo(4, 8);
  });
});
