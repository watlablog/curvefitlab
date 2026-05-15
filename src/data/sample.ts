import type { RawGridRow } from "../types";

type SampleDefinition = {
  count: number;
  start: number;
  end: number;
  noise: number;
  evaluate: (x: number) => number;
};

const SAMPLE_DEFINITIONS: Record<string, SampleDefinition> = {
  linear: {
    count: 12,
    start: 0,
    end: 11,
    noise: 0.42,
    evaluate: (x) => 2.05 * x + 1.15,
  },
  poly2: {
    count: 25,
    start: -6,
    end: 6,
    noise: 0.65,
    evaluate: (x) => 0.42 * x ** 2 - 1.1 * x + 2.4,
  },
  poly3: {
    count: 29,
    start: -4,
    end: 4,
    noise: 0.36,
    evaluate: (x) => 0.11 * x ** 3 - 0.35 * x ** 2 + 1.2 * x + 2.1,
  },
  "exp-decay": {
    count: 32,
    start: 0,
    end: 10,
    noise: 1.15,
    evaluate: (t) => 22 + 58 * Math.exp(-t / 2.4),
  },
  "first-rise": {
    count: 32,
    start: 0,
    end: 10,
    noise: 0.22,
    evaluate: (t) => 9.5 - 8.2 * Math.exp(-t / 2.1),
  },
  "first-decay": {
    count: 32,
    start: 0,
    end: 10,
    noise: 0.24,
    evaluate: (t) => 1.4 + 9.2 * Math.exp(-t / 2.3),
  },
  gaussian: {
    count: 41,
    start: -5,
    end: 5,
    noise: 0.16,
    evaluate: (x) => 0.35 + 6.8 * Math.exp(-((x - 0.8) ** 2) / (2 * 1.1 ** 2)),
  },
  lorentzian: {
    count: 41,
    start: -5,
    end: 5,
    noise: 0.15,
    evaluate: (x) => 0.32 + 6.2 / (1 + ((x + 0.55) / 0.82) ** 2),
  },
  "damped-oscillation": {
    count: 61,
    start: 0,
    end: 12,
    noise: 0.13,
    evaluate: (t) => 0.2 + 4.0 * Math.exp(-0.18 * t) * Math.sin(2.45 * t + 0.4),
  },
};

export function createSampleRows(modelId = "linear", seed = hashSeed(modelId)): RawGridRow[] {
  const definition = SAMPLE_DEFINITIONS[modelId] ?? SAMPLE_DEFINITIONS.linear;
  const random = createRandom(seed);
  return Array.from({ length: definition.count }, (_, index) => {
    const x = interpolate(definition.start, definition.end, index, definition.count);
    const y = definition.evaluate(x) + gaussianLike(random) * definition.noise;
    return {
      id: index + 1,
      xRaw: formatSampleNumber(x),
      yRaw: formatSampleNumber(y),
    };
  });
}

export function createHundredThousandRows(): RawGridRow[] {
  return Array.from({ length: 100_000 }, (_, index) => {
    const x = index * 0.01;
    const trend = 2.35 * x + 4.2;
    const ripple = Math.sin(index * 0.08) * 0.8;
    return {
      id: index + 1,
      xRaw: x.toFixed(4),
      yRaw: (trend + ripple).toFixed(6),
    };
  });
}

function interpolate(start: number, end: number, index: number, count: number): number {
  if (count <= 1) return start;
  return start + ((end - start) * index) / (count - 1);
}

function formatSampleNumber(value: number): string {
  const normalized = Math.abs(value) < 1e-12 ? 0 : value;
  return normalized.toFixed(6).replace(/\.?0+$/, "");
}

function hashSeed(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussianLike(random: () => number): number {
  return (random() + random() + random() + random() + random() + random() - 3) / 1.22;
}
