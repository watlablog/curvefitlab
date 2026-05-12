import { describe, expect, it } from "vitest";
import { createHundredThousandRows } from "../data/sample";
import { validateRows } from "../data/parseData";
import { fitModel } from "./models";

describe("large dataset baseline", () => {
  it("validates and fits 100k rows with the linear model", { timeout: 10_000 }, () => {
    const dataset = validateRows(createHundredThousandRows());
    expect(dataset.validPoints).toHaveLength(100_000);
    expect(dataset.invalidCells).toHaveLength(0);

    const fit = fitModel("linear", dataset.validPoints);
    expect(fit.params[0].value).toBeGreaterThan(2);
    expect(fit.params[0].value).toBeLessThan(3);
    expect(fit.metrics.r2).toBeGreaterThan(0.99);
  });
});
