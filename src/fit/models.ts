import type { FitModel, FitParameter, FitResult, Point, ResidualRow } from "../types";
import { formatNumber } from "../utils/format";

type InternalModel = FitModel & {
  minPoints: number;
  fit: (points: Point[]) => number[];
  evaluate: (x: number, params: number[]) => number;
  fittedText: (params: number[]) => string;
  fittedLatex: (params: number[]) => string;
  clampParams?: (params: number[]) => number[];
  sampleLimit?: number;
};

export const FIT_MODELS: FitModel[] = [
  model("linear"),
  model("poly2"),
  model("poly3"),
  model("exp-decay"),
  model("first-rise"),
  model("first-decay"),
  model("gaussian"),
  model("lorentzian"),
  model("damped-oscillation"),
];

export function getFitModel(modelId: string): FitModel {
  return model(modelId);
}

export function evaluateModel(modelId: string, x: number, params: readonly FitParameter[] | readonly number[]): number {
  const values = params.map((param: FitParameter | number) => (typeof param === "number" ? param : param.value));
  return model(modelId).evaluate(x, values);
}

export function fitModel(modelId: string, points: Point[]): FitResult {
  const definition = model(modelId);
  const required = definition.minPoints;
  if (points.length < required) {
    throw new Error(`${definition.name} requires at least ${required} valid points.`);
  }

  const sorted = [...points].sort((a, b) => a.x - b.x);
  const params = definition.fit(sorted);
  const residuals = sorted.map<ResidualRow>((point) => {
    const yFit = definition.evaluate(point.x, params);
    return {
      x: point.x,
      yRaw: point.y,
      yFit,
      residual: point.y - yFit,
    };
  });

  return {
    modelId: definition.id,
    modelName: definition.name,
    axisLabels: definition.axisLabels,
    params: definition.parameterDefinitions.map((param, index) => ({
      ...param,
      value: params[index],
    })),
    metrics: calculateMetrics(residuals),
    residuals,
    equationText: definition.equationText,
    equationLatex: definition.equationLatex,
    fittedEquationText: definition.fittedText(params),
    fittedEquationLatex: definition.fittedLatex(params),
    fitWarnings:
      definition.sampleLimit && points.length > definition.sampleLimit
        ? [
            `${definition.name} used ${definition.sampleLimit.toLocaleString()} evenly sampled rows for nonlinear optimization, then evaluated metrics on all valid rows.`,
          ]
        : [],
  };
}

function model(modelId: string): InternalModel {
  const definitions = internalModels();
  const found = definitions.find((entry) => entry.id === modelId);
  if (!found) return definitions[0];
  return found;
}

