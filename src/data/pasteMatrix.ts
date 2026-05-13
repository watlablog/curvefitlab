import { parseDelimitedText } from "./parseData";

export function parsePasteMatrix(values: readonly (readonly string[])[]): string[][] {
  return values.length > 0 && values.every((row) => row.length <= 1)
    ? parseDelimitedText(values.map((row) => row[0] ?? "").join("\n"))
    : values.map((row) => [...row]);
}

export function normalizePasteMatrix(matrix: readonly (readonly string[])[], startCol: number): string[][] {
  if (matrix.length === 0) return [];

  if (matrix.length === 1 && matrix[0].length > 2) {
    return matrix[0].map((value) => [value]);
  }

  if (startCol === 0 && matrix.length === 2 && matrix[0].length > 2 && matrix[0].length === matrix[1].length) {
    return matrix[0].map((xValue, index) => [xValue, matrix[1][index]]);
  }

  return matrix.map((row) => [...row]);
}
