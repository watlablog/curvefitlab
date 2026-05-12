import { describe, expect, it } from "vitest";
import { rawRowsFromText, validateRows } from "./parseData";

describe("parse and validate pasted x-y data", () => {
  it("accepts spreadsheet, csv, headers, and blank rows", () => {
    const rows = rawRowsFromText(`x,y
0,1
1,3

2,5`);
    const dataset = validateRows(rows);
    expect(dataset.validPoints).toEqual([
      { x: 0, y: 1, rowId: 2 },
      { x: 1, y: 3, rowId: 3 },
      { x: 2, y: 5, rowId: 4 },
    ]);
    expect(dataset.invalidCells).toHaveLength(0);
  });

  it("ignores a row when either coordinate is deleted", () => {
    const dataset = validateRows([
      { id: 1, xRaw: "0", yRaw: "1" },
      { id: 2, xRaw: "1", yRaw: "" },
      { id: 3, xRaw: "", yRaw: "5" },
    ]);
    expect(dataset.validPoints).toHaveLength(1);
    expect(dataset.ignoredRows).toBe(2);
    expect(dataset.invalidCells).toHaveLength(0);
  });

  it("marks nonnumeric cells as invalid", () => {
    const dataset = validateRows([
      { id: 1, xRaw: "0", yRaw: "1" },
      { id: 2, xRaw: "bad", yRaw: "3" },
    ]);
    expect(dataset.invalidCells).toHaveLength(1);
    expect(dataset.invalidCells[0]).toMatchObject({ rowId: 2, column: "x" });
  });
});
