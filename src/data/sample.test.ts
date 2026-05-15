import { describe, expect, it } from "vitest";
import { FIT_MODELS, fitModel } from "../fit/models";
import { validateRows } from "./parseData";
import { createSampleRows } from "./sample";

describe("model sample rows", () => {
  it("creates valid numeric rows for every fit model", () => {
    for (const model of FIT_MODELS) {
      const dataset = validateRows(createSampleRows(model.id));
      expect(dataset.invalidCells, model.id).toHaveLength(0);
      expect(dataset.validPoints.length, model.id).toBeGreaterThanOrEqual(10);
      expect(dataset.xMin, model.id).not.toBeNull();
      expect(dataset.xMax, model.id).not.toBeNull();
      expect(dataset.yMin, model.id).not.toBeNull();
      expect(dataset.yMax, model.id).not.toBeNull();
    }
  });

  it("fits each model-specific sample with the matching model", () => {
    for (const model of FIT_MODELS) {
      const dataset = validateRows(createSampleRows(model.id));
      const fit = fitModel(model.id, dataset.validPoints);
      expect(fit.modelId).toBe(model.id);
      expect(fit.metrics.rmse, model.id).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(fit.metrics.rmse), model.id).toBe(true);
      expect(fit.params.every((param) => Number.isFinite(param.value)), model.id).toBe(true);
    }
  });

  it("keeps the default sample as a linear data set", () => {
    expect(createSampleRows()).toEqual(createSampleRows("linear"));
  });

  it("uses the seed to vary sample noise", () => {
    expect(createSampleRows("gaussian", 100)).toEqual(createSampleRows("gaussian", 100));
    expect(createSampleRows("gaussian", 100)).not.toEqual(createSampleRows("gaussian", 101));
  });
});
