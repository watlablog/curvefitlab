import type { RawGridRow } from "../types";

export function createSampleRows(): RawGridRow[] {
  return [
    { id: 1, xRaw: "0", yRaw: "1.1" },
    { id: 2, xRaw: "1", yRaw: "3.0" },
    { id: 3, xRaw: "2", yRaw: "4.9" },
    { id: 4, xRaw: "3", yRaw: "7.2" },
    { id: 5, xRaw: "4", yRaw: "8.8" },
    { id: 6, xRaw: "5", yRaw: "11.1" },
    { id: 7, xRaw: "6", yRaw: "13.0" },
    { id: 8, xRaw: "7", yRaw: "15.1" },
    { id: 9, xRaw: "8", yRaw: "17.0" },
    { id: 10, xRaw: "9", yRaw: "19.2" },
  ];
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
