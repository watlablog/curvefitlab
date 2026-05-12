import { validateRows } from "../data/parseData";
import { fitModel } from "../fit/models";
import type { WorkerRequest, WorkerResponse } from "../types";

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const { requestId, rows, selectedModelId, runFit } = event.data;
  const dataset = validateRows(rows);
  let fitResult: WorkerResponse["fitResult"] = null;
  let fitError: WorkerResponse["fitError"] = null;

  if (runFit && dataset.invalidCells.length === 0 && dataset.validPoints.length >= 2) {
    try {
      fitResult = fitModel(selectedModelId, dataset.validPoints);
    } catch (error) {
      fitError = error instanceof Error ? error.message : "Fit failed.";
    }
  } else if (dataset.invalidCells.length > 0) {
    fitError = "Fix invalid cells before graphing or fitting.";
  }

  const response: WorkerResponse = {
    requestId,
    dataset,
    fitResult,
    fitError,
  };

  self.postMessage(response);
};

export {};
