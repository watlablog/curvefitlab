import type { CurvePoint, Point } from "../types";

export type PlotBounds = {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
};

export type PlotScale = {
  bounds: PlotBounds;
  xTicks: number[];
  yTicks: number[];
  xStep: number;
  yStep: number;
};

const NICE_FACTORS = [1, 2, 2.5, 5, 10] as const;
const NUMERIC_EPSILON = 1e-12;

export function computePlotScale(
  points: readonly Point[],
  curve: readonly CurvePoint[],
  targetXTicks = 6,
  targetYTicks = 6,
): PlotScale {
  const bounds = computePlotDomain(points, curve);
  const xTickResult = computeNiceTicks(bounds.xMin, bounds.xMax, targetXTicks);
  const yTickResult = computeNiceTicks(bounds.yMin, bounds.yMax, targetYTicks);
  return {
    bounds,
    xTicks: xTickResult.ticks,
    yTicks: yTickResult.ticks,
    xStep: xTickResult.step,
    yStep: yTickResult.step,
  };
}

export function computePlotDomain(points: readonly Point[], curve: readonly CurvePoint[]): PlotBounds {
  let xMin = Number.POSITIVE_INFINITY;
  let xMax = Number.NEGATIVE_INFINITY;
  let yMin = Number.POSITIVE_INFINITY;
  let yMax = Number.NEGATIVE_INFINITY;

  for (const point of points) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
    xMin = Math.min(xMin, point.x);
    xMax = Math.max(xMax, point.x);
    yMin = Math.min(yMin, point.y);
    yMax = Math.max(yMax, point.y);
  }

  for (const point of curve) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
    xMin = Math.min(xMin, point.x);
    xMax = Math.max(xMax, point.x);
    yMin = Math.min(yMin, point.y);
    yMax = Math.max(yMax, point.y);
  }

  if (!Number.isFinite(xMin) || !Number.isFinite(yMin)) {
    return { xMin: 0, xMax: 1, yMin: 0, yMax: 1 };
  }

  const xDomain = expandDomain(xMin, xMax, 0.04);
  const yDomain = expandDomain(yMin, yMax, 0.08);
  return {
    xMin: xDomain.min,
    xMax: xDomain.max,
    yMin: yDomain.min,
    yMax: yDomain.max,
  };
}

export function computeNiceTicks(
  min: number,
  max: number,
  targetTicks = 6,
): { ticks: number[]; step: number } {
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return { ticks: [0, 1], step: 1 };
  }
  if (min > max) return computeNiceTicks(max, min, targetTicks);

  const domain = min === max ? expandDomain(min, max, 0.05) : { min, max };
  const span = Math.max(domain.max - domain.min, NUMERIC_EPSILON);
  const step = chooseNiceStep(span, targetTicks);
  const tolerance = Math.abs(step) * 1e-10;
  const start = Math.ceil((domain.min - tolerance) / step) * step;
  const end = Math.floor((domain.max + tolerance) / step) * step;
  const ticks: number[] = [];

  for (let value = start; value <= end + tolerance; value += step) {
    const rounded = roundTick(value, step);
    if (rounded < domain.min - tolerance || rounded > domain.max + tolerance) continue;
    if (ticks.length === 0 || Math.abs(rounded - ticks[ticks.length - 1]) > tolerance) {
      ticks.push(cleanNegativeZero(rounded, step));
    }
  }

  if (ticks.length === 0) {
    ticks.push(cleanNegativeZero(roundTick((domain.min + domain.max) / 2, step), step));
  }

  return { ticks, step };
}

export function formatTick(value: number, step: number): string {
  const cleaned = cleanNegativeZero(value, step);
  const absValue = Math.abs(cleaned);
  if (absValue !== 0 && (absValue >= 1e6 || absValue < 1e-4)) {
    return cleaned.toExponential(3).replace(/\.?0+e/, "e").replace("e+", "e");
  }

  const decimals = decimalsForStep(step);
  return cleaned
    .toFixed(decimals)
    .replace(/(\.\d*?[1-9])0+$/, "$1")
    .replace(/\.0+$/, "")
    .replace(/^-0$/, "0");
}

function expandDomain(min: number, max: number, paddingRatio: number): { min: number; max: number } {
  if (min === max) {
    const pad = Math.max(Math.abs(min) * 0.05, 1);
    return { min: min - pad, max: max + pad };
  }
  const pad = Math.max((max - min) * paddingRatio, NUMERIC_EPSILON);
  return { min: min - pad, max: max + pad };
}

function chooseNiceStep(span: number, targetTicks: number): number {
  const targetIntervals = Math.max(targetTicks - 1, 1);
  const rawStep = span / targetIntervals;
  const power = 10 ** Math.floor(Math.log10(rawStep));
  const normalized = rawStep / power;
  const factor = NICE_FACTORS.find((candidate) => normalized <= candidate) ?? 10;
  return factor * power;
}

function roundTick(value: number, step: number): number {
  const decimals = Math.min(decimalsForStep(step) + 2, 14);
  return Number(value.toFixed(decimals));
}

function decimalsForStep(step: number): number {
  const absStep = Math.abs(step);
  if (!Number.isFinite(absStep) || absStep === 0) return 0;
  const exponent = Math.floor(Math.log10(absStep));
  const normalized = absStep / 10 ** exponent;
  const factorDecimals = Number.isInteger(Math.round(normalized * 10) / 10) ? 0 : 1;
  return Math.min(Math.max(factorDecimals - exponent, 0), 12);
}

function cleanNegativeZero(value: number, step: number): number {
  return Math.abs(value) <= Math.abs(step) * 1e-10 ? 0 : value;
}