function internalModels(): InternalModel[] {
  return [
    {
      id: "linear",
      name: "Linear",
      description: "Straight-line least squares fit.",
      axisLabels: { x: "x", y: "y" },
      equationText: "y = a x + b",
      equationLatex: "y = ax + b",
      parameterDefinitions: [
        { key: "a", labelText: "a", labelLatex: "a" },
        { key: "b", labelText: "b", labelLatex: "b" },
      ],
      defaultPointCount: 200,
      minPoints: 2,
      fit: (points) => polynomialFit(points, 1),
      evaluate: (x, params) => params[0] * x + params[1],
      fittedText: ([a, b]) => `y = ${formatNumber(a)} * x + ${formatNumber(b)}`,
      fittedLatex: ([a, b]) => `y = ${formatNumber(a)}x + ${formatNumber(b)}`,
    },
    {
      id: "poly2",
      name: "Polynomial 2nd order",
      description: "Quadratic least squares fit.",
      axisLabels: { x: "x", y: "y" },
      equationText: "y = a2 x^2 + a1 x + a0",
      equationLatex: "y = a_2 x^2 + a_1 x + a_0",
      parameterDefinitions: [
        { key: "a2", labelText: "a2", labelLatex: "a_2" },
        { key: "a1", labelText: "a1", labelLatex: "a_1" },
        { key: "a0", labelText: "a0", labelLatex: "a_0" },
      ],
      defaultPointCount: 240,
      minPoints: 3,
      fit: (points) => polynomialFit(points, 2),
      evaluate: (x, params) => params[0] * x * x + params[1] * x + params[2],
      fittedText: ([a2, a1, a0]) =>
        `y = ${formatNumber(a2)} * x^2 + ${formatNumber(a1)} * x + ${formatNumber(a0)}`,
      fittedLatex: ([a2, a1, a0]) =>
        `y = ${formatNumber(a2)}x^2 + ${formatNumber(a1)}x + ${formatNumber(a0)}`,
    },
    {
      id: "poly3",
      name: "Polynomial 3rd order",
      description: "Cubic least squares fit.",
      axisLabels: { x: "x", y: "y" },
      equationText: "y = a3 x^3 + a2 x^2 + a1 x + a0",
      equationLatex: "y = a_3 x^3 + a_2 x^2 + a_1 x + a_0",
      parameterDefinitions: [
        { key: "a3", labelText: "a3", labelLatex: "a_3" },
        { key: "a2", labelText: "a2", labelLatex: "a_2" },
        { key: "a1", labelText: "a1", labelLatex: "a_1" },
        { key: "a0", labelText: "a0", labelLatex: "a_0" },
      ],
      defaultPointCount: 280,
      minPoints: 4,
      fit: (points) => polynomialFit(points, 3),
      evaluate: (x, params) => params[0] * x ** 3 + params[1] * x * x + params[2] * x + params[3],
      fittedText: ([a3, a2, a1, a0]) =>
        `y = ${formatNumber(a3)} * x^3 + ${formatNumber(a2)} * x^2 + ${formatNumber(a1)} * x + ${formatNumber(a0)}`,
      fittedLatex: ([a3, a2, a1, a0]) =>
        `y = ${formatNumber(a3)}x^3 + ${formatNumber(a2)}x^2 + ${formatNumber(a1)}x + ${formatNumber(a0)}`,
    },
    nonlinearModel({
      id: "exp-decay",
      name: "Exponential Decay",
      description: "Temperature-style exponential decay with offset.",
      axisLabels: { x: "t", y: "T" },
      equationText: "T = T_inf + A * exp(-t / tau)",
      equationLatex: "T = T_{\\infty} + A e^{-t/\\tau}",
      parameterDefinitions: [
        { key: "T_inf", labelText: "T_inf", labelLatex: "T_{\\infty}" },
        { key: "A", labelText: "A", labelLatex: "A" },
        { key: "tau", labelText: "tau", labelLatex: "\\tau" },
      ],
      defaultPointCount: 240,
      minPoints: 4,
      initialGuess: (points) => {
        const range = xRange(points);
        const first = points[0].y;
        const last = points[points.length - 1].y;
        return [last, first - last, Math.max(range / 3, 1e-9)];
      },
      evaluate: (x, [y0, a, tau]) => y0 + a * Math.exp(-x / Math.max(Math.abs(tau), 1e-12)),
      fittedText: ([y0, a, tau]) =>
        `T = ${formatNumber(y0)} + ${formatNumber(a)} * exp(-t / ${formatNumber(Math.abs(tau))})`,
      fittedLatex: ([y0, a, tau]) =>
        `T = ${formatNumber(y0)} + ${formatNumber(a)} e^{-t/${formatNumber(Math.abs(tau))}}`,
      clampParams: ([y0, a, tau]) => [y0, a, Math.max(Math.abs(tau), 1e-12)],
    }),
    nonlinearModel({
      id: "first-rise",
      name: "First-order Rise",
      description: "First-order temperature rise toward equilibrium.",
      axisLabels: { x: "t", y: "T" },
      equationText: "T = T_inf - (T_inf - T0) * exp(-t / tau)",
      equationLatex: "T(t) = T_{\\infty} - \\left(T_{\\infty} - T_0\\right)e^{-t/\\tau}",
      parameterDefinitions: [
        { key: "T_inf", labelText: "T_inf", labelLatex: "T_{\\infty}" },
        { key: "T0", labelText: "T0", labelLatex: "T_0" },
        { key: "tau", labelText: "tau", labelLatex: "\\tau" },
      ],
      defaultPointCount: 240,
      minPoints: 4,
      initialGuess: (points) => {
        const range = xRange(points);
        const first = points[0].y;
        const last = points[points.length - 1].y;
        return [last, first, Math.max(range / 3, 1e-9)];
      },
      evaluate: (x, [tInf, t0, tau]) =>
        tInf - (tInf - t0) * Math.exp(-x / Math.max(Math.abs(tau), 1e-12)),
      fittedText: ([tInf, t0, tau]) =>
        `T = ${formatNumber(tInf)} - (${formatNumber(tInf)} - ${formatNumber(t0)}) * exp(-t / ${formatNumber(Math.abs(tau))})`,
      fittedLatex: ([tInf, t0, tau]) =>
        `T = ${formatNumber(tInf)} - \\left(${formatNumber(tInf)} - ${formatNumber(t0)}\\right)e^{-t/${formatNumber(Math.abs(tau))}}`,
      clampParams: ([tInf, t0, tau]) => [tInf, t0, Math.max(Math.abs(tau), 1e-12)],
    }),
    nonlinearModel({
      id: "first-decay",
      name: "First-order Decay",
      description: "First-order temperature decay toward equilibrium.",
      axisLabels: { x: "t", y: "T" },
      equationText: "T = T_inf - (T_inf - T0) * exp(-t / tau)",
      equationLatex: "T(t) = T_{\\infty} - \\left(T_{\\infty} - T_0\\right)e^{-t/\\tau}",
      parameterDefinitions: [
        { key: "T_inf", labelText: "T_inf", labelLatex: "T_{\\infty}" },
        { key: "T0", labelText: "T0", labelLatex: "T_0" },
        { key: "tau", labelText: "tau", labelLatex: "\\tau" },
      ],
      defaultPointCount: 240,
      minPoints: 4,
      initialGuess: (points) => {
        const range = xRange(points);
        const first = points[0].y;
        const last = points[points.length - 1].y;
        return [last, first, Math.max(range / 3, 1e-9)];
      },
      evaluate: (x, [tInf, t0, tau]) =>
        tInf - (tInf - t0) * Math.exp(-x / Math.max(Math.abs(tau), 1e-12)),
      fittedText: ([tInf, t0, tau]) =>
        `T = ${formatNumber(tInf)} - (${formatNumber(tInf)} - ${formatNumber(t0)}) * exp(-t / ${formatNumber(Math.abs(tau))})`,
      fittedLatex: ([tInf, t0, tau]) =>
        `T = ${formatNumber(tInf)} - \\left(${formatNumber(tInf)} - ${formatNumber(t0)}\\right)e^{-t/${formatNumber(Math.abs(tau))}}`,
      clampParams: ([tInf, t0, tau]) => [tInf, t0, Math.max(Math.abs(tau), 1e-12)],
    }),
    nonlinearModel({
      id: "gaussian",
      name: "Gaussian",
      description: "Gaussian peak with baseline.",
      axisLabels: { x: "x", y: "I" },
      equationText: "I = I0 + A * exp(-((x - mu)^2) / (2 * sigma^2))",
      equationLatex: "I = I_0 + A \\exp\\left(-\\frac{(x-\\mu)^2}{2\\sigma^2}\\right)",
      parameterDefinitions: [
        { key: "I0", labelText: "I0", labelLatex: "I_0" },
        { key: "A", labelText: "A", labelLatex: "A" },
        { key: "mu", labelText: "mu", labelLatex: "\\mu" },
        { key: "sigma", labelText: "sigma", labelLatex: "\\sigma" },
      ],
      defaultPointCount: 320,
      minPoints: 5,
      initialGuess: (points) => {
        const extrema = yExtrema(points);
        return [extrema.minY, extrema.maxY - extrema.minY, extrema.maxPoint.x, Math.max(xRange(points) / 6, 1e-9)];
      },
      evaluate: (x, [y0, a, mu, sigma]) =>
        y0 + a * Math.exp(-((x - mu) ** 2) / (2 * Math.max(Math.abs(sigma), 1e-12) ** 2)),
      fittedText: ([y0, a, mu, sigma]) =>
        `I = ${formatNumber(y0)} + ${formatNumber(a)} * exp(-((x - ${formatNumber(mu)})^2) / (2 * ${formatNumber(Math.abs(sigma))}^2))`,
      fittedLatex: ([y0, a, mu, sigma]) =>
        `I = ${formatNumber(y0)} + ${formatNumber(a)} \\exp\\left(-\\frac{(x-${formatNumber(mu)})^2}{2${formatNumber(Math.abs(sigma))}^2}\\right)`,
      clampParams: ([y0, a, mu, sigma]) => [y0, a, mu, Math.max(Math.abs(sigma), 1e-12)],
    }),
    nonlinearModel({
      id: "lorentzian",
      name: "Lorentzian",
      description: "Lorentzian peak with baseline.",
      axisLabels: { x: "x", y: "I" },
      equationText: "I = I0 + A / (1 + ((x - x0) / gamma)^2)",
      equationLatex: "I = I_0 + \\frac{A}{1 + \\left(\\frac{x-x_0}{\\gamma}\\right)^2}",
      parameterDefinitions: [
        { key: "I0", labelText: "I0", labelLatex: "I_0" },
        { key: "A", labelText: "A", labelLatex: "A" },
        { key: "x0", labelText: "x0", labelLatex: "x_0" },
        { key: "gamma", labelText: "gamma", labelLatex: "\\gamma" },
      ],
      defaultPointCount: 320,
      minPoints: 5,
      initialGuess: (points) => {
        const extrema = yExtrema(points);
        return [extrema.minY, extrema.maxY - extrema.minY, extrema.maxPoint.x, Math.max(xRange(points) / 10, 1e-9)];
      },
      evaluate: (x, [y0, a, x0, gamma]) => {
        const width = Math.max(Math.abs(gamma), 1e-12);
        return y0 + a / (1 + ((x - x0) / width) ** 2);
      },
      fittedText: ([y0, a, x0, gamma]) =>
        `I = ${formatNumber(y0)} + ${formatNumber(a)} / (1 + ((x - ${formatNumber(x0)}) / ${formatNumber(Math.abs(gamma))})^2)`,
      fittedLatex: ([y0, a, x0, gamma]) =>
        `I = ${formatNumber(y0)} + \\frac{${formatNumber(a)}}{1 + \\left(\\frac{x-${formatNumber(x0)}}{${formatNumber(Math.abs(gamma))}}\\right)^2}`,
      clampParams: ([y0, a, x0, gamma]) => [y0, a, x0, Math.max(Math.abs(gamma), 1e-12)],
    }),
    nonlinearModel({
      id: "damped-oscillation",
      name: "Damped Oscillation",
      description: "Exponentially damped sinusoidal response.",
      axisLabels: { x: "t", y: "x" },
      equationText: "x = x0 + A * exp(-lambda * t) * sin(omega * t + phi)",
      equationLatex: "x = x_0 + A e^{-\\lambda t}\\sin(\\omega t + \\phi)",
      parameterDefinitions: [
        { key: "x0", labelText: "x0", labelLatex: "x_0" },
        { key: "A", labelText: "A", labelLatex: "A" },
        { key: "lambda", labelText: "lambda", labelLatex: "\\lambda" },
        { key: "omega", labelText: "omega", labelLatex: "\\omega" },
        { key: "phi", labelText: "phi", labelLatex: "\\phi" },
      ],
      defaultPointCount: 500,
      minPoints: 8,
      initialGuess: (points) => {
        const extrema = yExtrema(points);
        const range = Math.max(xRange(points), 1e-9);
        return [
          mean(points.map((point) => point.y)),
          (extrema.maxY - extrema.minY) / 2,
          1 / range,
          estimateOmega(points),
          0,
        ];
      },
      evaluate: (x, [y0, a, lambda, omega, phi]) =>
        y0 + a * Math.exp(-Math.max(lambda, 0) * x) * Math.sin(omega * x + phi),
      fittedText: ([y0, a, lambda, omega, phi]) =>
        `x = ${formatNumber(y0)} + ${formatNumber(a)} * exp(-${formatNumber(Math.max(lambda, 0))} * t) * sin(${formatNumber(omega)} * t + ${formatNumber(phi)})`,
      fittedLatex: ([y0, a, lambda, omega, phi]) =>
        `x = ${formatNumber(y0)} + ${formatNumber(a)} e^{-${formatNumber(Math.max(lambda, 0))}t}\\sin(${formatNumber(omega)}t + ${formatNumber(phi)})`,
      clampParams: ([y0, a, lambda, omega, phi]) => [y0, a, Math.max(lambda, 0), omega, phi],
      sampleLimit: 3_000,
    }),
  ];
}

