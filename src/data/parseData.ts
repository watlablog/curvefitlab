import type { AxisKey, CellIssue, GridRow, Point, RawGridRow, ValidatedDataset } from "../types";

const HEADER_WORDS = new Set(["x", "y", "time", "value", "data", "raw", "fit"]);

export function createEmptyRows(count: number, startId = 1): RawGridRow[] {
  return Array.from({ length: count }, (_, index) => ({
    id: startId + index,
    xRaw: "",
    yRaw: "",
  }));
}

export function parseDelimitedText(text: string): string[][] {
  const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = normalized.split("\n").filter((line) => line.trim().length > 0);
  if (lines.length === 0) return [];

  if (lines.some((line) => line.includes("\t"))) {
    return lines.map((line) => line.split("\t").map((cell) => cell.trim()));
  }

  if (lines.some((line) => line.includes(","))) {
    return lines.map(parseCsvLine);
  }

  return lines.map((line) => line.trim().split(/\s+/));
}

export function rowsFromMatrix(matrix: readonly (readonly string[])[], startId = 1): RawGridRow[] {
  return matrix.map((row, index) => ({
    id: startId + index,
    xRaw: row[0]?.trim() ?? "",
    yRaw: row[1]?.trim() ?? "",
  }));
}

export function rawRowsFromText(text: string, startId = 1): RawGridRow[] {
  return rowsFromMatrix(parseDelimitedText(text), startId);
}

export function validateRows(rawRows: readonly RawGridRow[]): ValidatedDataset {
  const validPoints: Point[] = [];
  const invalidCells: ValidatedDataset["invalidCells"] = [];
  const warnings: string[] = [];
  const seenX = new Map<number, number>();
  let ignoredRows = 0;
  let xMin = Number.POSITIVE_INFINITY;
  let xMax = Number.NEGATIVE_INFINITY;
  let yMin = Number.POSITIVE_INFINITY;
  let yMax = Number.NEGATIVE_INFINITY;
  let headerSkipped = false;

  const rows: GridRow[] = rawRows.map((raw, index) => {
    const xRaw = raw.xRaw.trim();
    const yRaw = raw.yRaw.trim();
    const issues: CellIssue[] = [];

    if (xRaw === "" || yRaw === "") {
      ignoredRows += xRaw === "" && yRaw === "" ? 1 : 1;
      return {
        ...raw,
        x: null,
        y: null,
        status: "empty",
        issues,
      };
    }

    if (!headerSkipped && looksLikeHeader(xRaw, yRaw)) {
      headerSkipped = true;
      ignoredRows += 1;
      return {
        ...raw,
        x: null,
        y: null,
        status: "empty",
        issues,
      };
    }

    const x = parseNumericCell(xRaw);
    const y = parseNumericCell(yRaw);

    if (x === null) {
      issues.push({ column: "x", level: "error", message: "x is not numeric." });
      invalidCells.push({
        rowId: raw.id,
        rowIndex: index,
        column: "x",
        value: raw.xRaw,
        message: "x is not numeric.",
      });
    }

    if (y === null) {
      issues.push({ column: "y", level: "error", message: "y is not numeric." });
      invalidCells.push({
        rowId: raw.id,
        rowIndex: index,
        column: "y",
        value: raw.yRaw,
        message: "y is not numeric.",
      });
    }

    if (x === null || y === null) {
      return {
        ...raw,
        x,
        y,
        status: "invalid",
        issues,
      };
    }

    const previous = seenX.get(x);
    if (previous !== undefined) {
      const message = `Duplicate x value at rows ${previous + 1} and ${index + 1}.`;
      issues.push({ column: "x", level: "warning", message });
      warnings.push(message);
    } else {
      seenX.set(x, index);
    }

    validPoints.push({ x, y, rowId: raw.id });
    xMin = Math.min(xMin, x);
    xMax = Math.max(xMax, x);
    yMin = Math.min(yMin, y);
    yMax = Math.max(yMax, y);

    return {
      ...raw,
      x,
      y,
      status: "valid",
      issues,
    };
  });

  if (validPoints.length < 2) {
    warnings.push("At least two valid x-y rows are required for fitting.");
  }

  return {
    rows,
    validPoints,
    ignoredRows,
    invalidCells,
    warnings: unique(warnings).slice(0, 20),
    xMin: Number.isFinite(xMin) ? xMin : null,
    xMax: Number.isFinite(xMax) ? xMax : null,
    yMin: Number.isFinite(yMin) ? yMin : null,
    yMax: Number.isFinite(yMax) ? yMax : null,
  };
}

export function rowHasIssue(row: GridRow, column: AxisKey, level?: CellIssue["level"]): boolean {
  return row.issues.some((issue) => issue.column === column && (!level || issue.level === level));
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const next = line[index + 1];

    if (char === '"' && next === '"' && inQuotes) {
      current += '"';
      index += 1;
      continue;
    }

    if (char === '"') {
      inQuotes = !inQuotes;
      continue;
    }

    if (char === "," && !inQuotes) {
      cells.push(current.trim());
      current = "";
      continue;
    }

    current += char;
  }

  cells.push(current.trim());
  return cells;
}

function parseNumericCell(value: string): number | null {
  const normalized = value.trim();
  if (normalized === "") return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function looksLikeHeader(xRaw: string, yRaw: string): boolean {
  const x = xRaw.toLowerCase();
  const y = yRaw.toLowerCase();
  if (Number.isFinite(Number(xRaw)) || Number.isFinite(Number(yRaw))) return false;
  return tokenLooksLikeHeader(x) || tokenLooksLikeHeader(y);
}

function tokenLooksLikeHeader(value: string): boolean {
  const normalized = value.replace(/[^a-z]/g, "");
  return normalized.length > 0 && (HEADER_WORDS.has(normalized) || /^[a-z]+$/.test(normalized));
}

function unique(values: string[]): string[] {
  return Array.from(new Set(values));
}
