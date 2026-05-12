import { evaluateModel } from "./models";
import type { CurvePoint, FitResult, OutputRange, Point } from "../types";

export function autoOutputRange(points: readonly Point[], defaultPointCount: number): OutputRange {
  if (points.length === 0) return { start: null, end: null, step: null, isCustom: false };
  const xs = points.map((point) => point.x);
  const start = Math.min(...xs);
  const end = Math.max(...xs);
  const divisions = Math.max(defaultPointCount - 1, 1);
  return {
    start,
    end,
    step: start === end ? 1 : (end - start) / divisions,
    isCustom: false,
  };
}

export function generatedPointCount(range: OutputRange): number {
  if (range.start === null || range.end === null || range.step === null || range.step === 0) return 0;
  const span = range.end - range.start;
  if (span === 0) return 1;
  if (Math.sign(span) !== Math.sign(range.step)) return 0;
  return Math.max(0, Math.floor(span / range.step) + 1);
}

export function generateCurvePoints(range: OutputRange, fitResult: FitResult | null): CurvePoint[] {
  if (!fitResult) return [];
  const count = Math.min(generatedPointCount(range), 100_000);
  const { start, step, end } = range;
  if (count <= 0 || start === null || step === null) return [];

  return Array.from({ length: count }, (_, index) => {
    const x = index === count - 1 && end !== null ? end : start + step * index;
    return {
      x,
      y: evaluateModel(fitResult.modelId, x, fitResult.params),
    };
  });
}