function nonlinearModel(
  definition: Omit<InternalModel, "fit"> & {
    initialGuess: (points: Point[]) => number[];
  },
): InternalModel {
  return {
    ...definition,
    sampleLimit: definition.sampleLimit ?? 5_000,
    fit: (points) => {
      const sample = samplePoints(points, definition.sampleLimit ?? 5_000);
      return levenbergMarquardt(
        sample,
        definition.initialGuess(points),
        definition.evaluate,
        definition.clampParams,
      );
    },
  };
}

function polynomialFit(points: Point[], degree: 1 | 2 | 3): number[] {
  const xs = points.map((point) => point.x);
  const xMean = mean(xs);
  const xScale = Math.max(...xs.map((x) => Math.abs(x - xMean)), 1);
  const columns = degree + 1;
  const matrix = Array.from({ length: columns }, () => Array.from({ length: columns }, () => 0));
  const vector = Array.from({ length: columns }, () => 0);

  for (const point of points) {
    const z = (point.x - xMean) / xScale;
    const basis = polynomialBasis(z, degree);
    for (let row = 0; row < columns; row += 1) {
      vector[row] += basis[row] * point.y;
      for (let col = 0; col < columns; col += 1) {
        matrix[row][col] += basis[row] * basis[col];
      }
    }
  }

  const scaled = solveLinearSystem(matrix, vector);
  return convertScaledPolynomial(scaled, degree, xMean, xScale);
}

function polynomialBasis(z: number, degree: 1 | 2 | 3): number[] {
  if (degree === 1) return [z, 1];
  if (degree === 2) return [z * z, z, 1];
  return [z ** 3, z * z, z, 1];
}

function convertScaledPolynomial(coeffs: number[], degree: 1 | 2 | 3, meanX: number, scaleX: number): number[] {
  if (degree === 1) {
    const [a, b] = coeffs;
    return [a / scaleX, b - (a * meanX) / scaleX];
  }

  if (degree === 2) {
    const [a2, a1, a0] = coeffs;
    return [
      a2 / scaleX ** 2,
      a1 / scaleX - (2 * a2 * meanX) / scaleX ** 2,
      a0 - (a1 * meanX) / scaleX + (a2 * meanX ** 2) / scaleX ** 2,
    ];
  }

  const [a3, a2, a1, a0] = coeffs;
  return [
    a3 / scaleX ** 3,
    a2 / scaleX ** 2 - (3 * a3 * meanX) / scaleX ** 3,
    a1 / scaleX - (2 * a2 * meanX) / scaleX ** 2 + (3 * a3 * meanX ** 2) / scaleX ** 3,
    a0 - (a1 * meanX) / scaleX + (a2 * meanX ** 2) / scaleX ** 2 - (a3 * meanX ** 3) / scaleX ** 3,
  ];
}

function levenbergMarquardt(
  points: Point[],
  initial: number[],
  evaluate: (x: number, params: number[]) => number,
  clampParams?: (params: number[]) => number[],
): number[] {
  let params = sanitizeParams(clampParams ? clampParams(initial) : initial);
  let lambda = 1e-2;
  let current = sse(points, params, evaluate);
  const count = params.length;

  for (let iteration = 0; iteration < 80; iteration += 1) {
    const jtj = Array.from({ length: count }, () => Array.from({ length: count }, () => 0));
    const jtr = Array.from({ length: count }, () => 0);

    for (const point of points) {
      const yFit = evaluate(point.x, params);
      if (!Number.isFinite(yFit)) continue;
      const residual = point.y - yFit;
      const derivatives = numericalDerivatives(point.x, params, evaluate);

      for (let row = 0; row < count; row += 1) {
        const j = derivatives[row];
        jtr[row] += j * residual;
        for (let col = 0; col < count; col += 1) {
          jtj[row][col] += j * derivatives[col];
        }
      }
    }

    for (let index = 0; index < count; index += 1) {
      jtj[index][index] += lambda * Math.max(1, Math.abs(jtj[index][index]));
    }

    const delta = solveLinearSystem(jtj, jtr);
    if (delta.some((value) => !Number.isFinite(value))) break;

    const candidate = sanitizeParams(
      clampParams ? clampParams(params.map((value, index) => value + delta[index])) : params.map((value, index) => value + delta[index]),
    );
    const next = sse(points, candidate, evaluate);

    if (Number.isFinite(next) && next < current) {
      const improvement = Math.abs(current - next) / Math.max(current, 1);
      params = candidate;
      current = next;
      lambda = Math.max(lambda / 3, 1e-9);
      if (improvement < 1e-9) break;
    } else {
      lambda = Math.min(lambda * 5, 1e12);
    }
  }

  return params;
}

function numericalDerivatives(
  x: number,
  params: number[],
  evaluate: (x: number, params: number[]) => number,
): number[] {
  const base = evaluate(x, params);
  return params.map((value, index) => {
    const step = Math.max(Math.abs(value) * 1e-6, 1e-6);
    const next = [...params];
    next[index] = value + step;
    const y = evaluate(x, next);
    return Number.isFinite(y) && Number.isFinite(base) ? (y - base) / step : 0;
  });
}

function sse(points: Point[], params: number[], evaluate: (x: number, params: number[]) => number): number {
  let total = 0;
  for (const point of points) {
    const yFit = evaluate(point.x, params);
    const residual = point.y - yFit;
    if (!Number.isFinite(residual)) return Number.POSITIVE_INFINITY;
    total += residual * residual;
  }
  return total;
}

function calculateMetrics(residuals: ResidualRow[]) {
  const yValues = residuals.map((row) => row.yRaw);
  const yMean = mean(yValues);
  let ssRes = 0;
  let ssTot = 0;
  let abs = 0;
  let maxAbsResidual = 0;

  for (const row of residuals) {
    ssRes += row.residual ** 2;
    ssTot += (row.yRaw - yMean) ** 2;
    const absResidual = Math.abs(row.residual);
    abs += absResidual;
    maxAbsResidual = Math.max(maxAbsResidual, absResidual);
  }

  return {
    r2: ssTot <= Number.EPSILON ? (ssRes <= Number.EPSILON ? 1 : 0) : 1 - ssRes / ssTot,
    rmse: Math.sqrt(ssRes / Math.max(residuals.length, 1)),
    mae: abs / Math.max(residuals.length, 1),
    maxAbsResidual,
  };
}

function solveLinearSystem(matrix: number[][], vector: number[]): number[] {
  const size = vector.length;
  const augmented = matrix.map((row, index) => [...row, vector[index]]);

  for (let pivot = 0; pivot < size; pivot += 1) {
    let best = pivot;
    for (let row = pivot + 1; row < size; row += 1) {
      if (Math.abs(augmented[row][pivot]) > Math.abs(augmented[best][pivot])) best = row;
    }
    [augmented[pivot], augmented[best]] = [augmented[best], augmented[pivot]];

    const divisor = augmented[pivot][pivot];
    if (Math.abs(divisor) < 1e-12) {
      throw new Error("Fit failed because the data matrix is singular.");
    }

    for (let col = pivot; col <= size; col += 1) {
      augmented[pivot][col] /= divisor;
    }

    for (let row = 0; row < size; row += 1) {
      if (row === pivot) continue;
      const factor = augmented[row][pivot];
      for (let col = pivot; col <= size; col += 1) {
        augmented[row][col] -= factor * augmented[pivot][col];
      }
    }
  }

  return augmented.map((row) => row[size]);
}

function samplePoints(points: Point[], limit: number): Point[] {
  if (points.length <= limit) return points;
  const step = (points.length - 1) / (limit - 1);
  return Array.from({ length: limit }, (_, index) => points[Math.round(index * step)]);
}

function sanitizeParams(params: number[]): number[] {
  return params.map((value) => (Number.isFinite(value) ? value : 0));
}

function xRange(points: Point[]): number {
  return Math.max(points[points.length - 1].x - points[0].x, 1e-9);
}

function yExtrema(points: Point[]) {
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  let maxPoint = points[0];

  for (const point of points) {
    if (point.y < minY) minY = point.y;
    if (point.y > maxY) {
      maxY = point.y;
      maxPoint = point;
    }
  }

  return { minY, maxY, maxPoint };
}

function estimateOmega(points: Point[]): number {
  const yMean = mean(points.map((point) => point.y));
  const crossings: number[] = [];

  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1].y - yMean;
    const current = points[index].y - yMean;
    if (previous === 0 || current === 0 || Math.sign(previous) !== Math.sign(current)) {
      crossings.push(points[index].x);
    }
  }

  if (crossings.length >= 3) {
    const halfPeriods = crossings.slice(1).map((x, index) => x - crossings[index]).filter((value) => value > 0);
    const halfPeriod = mean(halfPeriods);
    return Math.PI / Math.max(halfPeriod, 1e-9);
  }

  return (2 * Math.PI) / Math.max(xRange(points), 1e-9);
}

function mean(values: number[]): number {
  return values.reduce((total, value) => total + value, 0) / Math.max(values.length, 1);
}
